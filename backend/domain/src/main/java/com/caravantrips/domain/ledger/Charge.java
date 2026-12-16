package com.caravantrips.domain.ledger;

import com.caravantrips.domain.money.Money;
import java.util.Map;

/** One paid expense as the ledger sees it: who paid, and what each person's share was. */
public record Charge(String paidBy, Money amount, Map<String, Money> shares) {

    public Charge {
        shares = Map.copyOf(shares);
    }
}
