"""Exact money (ADR-0001).

An amount is a whole number of the currency's minor unit: paise for INR,
cents for USD, whole yen for JPY, fils (thousandths) for BHD. Floats are never
used: ``0.1 + 0.2`` is ``0.30000000000000004`` in floating point, and a trip
ledger must add up to the paisa.

Python's ``int`` never overflows, which sounds nice but hides bugs: MongoDB
stores a 64-bit integer and the web app reads exact integers only up to 2^53.
So every ``Money`` checks that it fits in 64 bits and fails loudly if not,
which is what Java's ``Math.addExact`` did for us before.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_EVEN, Context, Decimal, InvalidOperation, localcontext

from caravan.domain.currencies import MINOR_UNIT_DIGITS
from caravan.domain.errors import DomainError

INT64_MIN = -(2**63)
INT64_MAX = 2**63 - 1

# Decimal maths rounds to 28 significant digits by default. That is too few
# for a 19-digit amount times a rate, so conversions use a much wider context
# and round exactly once, at the end.
_EXACT = Context(prec=100)


def checked(value: int) -> int:
    """Raise instead of quietly holding a number MongoDB cannot store."""
    if not INT64_MIN <= value <= INT64_MAX:
        raise OverflowError(f"{value} does not fit in a 64-bit integer")
    return value


def exponent_of(currency: str) -> int:
    """How many decimals the minor unit has: 2 for INR, 0 for JPY, 3 for BHD."""
    if not isinstance(currency, str) or currency not in MINOR_UNIT_DIGITS:
        raise DomainError(f"Unknown currency code: {currency}")
    digits = MINOR_UNIT_DIGITS[currency]
    if digits < 0:
        raise DomainError(f"{currency} is not a currency you can spend")
    return digits


class CurrencyMismatchError(DomainError):
    """Someone tried to add rupees to baht without converting first."""

    def __init__(self, left: "Money", right: "Money") -> None:
        super().__init__(f"Cannot combine {left.currency} with {right.currency} without converting first")


@dataclass(frozen=True, slots=True)
class Money:
    minor_units: int
    currency: str

    def __post_init__(self) -> None:
        if isinstance(self.minor_units, bool) or not isinstance(self.minor_units, int):
            raise TypeError("minor_units must be a whole number")
        checked(self.minor_units)
        exponent_of(self.currency)

    @staticmethod
    def zero(currency: str) -> "Money":
        return Money(0, currency)

    @staticmethod
    def parse(decimal: str, currency: str) -> "Money":
        """Read ``"1234.50"`` exactly. More decimals than the currency allows is an error, never rounding."""
        try:
            value = Decimal(decimal)
        except InvalidOperation:
            raise DomainError(f"Not a decimal amount: {decimal}") from None
        if not value.is_finite():
            raise DomainError(f"Not a decimal amount: {decimal}")
        with localcontext(_EXACT):
            minor = value.scaleb(exponent_of(currency))
        if minor != minor.to_integral_value():
            raise DomainError(f"{decimal} has more decimals than {currency} allows")
        try:
            return Money(int(minor), currency)
        except OverflowError:
            raise DomainError(f"{decimal} has more decimals than {currency} allows") from None

    @property
    def exponent(self) -> int:
        return exponent_of(self.currency)

    def __add__(self, other: "Money") -> "Money":
        self._require_same_currency(other)
        return Money(checked(self.minor_units + other.minor_units), self.currency)

    def __sub__(self, other: "Money") -> "Money":
        self._require_same_currency(other)
        return Money(checked(self.minor_units - other.minor_units), self.currency)

    def __neg__(self) -> "Money":
        return Money(checked(-self.minor_units), self.currency)

    def is_zero(self) -> bool:
        return self.minor_units == 0

    def is_positive(self) -> bool:
        return self.minor_units > 0

    def is_negative(self) -> bool:
        return self.minor_units < 0

    def to_decimal_string(self) -> str:
        """``"1234.50"`` for 123450 paise. For display and logs, never for maths."""
        return format(Decimal(self.minor_units).scaleb(-self.exponent), "f")

    def __str__(self) -> str:
        return f"{self.to_decimal_string()} {self.currency}"

    def _require_same_currency(self, other: "Money") -> None:
        if self.currency != other.currency:
            raise CurrencyMismatchError(self, other)


@dataclass(frozen=True, slots=True)
class FxRate:
    """The exchange rate used when an expense was entered (ADR-0001).

    The rate is an exact ``Decimal`` read from a string such as ``"2.4512"``
    and stored as that string, so a balance never moves just because the
    market moved after dinner was paid for. Conversion rounds once, at the
    end, half to even (banker's rounding), which does not drift upwards over
    many conversions the way "round half up" does.
    """

    source: str
    target: str
    rate: Decimal

    def __post_init__(self) -> None:
        exponent_of(self.source)
        exponent_of(self.target)
        if not self.rate.is_finite() or self.rate <= 0:
            raise DomainError("An exchange rate must be more than zero")

    @staticmethod
    def of(source: str, target: str, rate: str) -> "FxRate":
        """Build a rate from its decimal string. There is deliberately no float version."""
        try:
            value = Decimal(rate)
        except InvalidOperation:
            raise DomainError(f"Not a decimal exchange rate: {rate}") from None
        if not value.is_finite():
            raise DomainError(f"Not a decimal exchange rate: {rate}")
        return FxRate(source, target, value)

    def convert(self, amount: Money) -> Money:
        if amount.currency != self.source:
            raise DomainError(f"This rate converts {self.source}, not {amount.currency}")
        shift = exponent_of(self.target) - exponent_of(self.source)
        with localcontext(_EXACT):
            converted = (Decimal(amount.minor_units) * self.rate).scaleb(shift)
            whole = converted.quantize(Decimal(1), rounding=ROUND_HALF_EVEN)
        return Money(int(whole), self.target)

    def rate_string(self) -> str:
        """The exact form that is stored, such as ``"2.4512"``."""
        return format(self.rate, "f")
