package com.caravantrips.domain.money;

import com.caravantrips.domain.DomainException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Currency;
import java.util.Objects;

/**
 * The exchange rate used when an expense was entered (ADR-001).
 *
 * <p>The rate is kept as an exact decimal and stored as a string such as
 * {@code "2.4512"}. Storing the rate with the expense means a balance never
 * moves just because the market moved after the dinner was paid for.
 *
 * <p>Conversion rounds once, at the end, to a whole minor unit with
 * {@link #ROUNDING} (round half to even, also called banker's rounding). Half
 * to even does not drift upwards over many conversions the way "round half up"
 * does, because ties go up as often as they go down.
 */
public record FxRate(Currency from, Currency to, BigDecimal rate) {

    public static final RoundingMode ROUNDING = RoundingMode.HALF_EVEN;

    public FxRate {
        Objects.requireNonNull(from, "from");
        Objects.requireNonNull(to, "to");
        Objects.requireNonNull(rate, "rate");
        if (rate.signum() <= 0) {
            throw new DomainException("An exchange rate must be more than zero");
        }
    }

    /** Builds a rate from its decimal string. There is deliberately no {@code double} overload. */
    public static FxRate of(String from, String to, String rate) {
        try {
            return new FxRate(Money.currencyOf(from), Money.currencyOf(to), new BigDecimal(rate));
        } catch (NumberFormatException e) {
            throw new DomainException("Not a decimal exchange rate: " + rate);
        }
    }

    public Money convert(Money amount) {
        if (!amount.currency().equals(from)) {
            throw new DomainException("This rate converts " + from + ", not " + amount.currency());
        }
        int shift = to.getDefaultFractionDigits() - from.getDefaultFractionDigits();
        BigDecimal converted = BigDecimal.valueOf(amount.minorUnits())
                .multiply(rate)
                .movePointRight(shift)
                .setScale(0, ROUNDING);
        return new Money(converted.longValueExact(), to);
    }

    /** The exact form that is stored, such as {@code "2.4512"}. */
    public String rateString() {
        return rate.toPlainString();
    }
}
