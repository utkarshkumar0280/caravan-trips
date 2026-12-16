package com.caravantrips.api.expense;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * The body of {@code POST /api/trips/{tripId}/expenses}. Shapes and sizes are
 * checked here with Jakarta Validation; money and split rules are checked by
 * the domain, which is the one place that knows them.
 */
public record CreateExpenseRequest(
        @NotBlank @Size(max = 200) String description,
        @NotBlank @Size(max = 40) String category,
        @NotNull LocalDate date,
        @NotNull @Pattern(regexp = "paid|planned") String status,
        @NotBlank String paidBy,
        @NotNull @Valid MoneyDto amount,
        @Pattern(regexp = "\\d+(\\.\\d+)?", message = "must be a decimal string such as 2.4512") String fxRate,
        @NotNull @Valid SplitDto split) {
}
