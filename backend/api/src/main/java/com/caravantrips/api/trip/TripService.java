package com.caravantrips.api.trip;

import com.caravantrips.domain.ledger.Charge;
import com.caravantrips.domain.ledger.Ledger;
import com.caravantrips.domain.money.Money;
import com.caravantrips.persistence.expense.ExpenseDocument;
import com.caravantrips.persistence.expense.ExpenseRepository;
import com.caravantrips.persistence.trip.MemberDocument;
import com.caravantrips.persistence.trip.TripDocument;
import java.util.Currency;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Service;

@Service
class TripService {

    private final TripLookup trips;
    private final ExpenseRepository expenses;

    TripService(TripLookup trips, ExpenseRepository expenses) {
        this.trips = trips;
        this.expenses = expenses;
    }

    TripResponse get(String tripId) {
        return TripResponse.from(trips.require(tripId));
    }

    /**
     * The Java engine is the one whose answer counts. Planned expenses are left
     * out: nobody should owe money for an estimate.
     */
    BalancesResponse balances(String tripId) {
        TripDocument trip = trips.require(tripId);
        Currency currency = Money.currencyOf(trip.homeCurrency());

        List<Charge> charges = expenses.findByTripIdOrderByDateAscCreatedAtAsc(tripId).stream()
                .filter(expense -> ExpenseDocument.PAID.equals(expense.status()))
                .map(expense -> toCharge(expense, currency))
                .toList();
        List<String> memberIds = trip.members().stream().map(MemberDocument::id).toList();
        // Settlements arrive with the data model in step 2, so there are no payments yet.
        Map<String, Money> net = Ledger.netBalances(currency, memberIds, charges, List.of());

        Map<String, Long> netMinor = new TreeMap<>();
        net.forEach((id, money) -> netMinor.put(id, money.minorUnits()));
        List<BalancesResponse.Transfer> transfers = Ledger.settleUp(net).stream()
                .map(t -> new BalancesResponse.Transfer(t.from(), t.to(), t.amount().minorUnits()))
                .toList();
        return new BalancesResponse(currency.getCurrencyCode(), netMinor, transfers);
    }

    private static Charge toCharge(ExpenseDocument expense, Currency currency) {
        Map<String, Money> shares = new TreeMap<>();
        expense.shares().forEach((id, minor) -> shares.put(id, new Money(minor, currency)));
        return new Charge(expense.paidBy(), new Money(expense.amount().amountMinor(), currency), shares);
    }
}
