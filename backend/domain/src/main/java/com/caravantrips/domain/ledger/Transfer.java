package com.caravantrips.domain.ledger;

import com.caravantrips.domain.money.Money;

/** A payment someone should make to settle the group. */
public record Transfer(String from, String to, Money amount) {
}
