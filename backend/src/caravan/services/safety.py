"""Check-ins, and the people who are told when you miss one (ADR-0010)."""

import datetime as dt
import uuid
from collections.abc import Callable
from dataclasses import replace

from caravan.domain.check_ins import EARLIEST_OK, due_at
from caravan.domain.errors import DomainError
from caravan.domain.trips import new_join_code
from caravan.persistence.accounts import Account, AccountRepository
from caravan.persistence.check_ins import CheckInDocument, CheckInRepository
from caravan.persistence.documents import ContactDocument, MemberDocument, TripDocument
from caravan.persistence.jobs import EmailJob, JobRepository
from caravan.persistence.mongo import TripRepository
from caravan.services.access import TripAccess
from caravan.services.changes import TripChanges
from caravan.services.errors import JoinLinkNotValid
from caravan.services.fingerprint import simple_fingerprint
from caravan.services.items import ItemService, member_of, now_millis
from caravan.services.safety_emails import all_clear, contact_stopped
from caravan.services.safety_schemas import CheckInBody, CheckInResponse, LookingOutFor, SafetyPreview

MAX_CHECK_INS = 200
WORTH_SENDING = dt.timedelta(hours=24)
"""How long we keep trying to send an alarm, or the news that someone is fine."""


class CheckInService(ItemService[CheckInDocument]):
    """Your own check-ins. Nobody else in the trip sees them.

    One is never changed: delete it and add another. So the clock can never be busy with
    a time that has just been moved.
    """

    def __init__(
        self,
        check_ins: CheckInRepository,
        jobs: JobRepository,
        clock: Callable[[], dt.datetime] = now_millis,
    ) -> None:
        super().__init__(check_ins, CheckInResponse.of, clock)
        self._check_ins = check_ins
        self._jobs = jobs

    def _may_see(self, access: TripAccess, item: CheckInDocument) -> bool:
        return item.added_by == access.member_id

    def _check_may_change(self, access: TripAccess, item: CheckInDocument, *, deleting: bool) -> None:
        if item.told_at and not item.done_at:
            raise DomainError("Your people are looking for you. Say that you are OK first.")

    async def list_for_trip(self, access: TripAccess) -> list[CheckInResponse]:
        return [CheckInResponse.of(doc) for doc in await self._list(access)]

    async def add(self, access: TripAccess, key: str, request: CheckInBody) -> tuple[CheckInResponse, bool]:
        who = member_of(access)
        request_hash = simple_fingerprint(request)
        due = due_at(request.date, request.time, request.zone)
        has = len(await self._list(access))

        def build() -> CheckInDocument:
            if due <= self._clock():
                raise DomainError("That time has already passed.")
            if has >= MAX_CHECK_INS:
                raise DomainError(f"You can plan at most {MAX_CHECK_INS} check-ins for one trip.")
            return CheckInDocument(
                id=str(uuid.uuid4()),
                trip_id=access.trip.id,
                idempotency_key=key,
                request_hash=request_hash,
                created_at=self._clock(),
                added_by=who,
                date=request.date,
                time=request.time,
                zone=request.zone,
                title=request.label.strip(),
                due=due,
                next_at=due,
            )

        check_in, replayed = await self._create(access, key, request_hash, build)
        return CheckInResponse.of(check_in), replayed

    async def delete(self, access: TripAccess, item_id: str, key: str, based_on: int) -> None:
        check_in = await self._find(access, item_id)
        await self._delete(access, check_in.id, key, based_on)
        await self._jobs.call_off(check_in.id, self._clock())

    async def say_ok(self, access: TripAccess, item_id: str) -> CheckInResponse:
        """ "I'm OK". Pressing twice is fine. If your people were told, they now hear that you are fine."""
        member_of(access)
        check_in = await self._find(access, item_id)
        now = self._clock()
        if now < check_in.due - EARLIEST_OK:
            hours = int(EARLIEST_OK.total_seconds() // 3600)
            raise DomainError(f"That is too early. You can say it from {hours} hours before.")
        if await self._check_ins.say_ok(access.trip.id, check_in.id, now):
            await call_off(self._jobs, check_in, access.trip, now)
        return CheckInResponse.of(await self._find(access, check_in.id))


async def call_off(
    jobs: JobRepository, check_in: CheckInDocument, trip: TripDocument, now: dt.datetime
) -> None:
    """You are fine: stop the emails that have not gone, and take back the ones that have."""
    await jobs.call_off(check_in.id, now)
    who = next((m for m in trip.members if m.id == check_in.added_by), None)
    for to in await jobs.may_have_reached(check_in.id, f"{check_in.id}:tell:"):
        subject, body = all_clear(who.name if who else "Your traveller", check_in, now)
        await jobs.write_down(
            EmailJob(f"{check_in.id}:ok:{to}", check_in.id, to, subject, body, now, now + WORTH_SENDING)
        )


class ContactService:
    """Saying yes to being someone's safety contact, with the link they sent you.

    Nobody gets an alarm they didn't ask for, so the contact has to say yes, from an account.
    That also proves that their address works, long before it matters.
    """

    def __init__(
        self,
        trips: TripRepository,
        accounts: AccountRepository,
        jobs: JobRepository,
        clock: Callable[[], dt.datetime] = now_millis,
    ) -> None:
        self._trips = trips
        self._accounts = accounts
        self._jobs = jobs
        self._changes = TripChanges(trips)
        self._clock = clock

    async def look(self, code: str, account: Account | None) -> SafetyPreview:
        trip = await self._trip_for(code)
        traveller, contact = self._open(trip, code, account)
        mine = account is not None and contact.account_id == account.id
        own = account is not None and traveller.account_id == account.id
        return SafetyPreview(
            traveller=traveller.name,
            destination=trip.destination,
            start_date=trip.start_date,
            end_date=trip.end_date,
            sees_plan=contact.sees_plan,
            state="yours" if mine else "own" if own else "open",
        )

    async def say_yes(self, code: str, account: Account) -> SafetyPreview:
        def change(trip: TripDocument) -> TripDocument:
            traveller, contact = self._open(trip, code, account)
            if traveller.account_id == account.id:
                raise DomainError("This link is for someone else. Send it to them.")
            if contact.account_id == account.id:
                return trip
            assert traveller.personal is not None
            if any(c.account_id == account.id for c in traveller.personal.contacts):
                raise DomainError(f"You already get {traveller.name}'s alerts.")
            yes = replace(contact, account_id=account.id, account_email=account.email)
            return _with_contact(trip, traveller, contact, yes)

        await self._changes.save(await self._trip_for(code), change)
        return await self.look(code, account)

    async def mine(self, account: Account) -> list[LookingOutFor]:
        """Everyone you look out for, until their trip is over."""
        return [
            LookingOutFor(
                code=contact.code,
                traveller=member.name,
                destination=trip.destination,
                start_date=trip.start_date,
                end_date=trip.end_date,
            )
            for trip in await self._trips.find_by_contact(account.id)
            if not self._is_over(trip)
            for member in trip.members
            if member.personal
            for contact in member.personal.contacts
            if contact.account_id == account.id
        ]

    async def stop(self, code: str, account: Account) -> None:
        """No more alerts. The traveller hears about it at once, or they would count on you for nothing."""
        trip = await self._trips.find_by_contact_code(code)
        if trip is None:
            return
        stopped: list[tuple[MemberDocument, ContactDocument]] = []

        def change(trip: TripDocument) -> TripDocument:
            stopped.clear()
            found = _contact(trip, code)
            if found is None or found[1].account_id != account.id:
                return trip
            stopped.append(found)
            # A new link, so the traveller can ask again but the old one is dead.
            asked = replace(found[1], code=new_join_code(), account_id=None, account_email=None)
            return _with_contact(trip, *found, asked)

        after = await self._changes.save(trip, change)
        for traveller, contact in stopped:
            them = await self._accounts.find(traveller.account_id) if traveller.account_id else None
            if them is not None:
                now = self._clock()
                subject, body = contact_stopped(contact.name, after.name)
                job = EmailJob(
                    f"stopped:{code}", after.id, them.email, subject, body, now, now + WORTH_SENDING
                )
                await self._jobs.write_down(job)

    async def _trip_for(self, code: str) -> TripDocument:
        trip = await self._trips.find_by_contact_code(code)
        if trip is None:
            raise JoinLinkNotValid
        return trip

    def _open(
        self, trip: TripDocument, code: str, account: Account | None
    ) -> tuple[MemberDocument, ContactDocument]:
        """The traveller who asks and their contact, if this link still works for this person."""
        found = _contact(trip, code)
        if found is None or self._is_over(trip):
            raise JoinLinkNotValid
        taken_by = found[1].account_id
        if taken_by is not None and (account is None or account.id not in (taken_by, found[0].account_id)):
            raise JoinLinkNotValid  # one link, one person
        return found

    def _is_over(self, trip: TripDocument) -> bool:
        # A day extra, because it is still yesterday somewhere.
        return trip.end_date + dt.timedelta(days=1) < self._clock().date()


def _contact(trip: TripDocument, code: str) -> tuple[MemberDocument, ContactDocument] | None:
    for member in trip.members:
        for contact in member.personal.contacts if member.personal and not member.removed else ():
            if contact.code == code:
                return member, contact
    return None


def _with_contact(
    trip: TripDocument, traveller: MemberDocument, before: ContactDocument, after: ContactDocument
) -> TripDocument:
    assert traveller.personal is not None
    contacts = tuple(after if c is before else c for c in traveller.personal.contacts)
    changed = replace(traveller, personal=replace(traveller.personal, contacts=contacts))
    return replace(trip, members=tuple(changed if m is traveller else m for m in trip.members))
