package com.caravantrips.api.trip;

import java.util.List;
import java.util.Map;

/**
 * Who owes whom, in minor units of the trip's home currency. In
 * {@code netMinor}, positive means the group owes that member.
 */
public record BalancesResponse(String currency, Map<String, Long> netMinor, List<Transfer> transfers) {

    public record Transfer(String from, String to, long amountMinor) {
    }
}
