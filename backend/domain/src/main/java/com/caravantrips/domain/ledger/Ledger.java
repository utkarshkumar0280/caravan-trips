package com.caravantrips.domain.ledger;

import com.caravantrips.domain.money.Money;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.Currency;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;

/**
 * Who owes whom. All amounts must already be in the trip's home currency.
 */
public final class Ledger {

    private Ledger() {
    }

    /**
     * Net position per member. Positive means the group owes them money,
     * negative means they owe the group. The values always add up to zero.
     */
    public static SortedMap<String, Money> netBalances(
            Currency currency, Collection<String> memberIds, List<Charge> charges, List<Payment> payments) {
        SortedMap<String, Money> net = new TreeMap<>();
        memberIds.forEach(id -> net.put(id, Money.zero(currency)));

        for (Charge charge : charges) {
            add(net, charge.paidBy(), charge.amount());
            charge.shares().forEach((id, share) -> add(net, id, share.negate()));
        }
        for (Payment payment : payments) {
            add(net, payment.from(), payment.amount());
            add(net, payment.to(), payment.amount().negate());
        }
        return net;
    }

    /**
     * The transfers that settle everyone. Greedy: the biggest debtor pays the
     * biggest creditor, again and again. Ties go to the id that sorts first,
     * so the answer is always the same. {@code test-vectors/settle-up.json}
     * holds the shared answer key.
     */
    public static List<Transfer> settleUp(Map<String, Money> net) {
        List<Position> creditors = new ArrayList<>();
        List<Position> debtors = new ArrayList<>();
        net.forEach((id, balance) -> {
            if (balance.isPositive()) {
                creditors.add(new Position(id, balance.minorUnits()));
            } else if (balance.isNegative()) {
                debtors.add(new Position(id, -balance.minorUnits()));
            }
        });
        Comparator<Position> largestFirst =
                Comparator.comparingLong(Position::getAmount).reversed().thenComparing(Position::getId);
        creditors.sort(largestFirst);
        debtors.sort(largestFirst);

        List<Transfer> transfers = new ArrayList<>();
        int c = 0;
        int d = 0;
        while (c < creditors.size() && d < debtors.size()) {
            Position creditor = creditors.get(c);
            Position debtor = debtors.get(d);
            long amount = Math.min(creditor.amount, debtor.amount);
            Currency currency = net.get(creditor.id).currency();
            transfers.add(new Transfer(debtor.id, creditor.id, new Money(amount, currency)));
            creditor.amount -= amount;
            debtor.amount -= amount;
            if (creditor.amount == 0) {
                c++;
            }
            if (debtor.amount == 0) {
                d++;
            }
        }
        return transfers;
    }

    private static void add(Map<String, Money> net, String id, Money amount) {
        net.merge(id, amount, Money::plus);
    }

    /** A mutable running balance, used only inside {@link #settleUp}. */
    private static final class Position {
        private final String id;
        private long amount;

        Position(String id, long amount) {
            this.id = id;
            this.amount = amount;
        }

        String getId() {
            return id;
        }

        long getAmount() {
            return amount;
        }
    }
}
