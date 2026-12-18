"""How an expense is shared (ADR-0002).

The rule is what gets stored and what a person edits. The shares are always
worked out from it by ``shares()``, never typed in by hand, and stored beside
the rule so reads are cheap and history is easy to audit.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

from caravan.domain.errors import DomainError
from caravan.domain.money import Money
from caravan.domain.ordering import sorted_by_id, sorted_ids, utf16_key


class InvalidSplitError(DomainError):
    """The split rule cannot be applied, for example exact parts that miss the total."""


@dataclass(frozen=True, slots=True)
class Equal:
    """Everyone named pays the same, give or take a paisa."""

    participants: tuple[str, ...]

    def __post_init__(self) -> None:
        if not self.participants:
            raise InvalidSplitError("An equal split needs at least one person")
        if len(set(self.participants)) != len(self.participants):
            raise InvalidSplitError("A person appears twice in the split")

    @property
    def member_ids(self) -> list[str]:
        return sorted_ids(self.participants)


@dataclass(frozen=True, slots=True)
class Weighted:
    """Shares in proportion to a weight each, such as 2:1:1 when one person had two nights."""

    weights: Mapping[str, int] = field(hash=False)

    def __post_init__(self) -> None:
        if not self.weights:
            raise InvalidSplitError("A weighted split needs at least one person")
        if any(weight < 0 for weight in self.weights.values()):
            raise InvalidSplitError("Split weights cannot be negative")
        if sum(self.weights.values()) <= 0:
            raise InvalidSplitError("Split weights must add up to more than zero")

    @property
    def member_ids(self) -> list[str]:
        return sorted_ids(self.weights)


@dataclass(frozen=True, slots=True)
class Exact:
    """An exact amount per person, in minor units: "I didn't have the drink"."""

    amounts_minor: Mapping[str, int] = field(hash=False)

    def __post_init__(self) -> None:
        if not self.amounts_minor:
            raise InvalidSplitError("An exact split needs at least one person")
        if any(amount < 0 for amount in self.amounts_minor.values()):
            raise InvalidSplitError("An exact share cannot be negative")

    @property
    def member_ids(self) -> list[str]:
        return sorted_ids(self.amounts_minor)


# A closed list of rule kinds. ``match`` statements over it are checked by
# mypy, so adding a fourth kind without handling it everywhere fails the build.
type SplitRule = Equal | Weighted | Exact


def allocate(total_minor: int, weights: Mapping[str, int]) -> dict[str, int]:
    """Divide whole minor units by weight so the parts always add up to the total.

    This is the "largest remainder" method:

    1. Each person gets ``total * weight // sum_of_weights`` (rounded down).
    2. That leaves a few minor units over, always fewer than the number of people.
    3. They go one each to whoever lost most to rounding, the largest
       remainder ``total * weight % sum_of_weights``.
    4. Ties go to the id that sorts first in UTF-16 order (see ``ordering``).

    Only integer maths, so every machine and the web app get the same answer.
    Note: Python's ``//`` and ``%`` round towards minus infinity while Java's
    and JavaScript's round towards zero. They only differ for negative
    numbers, which is one more reason negatives are refused up front.
    """
    if total_minor < 0:
        raise InvalidSplitError("Cannot split a negative amount")
    if any(weight < 0 for weight in weights.values()):
        raise InvalidSplitError("Split weights cannot be negative")
    weight_sum = sum(weights.values())
    if not weights or weight_sum <= 0:
        raise InvalidSplitError("Split weights must add up to more than zero")

    shares: dict[str, int] = {}
    remainders: list[tuple[str, int]] = []
    for member_id, weight in weights.items():
        scaled = total_minor * weight
        shares[member_id] = scaled // weight_sum
        remainders.append((member_id, scaled % weight_sum))

    # Largest remainder first; equal remainders in id order.
    remainders.sort(key=lambda item: utf16_key(item[0]))
    remainders.sort(key=lambda item: item[1], reverse=True)
    leftover = total_minor - sum(shares.values())
    for member_id, _ in remainders[:leftover]:
        shares[member_id] += 1
    return sorted_by_id(shares)


def shares(amount: Money, rule: SplitRule) -> dict[str, Money]:
    """Turn an amount and a rule into exact shares, sorted by member id."""
    match rule:
        case Equal(participants=participants):
            minor = allocate(amount.minor_units, dict.fromkeys(participants, 1))
        case Weighted(weights=weights):
            minor = allocate(amount.minor_units, weights)
        case Exact():
            minor = _checked_exact(amount, rule)
    return {member_id: Money(value, amount.currency) for member_id, value in minor.items()}


def _checked_exact(amount: Money, rule: Exact) -> dict[str, int]:
    difference = amount.minor_units - sum(rule.amounts_minor.values())
    if difference != 0:
        direction = "short of" if difference > 0 else "over"
        raise InvalidSplitError(
            f"The exact shares are {abs(difference)} minor units {direction} the total of {amount}"
        )
    return sorted_by_id(dict(rule.amounts_minor))


def equal(participants: Sequence[str]) -> Equal:
    """Shorthand used by tests and the seed data."""
    return Equal(tuple(participants))
