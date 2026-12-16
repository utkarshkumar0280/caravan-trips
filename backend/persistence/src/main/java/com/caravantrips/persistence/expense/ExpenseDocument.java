package com.caravantrips.persistence.expense;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * One expense. Expenses get their own collection, not an array inside the
 * trip, because they grow without limit and four people add them at once.
 *
 * <ul>
 *   <li>{@code original} is what was paid, in the currency it was paid in.</li>
 *   <li>{@code fxRate} is the exact rate used to convert it, as a string, or
 *       null when it was already in the trip's home currency (ADR-001).</li>
 *   <li>{@code amount} is the same expense in the trip's home currency.</li>
 *   <li>{@code split} is the rule; {@code shares} is what the domain engine
 *       worked out from it, stored beside it for cheap reads (ADR-002).</li>
 *   <li>{@code idempotencyKey} and {@code requestHash} make a retried request
 *       safe: the same key never creates a second expense (ADR-003).</li>
 * </ul>
 */
@Document("expenses")
public record ExpenseDocument(
        @Id String id,
        String tripId,
        String idempotencyKey,
        String requestHash,
        String description,
        String category,
        LocalDate date,
        String status,
        String paidBy,
        MoneyDocument original,
        String fxRate,
        MoneyDocument amount,
        SplitDocument split,
        Map<String, Long> shares,
        Instant createdAt,
        int schemaVersion) {

    public static final int SCHEMA_VERSION = 1;
    public static final String PAID = "paid";
    public static final String PLANNED = "planned";
}
