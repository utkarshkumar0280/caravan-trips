package com.caravantrips.api.expense;

import com.caravantrips.persistence.expense.ExpenseDocument;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.TreeMap;

/** An expense as the API returns it, including the shares the server worked out. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ExpenseResponse(
        String id,
        String tripId,
        String description,
        String category,
        LocalDate date,
        String status,
        String paidBy,
        MoneyDto original,
        String fxRate,
        MoneyDto amount,
        SplitDto split,
        Map<String, Long> sharesMinor,
        Instant createdAt) {

    static ExpenseResponse from(ExpenseDocument doc) {
        return new ExpenseResponse(
                doc.id(),
                doc.tripId(),
                doc.description(),
                doc.category(),
                doc.date(),
                doc.status(),
                doc.paidBy(),
                MoneyDto.from(doc.original().toMoney()),
                doc.fxRate(),
                MoneyDto.from(doc.amount().toMoney()),
                SplitDto.from(doc.split().toRule()),
                new TreeMap<>(doc.shares()),
                doc.createdAt());
    }
}
