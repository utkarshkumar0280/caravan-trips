package com.caravantrips.domain.split;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;

/**
 * Divides a whole number of minor units by weight so the parts always add up
 * to the total (ADR-002). This is the "largest remainder" method.
 *
 * <ol>
 *   <li>Each person gets {@code floor(total * weight / sumOfWeights)}.</li>
 *   <li>Rounding down leaves a few minor units over (always fewer than the
 *       number of people).</li>
 *   <li>Those go one each to whoever lost the most to rounding, that is the
 *       largest remainder {@code total * weight mod sumOfWeights}.</li>
 *   <li>Ties go to the id that sorts first by UTF-16 code unit, which is what
 *       both Java's {@link String#compareTo} and JavaScript's {@code <} do.</li>
 * </ol>
 *
 * <p>Everything is integer maths, so the same input gives the same answer on
 * every machine and in both languages. {@code test-vectors/allocation.json}
 * holds the shared answer key.
 */
public final class Allocator {

    private Allocator() {
    }

    public static SortedMap<String, Long> allocate(long totalMinor, Map<String, Long> weights) {
        if (totalMinor < 0) {
            throw new InvalidSplitException("Cannot split a negative amount");
        }
        long weightSum = weights.values().stream().mapToLong(Long::longValue).sum();
        if (weights.isEmpty() || weightSum <= 0) {
            throw new InvalidSplitException("Split weights must add up to more than zero");
        }

        SortedMap<String, Long> shares = new TreeMap<>();
        List<Remainder> remainders = new ArrayList<>();
        long allocated = 0;
        for (Map.Entry<String, Long> entry : weights.entrySet()) {
            long scaled = Math.multiplyExact(totalMinor, entry.getValue());
            long share = scaled / weightSum;
            shares.put(entry.getKey(), share);
            remainders.add(new Remainder(entry.getKey(), scaled % weightSum));
            allocated += share;
        }

        remainders.sort(Comparator.comparingLong(Remainder::value).reversed().thenComparing(Remainder::id));
        long leftover = totalMinor - allocated;
        for (int i = 0; i < leftover; i++) {
            shares.merge(remainders.get(i).id(), 1L, Long::sum);
        }
        return shares;
    }

    private record Remainder(String id, long value) {
    }
}
