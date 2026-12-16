package com.caravantrips.domain.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.caravantrips.domain.DomainException;
import org.junit.jupiter.api.Test;

class MoneyTest {

    @Test
    void readsDecimalStringsExactly() {
        assertThat(Money.parse("1234.50", Money.currencyOf("INR"))).isEqualTo(Money.ofMinor(123450, "INR"));
        assertThat(Money.parse("1000", Money.currencyOf("JPY"))).isEqualTo(Money.ofMinor(1000, "JPY"));
        assertThat(Money.parse("1.234", Money.currencyOf("BHD"))).isEqualTo(Money.ofMinor(1234, "BHD"));
    }

    @Test
    void refusesMoreDecimalsThanTheCurrencyHas() {
        assertThatThrownBy(() -> Money.parse("10.005", Money.currencyOf("INR")))
                .isInstanceOf(DomainException.class)
                .hasMessageContaining("more decimals");
    }

    @Test
    void addsAndSubtractsInTheSameCurrency() {
        Money total = Money.ofMinor(10, "INR").plus(Money.ofMinor(20, "INR")).minus(Money.ofMinor(5, "INR"));

        assertThat(total).isEqualTo(Money.ofMinor(25, "INR"));
        assertThat(total.toDecimalString()).isEqualTo("0.25");
    }

    @Test
    void neverMixesCurrencies() {
        assertThatThrownBy(() -> Money.ofMinor(100, "INR").plus(Money.ofMinor(100, "THB")))
                .isInstanceOf(CurrencyMismatchException.class);
    }

    @Test
    void failsLoudlyInsteadOfOverflowing() {
        assertThatThrownBy(() -> Money.ofMinor(Long.MAX_VALUE, "INR").plus(Money.ofMinor(1, "INR")))
                .isInstanceOf(ArithmeticException.class);
    }

    @Test
    void rejectsCodesThatAreNotSpendableCurrencies() {
        assertThatThrownBy(() -> Money.ofMinor(1, "XXX")).isInstanceOf(DomainException.class);
        assertThatThrownBy(() -> Money.ofMinor(1, "RUPEES")).isInstanceOf(DomainException.class);
    }

    @Test
    void storesTheRateAsTheExactStringItWasGiven() {
        assertThat(FxRate.of("THB", "INR", "2.4512").rateString()).isEqualTo("2.4512");
        assertThatThrownBy(() -> FxRate.of("THB", "INR", "0")).isInstanceOf(DomainException.class);
        assertThatThrownBy(() -> FxRate.of("THB", "INR", "lots")).isInstanceOf(DomainException.class);
    }
}
