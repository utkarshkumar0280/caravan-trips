import pytest

from caravan.domain.errors import DomainError
from caravan.domain.money import CurrencyMismatchError, FxRate, Money


def test_reads_decimal_strings_exactly() -> None:
    assert Money.parse("1234.50", "INR") == Money(123450, "INR")
    assert Money.parse("1000", "JPY") == Money(1000, "JPY")
    assert Money.parse("1.234", "BHD") == Money(1234, "BHD")


def test_refuses_more_decimals_than_the_currency_has() -> None:
    with pytest.raises(DomainError, match="more decimals"):
        Money.parse("10.005", "INR")


def test_adds_and_subtracts_in_the_same_currency() -> None:
    total = Money(10, "INR") + Money(20, "INR") - Money(5, "INR")

    assert total == Money(25, "INR")
    assert total.to_decimal_string() == "0.25"
    assert str(Money(123450, "INR")) == "1234.50 INR"
    assert Money(1000, "JPY").to_decimal_string() == "1000"


def test_never_mixes_currencies() -> None:
    with pytest.raises(CurrencyMismatchError):
        Money(100, "INR") + Money(100, "THB")


def test_fails_loudly_instead_of_holding_a_number_mongodb_cannot_store() -> None:
    with pytest.raises(OverflowError):
        Money(2**63 - 1, "INR") + Money(1, "INR")


def test_refuses_floats_and_booleans() -> None:
    with pytest.raises(TypeError):
        Money(10.5, "INR")  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        Money(True, "INR")


def test_rejects_codes_that_are_not_spendable_currencies() -> None:
    with pytest.raises(DomainError):
        Money(1, "XXX")
    with pytest.raises(DomainError):
        Money(1, "RUPEES")


def test_stores_the_rate_as_the_exact_string_it_was_given() -> None:
    assert FxRate.of("THB", "INR", "2.4512").rate_string() == "2.4512"
    for bad in ("0", "lots", "NaN", "Infinity", "-1"):
        with pytest.raises(DomainError):
            FxRate.of("THB", "INR", bad)


def test_rounds_once_with_enough_digits_for_huge_amounts() -> None:
    # The exact answer is 500000000000000001.49999999998..., so it rounds down to ...001.
    # With Python's default 28 significant digits the product would first become
    # ...001.5000000000, and half-to-even would then wrongly give ...002.
    rate = FxRate.of("USD", "EUR", "0.49999999999999999999999999999")  # 29 nines
    converted = rate.convert(Money(1_000_000_000_000_000_003, "USD"))
    assert converted.minor_units == 500_000_000_000_000_001
