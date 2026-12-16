package com.caravantrips.domain.vectors;

import static org.assertj.core.api.Assertions.assertThat;

import com.caravantrips.domain.ledger.Ledger;
import com.caravantrips.domain.ledger.Transfer;
import com.caravantrips.domain.money.FxRate;
import com.caravantrips.domain.money.Money;
import com.caravantrips.domain.split.Allocator;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Stream;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;

/**
 * Runs the Java engine against the shared answer key. The web app runs the
 * same files, so the two can never disagree silently.
 */
class GoldenVectorTest {

    static Stream<Named<JsonNode>> allocation() {
        return named("allocation.json");
    }

    static Stream<Named<JsonNode>> settleUp() {
        return named("settle-up.json");
    }

    static Stream<Named<JsonNode>> fxConversion() {
        return named("fx-conversion.json");
    }

    @ParameterizedTest
    @MethodSource("allocation")
    void allocatesExactlyAsTheAnswerKeySays(JsonNode c) {
        Map<String, Long> weights = new LinkedHashMap<>();
        c.get("weights").properties().forEach(e -> weights.put(e.getKey(), e.getValue().asLong()));

        Map<String, Long> expected = new TreeMap<>();
        c.get("expectedShares").properties().forEach(e -> expected.put(e.getKey(), e.getValue().asLong()));

        assertThat(Allocator.allocate(c.get("totalMinor").asLong(), weights)).isEqualTo(expected);
    }

    @ParameterizedTest
    @MethodSource("settleUp")
    void settlesUpExactlyAsTheAnswerKeySays(JsonNode c) {
        Map<String, Money> net = new TreeMap<>();
        c.get("net").properties().forEach(e -> net.put(e.getKey(), Money.ofMinor(e.getValue().asLong(), "INR")));

        List<Transfer> expected = new ArrayList<>();
        for (JsonNode t : c.get("expectedTransfers")) {
            expected.add(new Transfer(t.get("from").asString(), t.get("to").asString(),
                    Money.ofMinor(t.get("amountMinor").asLong(), "INR")));
        }

        assertThat(Ledger.settleUp(net)).isEqualTo(expected);
    }

    @ParameterizedTest
    @MethodSource("fxConversion")
    void convertsExactlyAsTheAnswerKeySays(JsonNode c) {
        FxRate rate = FxRate.of(c.get("from").asString(), c.get("to").asString(), c.get("rate").asString());
        Money amount = Money.ofMinor(c.get("amountMinor").asLong(), c.get("from").asString());

        assertThat(rate.convert(amount)).isEqualTo(Money.ofMinor(c.get("expectedMinor").asLong(), c.get("to").asString()));
    }

    private static Stream<Named<JsonNode>> named(String file) {
        return StreamSupport.stream(TestVectors.cases(file).spliterator(), false)
                .map(c -> Named.of(c.get("name").asString(), c));
    }
}
