package com.caravantrips.domain.split;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.caravantrips.domain.money.Money;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.junit.jupiter.api.Test;

class SplitEngineTest {

    private static final Money FLIGHT = Money.ofMinor(3_340_000, "INR");

    @Test
    void splitsEquallyToThePaisa() {
        var shares = SplitEngine.shares(FLIGHT, new SplitRule.Equal(List.of("utkarsh", "ankit", "aiiyan")));

        assertThat(shares).containsExactly(
                Map.entry("aiiyan", Money.ofMinor(1_113_334, "INR")),
                Map.entry("ankit", Money.ofMinor(1_113_333, "INR")),
                Map.entry("utkarsh", Money.ofMinor(1_113_333, "INR")));
    }

    @Test
    void acceptsExactSharesThatAddUp() {
        var rule = new SplitRule.Exact(Map.of("ankit", 40_000L, "pranay", 60_000L));

        assertThat(SplitEngine.shares(Money.ofMinor(100_000, "INR"), rule))
                .containsEntry("ankit", Money.ofMinor(40_000, "INR"))
                .containsEntry("pranay", Money.ofMinor(60_000, "INR"));
    }

    @Test
    void rejectsExactSharesThatMissTheTotal() {
        var rule = new SplitRule.Exact(Map.of("ankit", 40_000L, "pranay", 59_000L));

        assertThatThrownBy(() -> SplitEngine.shares(Money.ofMinor(100_000, "INR"), rule))
                .isInstanceOf(InvalidSplitException.class)
                .hasMessageContaining("1000 minor units short of");
    }

    @Test
    void rejectsRulesThatMakeNoSense() {
        assertThatThrownBy(() -> new SplitRule.Equal(List.of())).isInstanceOf(InvalidSplitException.class);
        assertThatThrownBy(() -> new SplitRule.Equal(List.of("a", "a"))).isInstanceOf(InvalidSplitException.class);
        assertThatThrownBy(() -> new SplitRule.Weighted(Map.of("a", 0L))).isInstanceOf(InvalidSplitException.class);
        assertThatThrownBy(() -> new SplitRule.Weighted(Map.of("a", -1L, "b", 2L)))
                .isInstanceOf(InvalidSplitException.class);
    }

    /** A home-made property test: thousands of awkward splits, and not one loses a paisa. */
    @Test
    void sharesAlwaysAddUpToTheTotal() {
        Random random = new Random(42);
        for (int run = 0; run < 2_000; run++) {
            long total = random.nextLong(0, 10_000_000);
            int people = random.nextInt(1, 13);
            Map<String, Long> weights = new java.util.HashMap<>();
            for (int p = 0; p < people; p++) {
                weights.put("member-" + p, (long) random.nextInt(1, 10));
            }

            long sum = Allocator.allocate(total, weights).values().stream().mapToLong(Long::longValue).sum();

            assertThat(sum).as("total %d over %s", total, weights).isEqualTo(total);
        }
    }
}
