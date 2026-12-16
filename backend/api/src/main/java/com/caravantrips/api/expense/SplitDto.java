package com.caravantrips.api.expense;

import com.caravantrips.domain.DomainException;
import com.caravantrips.domain.split.SplitRule;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.Map;

/**
 * A split rule on the wire. {@code mode} says which other field is used:
 * {@code participants} for equal, {@code weights} for weighted,
 * {@code amountsMinor} for exact.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SplitDto(
        @NotBlank @Pattern(regexp = "equal|weighted|exact") String mode,
        List<String> participants,
        Map<String, Long> weights,
        Map<String, Long> amountsMinor) {

    public static SplitDto from(SplitRule rule) {
        return switch (rule) {
            case SplitRule.Equal equal -> new SplitDto("equal", equal.participants(), null, null);
            case SplitRule.Weighted weighted -> new SplitDto("weighted", null, weighted.weights(), null);
            case SplitRule.Exact exact -> new SplitDto("exact", null, null, exact.amountsMinor());
        };
    }

    public SplitRule toRule() {
        return switch (mode) {
            case "equal" -> new SplitRule.Equal(required(participants, "participants"));
            case "weighted" -> new SplitRule.Weighted(required(weights, "weights"));
            case "exact" -> new SplitRule.Exact(required(amountsMinor, "amountsMinor"));
            default -> throw new DomainException("Unknown split mode: " + mode);
        };
    }

    private <T> T required(T value, String field) {
        if (value == null) {
            throw new DomainException("A " + mode + " split needs " + field);
        }
        return value;
    }
}
