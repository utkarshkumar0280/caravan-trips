package com.caravantrips.persistence.expense;

import com.caravantrips.domain.money.Money;

/**
 * Money as stored: a 64-bit whole number of minor units (BSON {@code long},
 * shown as {@code NumberLong} in the shell) plus the ISO 4217 code. Never a
 * {@code double}, never {@code Decimal128} (ADR-001).
 */
public record MoneyDocument(long amountMinor, String currency) {

    public static MoneyDocument from(Money money) {
        return new MoneyDocument(money.minorUnits(), money.currency().getCurrencyCode());
    }

    public Money toMoney() {
        return Money.ofMinor(amountMinor, currency);
    }
}
