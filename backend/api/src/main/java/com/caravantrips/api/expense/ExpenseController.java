package com.caravantrips.api.expense;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** HTTP in and out for expenses. No rules live here; they are in {@link ExpenseService}. */
@RestController
@Validated
@RequestMapping("/api/trips/{tripId}/expenses")
class ExpenseController {

    static final String IDEMPOTENCY_KEY = "Idempotency-Key";
    static final String REPLAYED = "Idempotent-Replayed";

    private final ExpenseService expenses;

    ExpenseController(ExpenseService expenses) {
        this.expenses = expenses;
    }

    @GetMapping
    List<ExpenseResponse> list(@PathVariable String tripId) {
        return expenses.list(tripId);
    }

    /**
     * Adds an expense. The client must send an {@code Idempotency-Key} header,
     * a fresh UUID per new expense, and send the same key again on a retry.
     */
    @PostMapping
    ResponseEntity<ExpenseResponse> create(
            @PathVariable String tripId,
            @RequestHeader(IDEMPOTENCY_KEY) @Size(min = 8, max = 100) String idempotencyKey,
            @Valid @RequestBody CreateExpenseRequest request) {
        ExpenseService.Created result = expenses.create(tripId, idempotencyKey, request);
        URI location = URI.create("/api/trips/" + tripId + "/expenses/" + result.expense().id());
        return ResponseEntity.created(location)
                .header(REPLAYED, Boolean.toString(result.replayed()))
                .body(result.expense());
    }
}
