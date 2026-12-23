"""Creating and reading trips, who is in the crew (ADR-0020), and what they agreed (ADR-0023)."""

import hashlib
import uuid
from dataclasses import dataclass, replace
from datetime import date, datetime

from caravan.domain import roles
from caravan.domain.errors import DomainError
from caravan.domain.ledger import Charge, Payment, net_balances, settle_up
from caravan.domain.money import Money, exponent_of
from caravan.persistence.accounts import Account
from caravan.persistence.documents import (
    PAID,
    AgreementDocument,
    ContactDocument,
    CreationKey,
    ExpenseDocument,
    InviteDocument,
    MemberDocument,
    TripDocument,
    now,
)
from caravan.persistence.items import DuplicateIdempotencyKey
from caravan.persistence.mongo import ExpenseRepository, SettlementRepository, TripRepository
from caravan.services.access import TripAccess
from caravan.services.changes import MAX_PEOPLE, TripChanges, people_in
from caravan.services.errors import AgreementChanged, IdempotencyKeyReused, TripNotFound
from caravan.services.joining import new_join_link
from caravan.services.schemas import (
    AgreementTermsDto,
    BalancesResponse,
    CreateTripRequest,
    PersonalDto,
    TransferDto,
    TripResponse,
)


@dataclass(frozen=True, slots=True)
class CreatedTrip:
    trip: TripResponse
    replayed: bool


class TripService:
    def __init__(
        self, trips: TripRepository, expenses: ExpenseRepository, settlements: SettlementRepository
    ) -> None:
        self._trips = trips
        self._expenses = expenses
        self._settlements = settlements
        self._changes = TripChanges(trips)

    # Creating and reading

    async def create(self, account: Account, key: str, request: CreateTripRequest) -> CreatedTrip:
        """Start a trip, for a group or for one. Whoever creates it is its first admin."""
        request_hash = hashlib.sha256(request.model_dump_json().encode("utf-8")).hexdigest()
        earlier = await self._trips.find_by_creation_key(account.id, key)
        if earlier is not None:
            return self._replay(earlier, account, request_hash)

        if request.end_date < request.start_date:
            raise DomainError("The last day comes before the first.")
        exponent_of(request.home_currency)  # refuses a code that is not real money

        if request.kind == "solo" and (request.invites or request.agreement):
            raise DomainError("A solo trip has nobody to invite or agree with yet.")

        at = now()
        me = MemberDocument(
            id=str(uuid.uuid4()),
            name=account.name,
            role="admin",
            account_id=account.id,
            personal=request.your_setup.to_document(account.email) if request.your_setup else None,
        )
        trip = TripDocument(
            id=str(uuid.uuid4()),
            name=request.name.strip(),
            destination=request.destination.strip() if request.destination else None,
            home_currency=request.home_currency,
            start_date=request.start_date,
            end_date=request.end_date,
            members=(me,),
            created_by=me.id,
            created_from=CreationKey(account.id, key, request_hash),
            kind=request.kind,
            invites=tuple(InviteDocument(str(uuid.uuid4()), n.strip(), me.id, at) for n in request.invites),
            agreement=_agreement(request.agreement, 1, me.id, at, request.end_date)
            if request.agreement
            else None,
            # A group trip is for sharing, so its link is ready at once. A solo
            # trip gets one only when its owner asks for it.
            join_link=new_join_link(me.id, at) if request.kind == "group" else None,
        )
        try:
            await self._trips.insert(trip)
        except DuplicateIdempotencyKey:
            winner = await self._trips.find_by_creation_key(account.id, key)
            if winner is None:
                raise
            return self._replay(winner, account, request_hash)
        return CreatedTrip(TripResponse.of(trip, me.id), replayed=False)

    @staticmethod
    def _replay(earlier: TripDocument, account: Account, request_hash: str) -> CreatedTrip:
        if earlier.created_from is None or earlier.created_from.request_hash != request_hash:
            raise IdempotencyKeyReused
        member = earlier.member_for(account.id)
        if member is None:
            raise TripNotFound(earlier.id)  # they made it, and were removed since
        return CreatedTrip(TripResponse.of(earlier, member.id), replayed=True)

    async def mine(self, account: Account) -> list[TripResponse]:
        trips = await self._trips.find_by_account(account.id)
        return [TripResponse.of(trip, m.id) for trip in trips if (m := trip.member_for(account.id))]

    def get(self, access: TripAccess) -> TripResponse:
        return TripResponse.of(access.trip, access.member_id)

    async def balances(self, access: TripAccess) -> BalancesResponse:
        """The server's answer is the one that counts. Planned expenses are left out:
        nobody should owe money for an estimate."""
        trip = access.trip
        currency = trip.home_currency
        charges = [
            _to_charge(expense, currency)
            for expense in await self._expenses.find_by_trip(trip.id)
            if expense.status == PAID
        ]
        payments = [
            Payment(s.sender, s.receiver, s.amount) for s in await self._settlements.find_by_trip(trip.id)
        ]
        net = net_balances(currency, [m.id for m in trip.members], charges, payments)
        return BalancesResponse(
            currency=currency,
            net_minor={member_id: money.minor_units for member_id, money in net.items()},
            transfers=[
                TransferDto(sender=t.sender, receiver=t.receiver, amount_minor=t.amount.minor_units)
                for t in settle_up(net)
            ],
        )

    # The crew. Each change is a small function from "the trip now" to "the trip after".

    async def invite(self, access: TripAccess, name: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            if people_in(trip) >= MAX_PEOPLE:
                raise DomainError(f"A trip can have at most {MAX_PEOPLE} people.")
            invite = InviteDocument(str(uuid.uuid4()), name.strip(), actor, now())
            return replace(trip, invites=(*trip.invites, invite))

        return await self._changes.as_admin(access, change)

    async def cancel_invite(self, access: TripAccess, invite_id: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            left = tuple(i for i in trip.invites if i.id != invite_id)
            if len(left) == len(trip.invites):
                raise DomainError("That invite is not open any more.")
            return replace(trip, invites=left)

        return await self._changes.as_admin(access, change)

    async def make_admin(self, access: TripAccess, target: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            person = _person(trip, target)
            if not roles.can_make_admin(trip.roles, actor, target):
                raise DomainError(f"{person.name} is already an admin.")
            return _with(trip, replace(person, role="admin"))

        return await self._changes.as_admin(access, change)

    async def remove_admin(self, access: TripAccess, target: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            person = _person(trip, target)
            if person.role != "admin":
                raise DomainError(f"{person.name} is not an admin.")
            if not roles.can_remove_admin(trip.roles, actor, target):
                raise DomainError("A trip needs at least one admin. Make someone else an admin first.")
            return _with(trip, replace(person, role="crew"))

        return await self._changes.as_admin(access, change)

    async def remove_member(self, access: TripAccess, target: str) -> TripResponse:
        """They lose access at once. Their expenses and balances stay, so the money still adds up.

        The join link stops too: they have it, and could pass it on. What was
        private to them (budget, safety contacts) is deleted.
        """

        def change(trip: TripDocument, actor: str) -> TripDocument:
            person = _person(trip, target)
            if not roles.can_remove_member(trip.roles, trip.removed, actor, target):
                raise DomainError("You cannot remove yourself. Ask another admin.")
            gone = _with(trip, replace(person, role="crew", removed=True, personal=None))
            if trip.agreement is not None:
                agreed = {who: at for who, at in trip.agreement.agreed.items() if who != target}
                gone = replace(gone, agreement=replace(trip.agreement, agreed=agreed))
            return replace(gone, join_link=None)

        return await self._changes.as_admin(access, change)

    async def add_back(self, access: TripAccess, target: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            if not roles.can_add_back(trip.roles, trip.removed, actor, target):
                raise DomainError("That person was not removed from this trip.")
            person = next(m for m in trip.members if m.id == target)
            return _with(trip, replace(person, role="crew", removed=False))

        return await self._changes.as_admin(access, change)

    # The money agreement

    async def set_agreement(
        self, access: TripAccess, terms: AgreementTermsDto, based_on: int
    ) -> TripResponse:
        """Write or change it. That asks everyone again, except the admin who changed it.

        ``based_on`` is the version they were looking at, 0 for none. If another
        admin changed it meanwhile, theirs is not silently thrown away.
        """

        def change(trip: TripDocument, actor: str) -> TripDocument:
            now_at = trip.agreement.version if trip.agreement else 0
            if based_on != now_at:
                raise AgreementChanged
            agreement = _agreement(terms, now_at + 1, actor, now(), trip.end_date)
            return replace(trip, agreement=agreement)

        return await self._changes.as_admin(access, change)

    async def agree(self, access: TripAccess, version: int) -> TripResponse:
        """Tick "I agree" to exactly the version they read. Nobody can tick for someone else."""

        def change(trip: TripDocument, actor: str) -> TripDocument:
            if trip.agreement is None or trip.agreement.version != version:
                raise AgreementChanged
            if actor in trip.agreement.agreed:
                return trip
            agreed = {**trip.agreement.agreed, actor: now()}
            return replace(trip, agreement=replace(trip.agreement, agreed=agreed))

        return await self._changes.as_member(access, change)

    # What is private to one traveller

    async def save_setup(self, access: TripAccess, account: Account, setup: PersonalDto) -> TripResponse:
        personal = setup.to_document(account.email)

        def change(trip: TripDocument, actor: str) -> TripDocument:
            me = _person(trip, actor)
            before = {c.email: c for c in me.personal.contacts} if me.personal else {}
            contacts = tuple(_still_said_yes(c, before.get(c.email)) for c in personal.contacts)
            return _with(trip, replace(me, personal=replace(personal, contacts=contacts)))

        return await self._changes.as_member(access, change)


def _still_said_yes(contact: ContactDocument, before: ContactDocument | None) -> ContactDocument:
    """Changing a contact's name must not make them say yes again."""
    if before is None:
        return contact
    return replace(
        contact, code=before.code, account_id=before.account_id, account_email=before.account_email
    )


def _agreement(
    terms: AgreementTermsDto, version: int, who: str, at: datetime, trip_ends: date
) -> AgreementDocument:
    """Whoever writes it has agreed to it."""
    checked = terms.to_terms()
    checked.check(trip_ends)
    return AgreementDocument(checked, version, changed_by=who, changed_at=at, agreed={who: at})


def _person(trip: TripDocument, member_id: str) -> MemberDocument:
    """Someone who is in the trip now. A removed person must be added back first."""
    for member in trip.members:
        if member.id == member_id and not member.removed:
            return member
    raise DomainError("That person is not on this trip.")


def _with(trip: TripDocument, changed: MemberDocument) -> TripDocument:
    return replace(trip, members=tuple(changed if m.id == changed.id else m for m in trip.members))


def _to_charge(expense: ExpenseDocument, currency: str) -> Charge:
    shares = {member_id: Money(minor, currency) for member_id, minor in expense.shares.items()}
    return Charge(expense.paid_by, Money(expense.amount.minor_units, currency), shares)
