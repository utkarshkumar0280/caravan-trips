package com.caravantrips.domain.ledger;

import com.caravantrips.domain.money.Money;

/** Money one member has already sent another to settle up. */
public record Payment(String from, String to, Money amount) {
}
