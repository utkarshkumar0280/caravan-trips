"""The clock: it looks every few seconds whether something is due, and does it (ADR-0010).

Two rounds, each with its own list:

1. **Check-ins whose time has come.** Decide who must hear what, and write those emails down.
2. **Emails that were written down.** Send them, and try again later when that fails.

Between the two there is always something in the database. So wherever we crash, the next
round carries on. The price: in rare cases an email goes out twice. For an alarm, twice is
much better than never.
"""

import asyncio
import datetime as dt
import logging
from collections.abc import Callable
from dataclasses import dataclass

from opentelemetry.trace import Span

from caravan.domain.check_ins import STEPS, turn
from caravan.persistence.accounts import AccountRepository
from caravan.persistence.check_ins import CheckInDocument, CheckInRepository
from caravan.persistence.documents import MemberDocument, TripDocument
from caravan.persistence.jobs import EmailJob, JobRepository
from caravan.persistence.mongo import BookingRepository, PlanRepository, TripRepository
from caravan.services.items import now_millis
from caravan.services.mail import Mail
from caravan.services.safety import WORTH_SENDING, call_off
from caravan.services.safety_emails import plan_of_the_day, remind, tell
from caravan.telemetry import emails, failed, step

log = logging.getLogger(__name__)

LEASE = dt.timedelta(minutes=1)
"""How long one copy of the API may be busy with something before another may take it."""
AT_ONCE = 100
"""At most this many per round, so one long queue cannot keep the clock from looking up."""
LONGEST_WAIT = dt.timedelta(minutes=5)


@dataclass(frozen=True, slots=True)
class Reader:
    """Someone who hears it when a check-in is missed."""

    name: str
    email: str
    sees_plan: bool
    why: str


class Clockwork:
    def __init__(
        self,
        check_ins: CheckInRepository,
        jobs: JobRepository,
        trips: TripRepository,
        accounts: AccountRepository,
        plans: PlanRepository,
        bookings: BookingRepository,
        *,
        mail: Mail | None,
        web_url: str,
        clock: Callable[[], dt.datetime] = now_millis,
    ) -> None:
        self._check_ins = check_ins
        self._jobs = jobs
        self._trips = trips
        self._accounts = accounts
        self._plans = plans
        self._bookings = bookings
        self._mail = mail
        self._web = web_url.rstrip("/")
        self._clock = clock

    async def run_forever(self, every_seconds: float) -> None:
        while True:
            try:
                await self.run_once()
            except Exception:
                # The database may be away for a moment. The clock must never stop for good.
                log.exception("The clock tripped over something. It looks again in a moment.")
            await asyncio.sleep(every_seconds)

    async def run_once(self) -> None:
        for _ in range(AT_ONCE):
            check_in = await self._check_ins.take_due(self._clock(), LEASE)
            if check_in is None:
                break
            try:
                with step("look at a check-in", check_in=check_in.id):
                    await self._look_at(check_in)
            except Exception:
                log.exception("Check-in %s could not be handled. It comes up again in a minute.", check_in.id)
        for _ in range(AT_ONCE):
            job = await self._jobs.take(self._clock(), LEASE)
            if job is None:
                break
            with step("send an email", job.trace, job=_nameless(job), attempt=job.attempts) as span:
                await self._send(job, span)

    async def _look_at(self, check_in: CheckInDocument) -> None:
        now = self._clock()
        now_do = turn(check_in.due, check_in.done_steps, now)
        trip = await self._trips.find_by_id(check_in.trip_id)
        traveller = next((m for m in trip.members if m.id == check_in.added_by), None) if trip else None
        if now_do is None or trip is None or traveller is None or traveller.removed:
            # Someone who left the trip took their contacts with them, so there is nobody to tell.
            await self._check_ins.step_done(check_in, {"nextAt": None})
            return

        readers = await self._readers(trip, traveller)
        changes: dict[str, object] = {"doneSteps": now_do.done_steps, "nextAt": now_do.next_at}
        if now_do.step == "remind":
            await self._remind(check_in, trip, traveller, readers, now_do.done_steps, now)
        else:
            await self._tell(check_in, trip, traveller, readers, now)
            changes |= {"told": len(readers)} | ({"toldAt": now} if readers else {})
        # The emails were written down first. If we crash here, the same ones are written
        # again, under the same names, so there is still one of each.
        if not await self._check_ins.step_done(check_in, changes):
            await call_off(self._jobs, check_in, trip, now)  # "I'm OK" came in at this very moment

    async def _readers(self, trip: TripDocument, traveller: MemberDocument) -> list[Reader]:
        """Contacts who said yes and, on a group trip, the crew. Each address once."""
        readers: dict[str, Reader] = {}
        for c in traveller.personal.contacts if traveller.personal else ():
            if c.account_email:
                why = f"You get this because you said yes to being {traveller.name}'s safety contact."
                readers[c.account_email] = Reader(c.name, c.account_email, c.sees_plan, why)
        for m in trip.members:
            if m is traveller or m.removed or m.account_id is None:
                continue
            account = await self._accounts.find(m.account_id)
            if account and account.email not in readers:
                why = f"You get this because you are on the trip {trip.name} together."
                readers[account.email] = Reader(m.name, account.email, True, why)
        return list(readers.values())

    async def _remind(
        self,
        check_in: CheckInDocument,
        trip: TripDocument,
        traveller: MemberDocument,
        readers: list[Reader],
        step: int,
        now: dt.datetime,
    ) -> None:
        account = await self._accounts.find(traveller.account_id) if traveller.account_id else None
        if account is None:
            return
        subject, body = remind(check_in, traveller.name, trip, [r.name for r in readers], self._web)
        # Once your people are being told, a reminder has no use any more.
        too_late = check_in.due + STEPS[-1][0]
        await self._jobs.write_down(
            EmailJob(f"{check_in.id}:remind:{step}", check_in.id, account.email, subject, body, now, too_late)
        )

    async def _tell(
        self,
        check_in: CheckInDocument,
        trip: TripDocument,
        traveller: MemberDocument,
        readers: list[Reader],
        now: dt.datetime,
    ) -> None:
        plan = plan_of_the_day(
            check_in, await self._plans.find_by_trip(trip.id), await self._bookings.find_by_trip(trip.id)
        )
        for reader in readers:
            subject, body = tell(
                check_in, traveller.name, trip, reader.why, plan if reader.sees_plan else None, self._web
            )
            # One job for each person. If Mum's fails, only Mum's is tried again.
            job_id = f"{check_in.id}:tell:{reader.email}"
            await self._jobs.write_down(
                EmailJob(job_id, check_in.id, reader.email, subject, body, now, now + WORTH_SENDING)
            )

    async def _send(self, job: EmailJob, span: Span) -> None:
        now = self._clock()
        if now > job.give_up_at:
            log.error("Gave up on email %s after %s tries", _nameless(job), job.attempts - 1)
            await self._jobs.end(job.id, "given-up", now)
            emails.add(1, {"result": "given up"})
            return
        try:
            if self._mail is None:
                raise RuntimeError("No mail server is set up")
            await self._mail.send(job.to, job.subject, job.body)
        except Exception as e:
            wait = min(dt.timedelta(seconds=5 * 2**job.attempts), LONGEST_WAIT)
            log.warning("Email %s did not go out (%s). Next try in %s.", _nameless(job), e, wait)
            await self._jobs.try_again(job.id, now + wait)
            failed(span, e)
            emails.add(1, {"result": "try again"})
            return
        await self._jobs.end(job.id, "sent", self._clock())
        emails.add(1, {"result": "sent"})


def _nameless(job: EmailJob) -> str:
    """For the log: which email, without the address."""
    return ":".join(part for part in job.id.split(":") if "@" not in part)
