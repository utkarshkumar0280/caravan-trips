"""Creating and reading trips, who owes whom, and who is in the crew (ADR-0020)."""

import asyncio
import hashlib
import random
import uuid
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import UTC, datetime

from caravan.domain import roles
from caravan.domain.errors import DomainError
from caravan.domain.ledger import Charge, net_balances, settle_up
from caravan.domain.money import Money, exponent_of
from caravan.persistence.accounts import Account
from caravan.persistence.documents import (
    PAID,
    CreationKey,
    ExpenseDocument,
    InviteDocument,
    MemberDocument,
    TripDocument,
)
from caravan.persistence.mongo import DuplicateIdempotencyKey, ExpenseRepository, TripRepository
from caravan.services.access import TripAccess
from caravan.services.errors import IdempotencyKeyReused, NotAllowed, TripIsBusy, TripNotFound
from caravan.services.schemas import BalancesResponse, CreateTripRequest, TransferDto, TripResponse

MAX_PEOPLE = 50
"""Members and open invites together. Far above a real group, and it keeps the trip document small."""

CREW_ATTEMPTS = 12


@dataclass(frozen=True, slots=True)
class CreatedTrip:
    trip: TripResponse
    replayed: bool


class TripService:
    def __init__(self, trips: TripRepository, expenses: ExpenseRepository) -> None:
        self._trips = trips
        self._expenses = expenses

    # Creating and reading

    async def create(self, account: Account, key: str, request: CreateTripRequest) -> CreatedTrip:
        """Start a group trip. Whoever creates it is its first admin."""
        request_hash = hashlib.sha256(request.model_dump_json().encode("utf-8")).hexdigest()
        earlier = await self._trips.find_by_creation_key(account.id, key)
        if earlier is not None:
            return self._replay(earlier, account, request_hash)

        if request.end_date < request.start_date:
            raise DomainError("The last day comes before the first.")
        exponent_of(request.home_currency)  # refuses a code that is not real money

        me = MemberDocument(id=str(uuid.uuid4()), name=account.name, role="admin", account_id=account.id)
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
        # Settlements arrive with the data model in step 7, so there are no payments yet.
        net = net_balances(currency, [m.id for m in trip.members], charges)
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
            here = [m for m in trip.members if not m.removed]
            if len(here) + len(trip.invites) >= MAX_PEOPLE:
                raise DomainError(f"A trip can have at most {MAX_PEOPLE} people.")
            invite = InviteDocument(str(uuid.uuid4()), name.strip(), actor, datetime.now(UTC))
            return replace(trip, invites=(*trip.invites, invite))

        return await self._change_crew(access, change)

    async def cancel_invite(self, access: TripAccess, invite_id: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            left = tuple(i for i in trip.invites if i.id != invite_id)
            if len(left) == len(trip.invites):
                raise DomainError("That invite is not open any more.")
            return replace(trip, invites=left)

        return await self._change_crew(access, change)

    async def make_admin(self, access: TripAccess, target: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            person = _person(trip, target)
            if not roles.can_make_admin(trip.roles, actor, target):
                raise DomainError(f"{person.name} is already an admin.")
            return _with(trip, replace(person, role="admin"))

        return await self._change_crew(access, change)

    async def remove_admin(self, access: TripAccess, target: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            person = _person(trip, target)
            if person.role != "admin":
                raise DomainError(f"{person.name} is not an admin.")
            if not roles.can_remove_admin(trip.roles, actor, target):
                raise DomainError("A trip needs at least one admin. Make someone else an admin first.")
            return _with(trip, replace(person, role="crew"))

        return await self._change_crew(access, change)

    async def remove_member(self, access: TripAccess, target: str) -> TripResponse:
        """They lose access at once. Their expenses and balances stay, so the money still adds up."""

        def change(trip: TripDocument, actor: str) -> TripDocument:
            person = _person(trip, target)
            if not roles.can_remove_member(trip.roles, trip.removed, actor, target):
                raise DomainError("You cannot remove yourself. Ask another admin.")
            return _with(trip, replace(person, role="crew", removed=True))

        return await self._change_crew(access, change)

    async def add_back(self, access: TripAccess, target: str) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            if not roles.can_add_back(trip.roles, trip.removed, actor, target):
                raise DomainError("That person was not removed from this trip.")
            person = next(m for m in trip.members if m.id == target)
            return _with(trip, replace(person, role="crew", removed=False))

        return await self._change_crew(access, change)

    async def _change_crew(
        self, access: TripAccess, change: Callable[[TripDocument, str], TripDocument]
    ) -> TripResponse:
        """Check the rules and save, as if in one step.

        Two admins may act at the same moment. Saving only works if the trip is
        still the one the rules were checked on. If it is not, we read it again
        and check **everything** again, including whether the person asking is
        still an admin.
        """
        trip = access.trip
        actor = access.member_id
        for attempt in range(CREW_ATTEMPTS):
            if attempt:
                await asyncio.sleep(random.uniform(0, 0.02 * attempt))
                latest = await self._trips.find_by_id(trip.id)
                if latest is None or (actor is not None and actor in latest.removed):
                    raise TripNotFound(trip.id)
                trip = latest
            if actor is None or not roles.can_add_members(trip.roles, actor):
                admins = [m.name for m in trip.members if m.role == "admin" and not m.removed]
                raise NotAllowed(f"Ask an admin of this trip: {', '.join(admins)}.")
            after = change(trip, actor)
            if await self._trips.save_crew(after):
                return TripResponse.of(after, actor)
        raise TripIsBusy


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
