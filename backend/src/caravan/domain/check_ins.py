"""When a check-in is due, and what happens if nobody says "I'm OK". No I/O.

You promise to press a button by a time. If you don't, you are reminded first, and
only then are your people told. Utkarsh decided on Dec 18: 15 minutes at most, by
email only. The web app shows the same timeline (``src/lib/checkIns.ts``).
"""

import datetime as dt
from dataclasses import dataclass
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from caravan.domain.errors import DomainError

type Step = Literal["remind", "tell"]

STEPS: tuple[tuple[dt.timedelta, Step], ...] = (
    (dt.timedelta(0), "remind"),
    (dt.timedelta(minutes=5), "remind"),
    # One minute early, so the email has arrived when the 15 minutes are over.
    (dt.timedelta(minutes=14), "tell"),
)

EARLIEST_OK = dt.timedelta(hours=3)
"""How long before the time you may already say that you are fine. Saying it at breakfast
for tonight would promise your people something nobody can know yet."""


def due_at(date: dt.date, time: str, zone: str) -> dt.datetime:
    """The instant of "21:00 in Kaza on 2 June". The zone matters: 21:00 comes at another
    moment in Bangkok than in Bangalore, and some countries move their clocks."""
    try:
        where = ZoneInfo(zone)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        raise DomainError(f"{zone} is not a time zone we know") from None
    return dt.datetime.combine(date, dt.time.fromisoformat(time), where).astimezone(dt.UTC)


@dataclass(frozen=True, slots=True)
class Turn:
    """What to do now, and when to look again (``None`` when this was the last step)."""

    step: Step
    done_steps: int
    next_at: dt.datetime | None


def turn(due: dt.datetime, done_steps: int, now: dt.datetime) -> Turn | None:
    """The newest step whose time has come, or ``None`` when it is too early for the next one.

    If our server was down for ten minutes, the reminders it missed are pointless by now.
    So older steps are skipped, and only the newest one is done.
    """
    newest = max((i for i, (after, _) in enumerate(STEPS) if due + after <= now), default=None)
    if newest is None or newest < done_steps:
        return None
    following = newest + 1
    next_at = due + STEPS[following][0] if following < len(STEPS) else None
    return Turn(STEPS[newest][1], following, next_at)
