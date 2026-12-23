"""The words of every email about a check-in. Plain, short and calm: someone may read them scared."""

import datetime as dt
from collections.abc import Sequence
from zoneinfo import ZoneInfo

from caravan.persistence.check_ins import CheckInDocument
from caravan.persistence.documents import TripDocument
from caravan.persistence.plan_documents import BookingDocument, PlanDocument

type Email = tuple[str, str]
"""Subject and body."""


def remind(
    check_in: CheckInDocument, name: str, trip: TripDocument, people: Sequence[str], web: str
) -> Email:
    then = (check_in.due + dt.timedelta(minutes=15)).astimezone(ZoneInfo(check_in.zone))
    what_then = (
        f"If we don't hear from you, we email {_and(people)} by {then:%H:%M}."
        if people
        else "Nobody has said yes to being your safety contact yet, so nobody will be told if you don't."
    )
    return (
        f"Time to check in: {check_in.title}",
        f"Hi {_first(name)},\n\n"
        f'You said you would check in at {check_in.time}. All fine? Press "I\'m OK" here:\n'
        f"{web}/trips/{trip.id}/safety\n\n{what_then}\n",
    )


def tell(
    check_in: CheckInDocument, name: str, trip: TripDocument, why_you: str, plan: str | None, web: str
) -> Email:
    where = f" in {trip.destination}" if trip.destination else ""
    return (
        f"{name} has not checked in",
        f"{name} is travelling{where} and promised to check in at {_moment(check_in, check_in.due)}. "
        "We have not heard from them.\n\n"
        "Most of the time this is a flat battery, no signal or an early night.\n\n"
        "What you can do:\n"
        "1. Call or message them.\n"
        "2. No answer? Call the place where they are staying.\n"
        "3. Still worried? Call the local police there.\n\n"
        + (f"{plan}\n\n" if plan else "")
        + f"As soon as {_first(name)} says they are OK, we email you again.\n\n"
        f"{why_you} You can stop this at {web}/trips\n",
    )


def all_clear(name: str, check_in: CheckInDocument, at: dt.datetime) -> Email:
    return (
        f"{name} is OK",
        f"Good news: {name} checked in at {_moment(check_in, at)}. You don't have to do anything.\n",
    )


def contact_stopped(contact: str, trip_name: str) -> Email:
    return (
        f"{contact} no longer gets your alerts",
        f"{contact} chose to stop being your safety contact for {trip_name}. If you miss a check-in, "
        "they will not hear about it. You can ask them again, or pick someone else, on the Safety page "
        "of your trip.\n",
    )


def plan_of_the_day(
    check_in: CheckInDocument, plans: Sequence[PlanDocument], bookings: Sequence[BookingDocument]
) -> str | None:
    """Where they meant to be, for contacts who may see the plan. Notes are left out: they may be private."""
    day = check_in.date
    beds = [b for b in bookings if b.type == "stay" and b.booked and b.date <= day <= (b.end_date or b.date)]
    lines = [
        f"- {f'{p.time} ' if p.time else ''}{p.title}{f', {p.place}' if p.place else ''}"
        for p in sorted(plans, key=lambda p: p.time or "99")
        if p.date == day
    ]
    lines += [f"- Staying at {b.title}{f', {b.address}' if b.address else ''}" for b in beds]
    return f"Their plan for {day:%A} {day.day} {day:%B}:\n" + "\n".join(lines) if lines else None


def _moment(check_in: CheckInDocument, at: dt.datetime) -> str:
    there = at.astimezone(ZoneInfo(check_in.zone))
    return f"{there:%H:%M} on {there:%A} {there.day} {there:%B} ({check_in.zone.replace('_', ' ')} time)"


def _first(name: str) -> str:
    return name.split(" ")[0]


def _and(names: Sequence[str]) -> str:
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"
