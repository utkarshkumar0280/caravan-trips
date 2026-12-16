package com.caravantrips.domain.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import com.caravantrips.domain.money.Money;
import com.caravantrips.domain.split.SplitEngine;
import com.caravantrips.domain.split.SplitRule;
import java.util.Currency;
import java.util.List;
import org.junit.jupiter.api.Test;

class LedgerTest {

    private static final Currency INR = Money.currencyOf("INR");
    private static final List<String> CREW = List.of("aiiyan", "ankit", "pranay", "utkarsh");

    @Test
    void balancesAlwaysAddUpToZero() {
        Money flight = Money.ofMinor(3_340_000, "INR");
        Charge charge = new Charge("aiiyan", flight,
                SplitEngine.shares(flight, new SplitRule.Equal(List.of("utkarsh", "ankit", "aiiyan"))));

        var net = Ledger.netBalances(INR, CREW, List.of(charge), List.of());

        assertThat(net.get("aiiyan")).isEqualTo(Money.ofMinor(2_226_666, "INR"));
        assertThat(net.get("pranay")).isEqualTo(Money.zero(INR));
        assertThat(net.values().stream().mapToLong(Money::minorUnits).sum()).isZero();
    }

    @Test
    void aRecordedPaymentReducesWhatIsOwed() {
        Money dinner = Money.ofMinor(4_000, "INR");
        Charge charge = new Charge("ankit", dinner, SplitEngine.shares(dinner, new SplitRule.Equal(List.of("ankit", "pranay"))));
        Payment paidBack = new Payment("pranay", "ankit", Money.ofMinor(2_000, "INR"));

        var net = Ledger.netBalances(INR, CREW, List.of(charge), List.of(paidBack));

        assertThat(Ledger.settleUp(net)).isEmpty();
    }
}
