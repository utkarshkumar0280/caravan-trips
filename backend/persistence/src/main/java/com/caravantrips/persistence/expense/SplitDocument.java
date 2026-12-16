package com.caravantrips.persistence.expense;

import com.caravantrips.domain.split.SplitRule;
import java.util.List;
import java.util.Map;

/**
 * A {@link SplitRule} as stored. Only the field for its own mode is filled.
 * The {@code mode} names match the API and the web app.
 */
public record SplitDocument(
        String mode, List<String> participants, Map<String, Long> weights, Map<String, Long> amountsMinor) {

    public static final String EQUAL = "equal";
    public static final String WEIGHTED = "weighted";
    public static final String EXACT = "exact";

    public static SplitDocument from(SplitRule rule) {
        return switch (rule) {
            case SplitRule.Equal equal -> new SplitDocument(EQUAL, equal.participants(), null, null);
            case SplitRule.Weighted weighted -> new SplitDocument(WEIGHTED, null, weighted.weights(), null);
            case SplitRule.Exact exact -> new SplitDocument(EXACT, null, null, exact.amountsMinor());
        };
    }

    public SplitRule toRule() {
        return switch (mode) {
            case EQUAL -> new SplitRule.Equal(participants);
            case WEIGHTED -> new SplitRule.Weighted(weights);
            case EXACT -> new SplitRule.Exact(amountsMinor);
            default -> throw new IllegalStateException("Unknown split mode in the database: " + mode);
        };
    }
}
