import random

import pytest

from caravan.domain.money import Money
from caravan.domain.ordering import sorted_ids
from caravan.domain.split import Equal, Exact, InvalidSplitError, Weighted, allocate, equal, shares

FLIGHT = Money(3_340_000, "INR")


def test_splits_equally_to_the_paisa() -> None:
    result = shares(FLIGHT, equal(["utkarsh", "ankit", "aiiyan"]))

    assert list(result.items()) == [
        ("aiiyan", Money(1_113_334, "INR")),
        ("ankit", Money(1_113_333, "INR")),
        ("utkarsh", Money(1_113_333, "INR")),
    ]


def test_accepts_exact_shares_that_add_up() -> None:
    result = shares(Money(100_000, "INR"), Exact({"ankit": 40_000, "pranay": 60_000}))

    assert result == {"ankit": Money(40_000, "INR"), "pranay": Money(60_000, "INR")}


def test_rejects_exact_shares_that_miss_the_total() -> None:
    with pytest.raises(InvalidSplitError, match="1000 minor units short of"):
        shares(Money(100_000, "INR"), Exact({"ankit": 40_000, "pranay": 59_000}))
    with pytest.raises(InvalidSplitError, match="1000 minor units over"):
        shares(Money(100_000, "INR"), Exact({"ankit": 40_000, "pranay": 61_000}))


def test_rejects_rules_that_make_no_sense() -> None:
    with pytest.raises(InvalidSplitError):
        Equal(())
    with pytest.raises(InvalidSplitError):
        equal(["a", "a"])
    with pytest.raises(InvalidSplitError):
        Weighted({"a": 0})
    with pytest.raises(InvalidSplitError):
        Weighted({"a": -1, "b": 2})
    with pytest.raises(InvalidSplitError):
        Exact({"a": -1})
    with pytest.raises(InvalidSplitError):
        allocate(-1, {"a": 1})


def test_sorts_ids_like_javascript_not_like_python() -> None:
    # Python's own sort puts U+FF61 before the emoji; JavaScript's < (UTF-16) puts the emoji first.
    halfwidth, emoji = "\uff61", "\U0001f600"
    assert sorted([halfwidth, emoji]) == [halfwidth, emoji]
    assert sorted_ids([halfwidth, emoji]) == [emoji, halfwidth]
    assert allocate(1, {halfwidth: 1, emoji: 1}) == {emoji: 1, halfwidth: 0}


def test_shares_always_add_up_to_the_total() -> None:
    """A home-made property test: thousands of awkward splits, and not one loses a paisa."""
    rng = random.Random(42)
    for _ in range(2_000):
        total = rng.randrange(0, 10_000_000)
        weights = {f"member-{p}": rng.randint(1, 9) for p in range(rng.randint(1, 12))}

        assert sum(allocate(total, weights).values()) == total, (total, weights)
