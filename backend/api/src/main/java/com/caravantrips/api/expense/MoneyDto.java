package com.caravantrips.api.expense;

import com.caravantrips.domain.money.Money;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Money on the wire: whole minor units as a JSON integer plus the ISO 4217
 * code, for example {@code {"amountMinor": 3340000, "currency": "INR"}}.
 * JavaScript reads integers exactly up to 2^53, far above any trip (ADR-001).
 */
public record MoneyDto(long amountMinor, @NotBlank @Pattern(regexp = "[A-Z]{3}") String currency) {

    public static MoneyDto from(Money money) {
        return new MoneyDto(money.minorUnits(), money.currency().getCurrencyCode());
    }

    public Money toMoney() {
        return Money.ofMinor(amountMinor, currency);
    }
}
