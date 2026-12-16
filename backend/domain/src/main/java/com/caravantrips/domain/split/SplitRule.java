package com.caravantrips.domain.split;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * How an expense is shared (ADR-002). The rule is what gets stored and what a
 * person edits; the shares are always worked out from it by {@link SplitEngine}.
 *
 * <p>A sealed interface lists every kind of rule in one place, so a
 * {@code switch} over it must handle each kind or the code does not compile.
 */
public sealed interface SplitRule {

    /** Everyone named pays the same, give or take a paisa. */
    record Equal(List<String> participants) implements SplitRule {
        public Equal {
            participants = List.copyOf(participants);
            if (participants.isEmpty()) {
                throw new InvalidSplitException("An equal split needs at least one person");
            }
            if (new TreeSet<>(participants).size() != participants.size()) {
                throw new InvalidSplitException("A person appears twice in the split");
            }
        }

        @Override
        public Set<String> memberIds() {
            return new TreeSet<>(participants);
        }
    }

    /** Shares in proportion to a weight each, such as 2:1:1 when one person had two nights. */
    record Weighted(Map<String, Long> weights) implements SplitRule {
        public Weighted {
            weights = Map.copyOf(weights);
            if (weights.isEmpty()) {
                throw new InvalidSplitException("A weighted split needs at least one person");
            }
            if (weights.values().stream().anyMatch(weight -> weight < 0)) {
                throw new InvalidSplitException("Split weights cannot be negative");
            }
            if (weights.values().stream().mapToLong(Long::longValue).sum() <= 0) {
                throw new InvalidSplitException("Split weights must add up to more than zero");
            }
        }

        @Override
        public Set<String> memberIds() {
            return new TreeSet<>(weights.keySet());
        }
    }

    /** An exact amount per person, in minor units: "I didn't have the drink". */
    record Exact(Map<String, Long> amountsMinor) implements SplitRule {
        public Exact {
            amountsMinor = Map.copyOf(amountsMinor);
            if (amountsMinor.isEmpty()) {
                throw new InvalidSplitException("An exact split needs at least one person");
            }
            if (amountsMinor.values().stream().anyMatch(amount -> amount < 0)) {
                throw new InvalidSplitException("An exact share cannot be negative");
            }
        }

        @Override
        public Set<String> memberIds() {
            return new TreeSet<>(amountsMinor.keySet());
        }
    }

    /** Everyone this rule charges, sorted by id. */
    Set<String> memberIds();

    /** Equal weights of 1, used to treat an equal split as a weighted one. */
    static Map<String, Long> unitWeights(List<String> ids) {
        Map<String, Long> weights = new LinkedHashMap<>();
        ids.forEach(id -> weights.put(id, 1L));
        return weights;
    }
}
