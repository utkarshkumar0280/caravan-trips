package com.caravantrips.api.expense;

import com.caravantrips.api.error.IdempotencyKeyReusedException;
import com.caravantrips.api.trip.TripLookup;
import com.caravantrips.domain.DomainException;
import com.caravantrips.domain.money.FxRate;
import com.caravantrips.domain.money.Money;
import com.caravantrips.domain.split.SplitEngine;
import com.caravantrips.domain.split.SplitRule;
import com.caravantrips.persistence.expense.ExpenseDocument;
import com.caravantrips.persistence.expense.ExpenseRepository;
import com.caravantrips.persistence.expense.MoneyDocument;
import com.caravantrips.persistence.expense.SplitDocument;
import com.caravantrips.persistence.trip.TripDocument;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

/**
 * Adds and lists expenses. The controller only deals with HTTP; this class
 * applies the rules and the domain does the maths.
 */
@Service
public class ExpenseService {

    private final TripLookup trips;
    private final ExpenseRepository expenses;
    private final RequestFingerprint fingerprint;
    private final Clock clock;

    ExpenseService(TripLookup trips, ExpenseRepository expenses, RequestFingerprint fingerprint, Clock clock) {
        this.trips = trips;
        this.expenses = expenses;
        this.fingerprint = fingerprint;
        this.clock = clock;
    }

    /** What happened to a create request: a new expense, or a safe replay of an earlier one. */
    public record Created(ExpenseResponse expense, boolean replayed) {
    }

    public List<ExpenseResponse> list(String tripId) {
        trips.require(tripId);
        return expenses.findByTripIdOrderByDateAscCreatedAtAsc(tripId).stream()
                .map(ExpenseResponse::from)
                .toList();
    }

    public Created create(String tripId, String idempotencyKey, CreateExpenseRequest request) {
        TripDocument trip = trips.require(tripId);
        String requestHash = fingerprint.of(request);

        // ADR-003: a phone that lost signal will send the same request again.
        // The same key with the same body returns the first answer, unchanged.
        var earlier = expenses.findByTripIdAndIdempotencyKey(tripId, idempotencyKey);
        if (earlier.isPresent()) {
            return replay(earlier.get(), requestHash);
        }

        ExpenseDocument expense = buildExpense(trip, idempotencyKey, requestHash, request);
        try {
            return new Created(ExpenseResponse.from(expenses.insert(expense)), false);
        } catch (DuplicateKeyException raceLost) {
            // Two copies of the same request arrived at once and the other one won.
            // The unique index stopped the duplicate; answer with the winner.
            return replay(expenses.findByTripIdAndIdempotencyKey(tripId, idempotencyKey).orElseThrow(), requestHash);
        }
    }

    private Created replay(ExpenseDocument earlier, String requestHash) {
        if (!earlier.requestHash().equals(requestHash)) {
            throw new IdempotencyKeyReusedException();
        }
        return new Created(ExpenseResponse.from(earlier), true);
    }

    private ExpenseDocument buildExpense(
            TripDocument trip, String idempotencyKey, String requestHash, CreateExpenseRequest request) {
        Money original = request.amount().toMoney();
        if (!original.isPositive()) {
            throw new DomainException("An expense must be more than zero");
        }
        Money homeCurrency = Money.zero(Money.currencyOf(trip.homeCurrency()));
        FxRate fxRate = rateFor(original, homeCurrency, request.fxRate());
        Money amount = fxRate == null ? original : fxRate.convert(original);

        SplitRule rule = request.split().toRule();
        requireMember(trip, request.paidBy());
        rule.memberIds().forEach(memberId -> requireMember(trip, memberId));
        Map<String, Long> shares = new TreeMap<>();
        SplitEngine.shares(amount, rule).forEach((memberId, share) -> shares.put(memberId, share.minorUnits()));

        return new ExpenseDocument(
                UUID.randomUUID().toString(),
                trip.id(),
                idempotencyKey,
                requestHash,
                request.description().strip(),
                request.category(),
                request.date(),
                request.status(),
                request.paidBy(),
                MoneyDocument.from(original),
                fxRate == null ? null : fxRate.rateString(),
                MoneyDocument.from(amount),
                SplitDocument.from(rule),
                shares,
                // MongoDB keeps milliseconds. Trim here so the first answer and a replay match exactly.
                clock.instant().truncatedTo(ChronoUnit.MILLIS),
                ExpenseDocument.SCHEMA_VERSION);
    }

    /** ADR-001: a foreign amount needs the rate used at entry; a home amount must not have one. */
    private static FxRate rateFor(Money original, Money home, String rate) {
        boolean foreign = !original.currency().equals(home.currency());
        if (foreign && rate == null) {
            throw new DomainException("An expense in " + original.currency() + " needs the exchange rate to "
                    + home.currency() + " that was used, such as \"2.4512\"");
        }
        if (!foreign && rate != null) {
            throw new DomainException("This expense is already in " + home.currency() + ", so it takes no exchange rate");
        }
        return foreign ? FxRate.of(original.currency().getCurrencyCode(), home.currency().getCurrencyCode(), rate) : null;
    }

    private static void requireMember(TripDocument trip, String memberId) {
        if (!trip.hasMember(memberId)) {
            throw new DomainException(memberId + " is not on this trip");
        }
    }
}
