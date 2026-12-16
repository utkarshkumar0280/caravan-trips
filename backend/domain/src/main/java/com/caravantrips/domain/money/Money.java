package com.caravantrips.domain.money;

import com.caravantrips.domain.DomainException;
import java.math.BigDecimal;
import java.util.Currency;
import java.util.Objects;

/**
 * An exact amount of money (ADR-001).
 *
 * <p>The amount is a whole number of the currency's minor unit: paise for INR,
 * cents for USD, whole yen for JPY, fils (thousandths) for BHD. A {@code long}
 * holds about 92 quadrillion minor units, so overflow is a bug, not a limit,
 * and every operation uses the {@code *Exact} methods to fail loudly if it
 * ever happens. Floating point is never used: a {@code double} cannot hold
 * 0.10 exactly, and a trip ledger must add up to the paisa.
 */
public record Money(long minorUnits, Currency currency) {

    public Money {
        Objects.requireNonNull(currency, "currency");
        if (currency.getDefaultFractionDigits() < 0) {
            throw new DomainException(currency.getCurrencyCode() + " is not a currency you can spend");
        }
    }

    public static Money ofMinor(long minorUnits, String currencyCode) {
        return new Money(minorUnits, currencyOf(currencyCode));
    }

    public static Money zero(Currency currency) {
        return new Money(0, currency);
    }

    /**
     * Reads a decimal string such as {@code "1234.50"} exactly. More decimals
     * than the currency allows is an error, never a silent rounding.
     */
    public static Money parse(String decimal, Currency currency) {
        BigDecimal value = new BigDecimal(decimal);
        try {
            long minor = value.movePointRight(currency.getDefaultFractionDigits()).longValueExact();
            return new Money(minor, currency);
        } catch (ArithmeticException e) {
            throw new DomainException(decimal + " has more decimals than " + currency + " allows");
        }
    }

    /** ISO 4217 code to {@link Currency}, with a domain error instead of a raw exception. */
    public static Currency currencyOf(String code) {
        try {
            return Currency.getInstance(code);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new DomainException("Unknown currency code: " + code);
        }
    }

    /** How many decimal places the minor unit has: 2 for INR, 0 for JPY, 3 for BHD. */
    public int exponent() {
        return currency.getDefaultFractionDigits();
    }

    public Money plus(Money other) {
        requireSameCurrency(other);
        return new Money(Math.addExact(minorUnits, other.minorUnits), currency);
    }

    public Money minus(Money other) {
        requireSameCurrency(other);
        return new Money(Math.subtractExact(minorUnits, other.minorUnits), currency);
    }

    public Money negate() {
        return new Money(Math.negateExact(minorUnits), currency);
    }

    public boolean isZero() {
        return minorUnits == 0;
    }

    public boolean isPositive() {
        return minorUnits > 0;
    }

    public boolean isNegative() {
        return minorUnits < 0;
    }

    /** {@code "1234.50"} for 123450 paise. For display and logs, never for maths. */
    public String toDecimalString() {
        return BigDecimal.valueOf(minorUnits, exponent()).toPlainString();
    }

    @Override
    public String toString() {
        return toDecimalString() + " " + currency.getCurrencyCode();
    }

    private void requireSameCurrency(Money other) {
        if (!currency.equals(other.currency)) {
            throw new CurrencyMismatchException(this, other);
        }
    }
}
