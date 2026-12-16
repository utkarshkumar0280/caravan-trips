package com.caravantrips.domain.split;

import com.caravantrips.domain.money.Money;
import java.util.SortedMap;
import java.util.TreeMap;

/**
 * Turns an amount and a {@link SplitRule} into exact shares (ADR-002).
 *
 * <p>The rule is the source of truth. The shares this returns are stored next
 * to it so that reads are cheap and history is easy to audit, but they are
 * always recomputed here, never typed in by hand.
 */
public final class SplitEngine {

    private SplitEngine() {
    }

    public static SortedMap<String, Money> shares(Money amount, SplitRule rule) {
        SortedMap<String, Long> minor = switch (rule) {
            case SplitRule.Equal equal -> Allocator.allocate(amount.minorUnits(), SplitRule.unitWeights(equal.participants()));
            case SplitRule.Weighted weighted -> Allocator.allocate(amount.minorUnits(), weighted.weights());
            case SplitRule.Exact exact -> checkedExact(amount, exact);
        };
        SortedMap<String, Money> shares = new TreeMap<>();
        minor.forEach((id, value) -> shares.put(id, new Money(value, amount.currency())));
        return shares;
    }

    private static SortedMap<String, Long> checkedExact(Money amount, SplitRule.Exact exact) {
        long sum = 0;
        for (long part : exact.amountsMinor().values()) {
            sum = Math.addExact(sum, part);
        }
        long difference = amount.minorUnits() - sum;
        if (difference != 0) {
            String direction = difference > 0 ? "short of" : "over";
            throw new InvalidSplitException("The exact shares are " + Math.abs(difference)
                    + " minor units " + direction + " the total of " + amount);
        }
        return new TreeMap<>(exact.amountsMinor());
    }
}
