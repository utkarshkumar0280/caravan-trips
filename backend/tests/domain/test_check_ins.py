import datetime as dt

import pytest

from caravan.domain.check_ins import due_at, turn
from caravan.domain.errors import DomainError

DUE = dt.datetime(2027, 6, 2, 15, 30, tzinfo=dt.UTC)


def after(minutes: float) -> dt.datetime:
    return DUE + dt.timedelta(minutes=minutes)


@pytest.mark.parametrize(
    ("zone", "utc"),
    [
        ("Asia/Kolkata", "15:30"),
        ("Asia/Bangkok", "14:00"),
        ("Europe/London", "20:00"),
    ],  # London is on +1 in June
)
def test_nine_in_the_evening_is_another_moment_in_every_place(zone: str, utc: str) -> None:
    assert f"{due_at(dt.date(2027, 6, 2), '21:00', zone):%H:%M}" == utc


def test_a_country_that_moves_its_clocks() -> None:
    assert due_at(dt.date(2027, 1, 2), "21:00", "Europe/London").hour == 21
    with pytest.raises(DomainError, match="not a time zone"):
        due_at(dt.date(2027, 1, 2), "21:00", "Mars/Base")


def test_you_are_reminded_twice_and_then_your_people_are_told() -> None:
    assert turn(DUE, 0, after(-1)) is None
    first = turn(DUE, 0, after(0))
    assert first is not None and (first.step, first.done_steps, first.next_at) == ("remind", 1, after(5))
    assert turn(DUE, 1, after(4)) is None
    second = turn(DUE, 1, after(5))
    assert second is not None and (second.step, second.done_steps, second.next_at) == ("remind", 2, after(14))
    last = turn(DUE, 2, after(14))
    assert last is not None and (last.step, last.done_steps, last.next_at) == ("tell", 3, None)
    assert turn(DUE, 3, after(60)) is None


def test_after_a_long_sleep_only_the_newest_step_is_done() -> None:
    late = turn(DUE, 0, after(300))
    assert late is not None and (late.step, late.next_at) == ("tell", None)
    a_bit_late = turn(DUE, 0, after(7))
    assert a_bit_late is not None and (a_bit_late.step, a_bit_late.done_steps) == ("remind", 2)
