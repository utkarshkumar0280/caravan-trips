package com.caravantrips.api.trip;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/trips/{tripId}")
class TripController {

    private final TripService trips;

    TripController(TripService trips) {
        this.trips = trips;
    }

    @GetMapping
    TripResponse get(@PathVariable String tripId) {
        return trips.get(tripId);
    }

    @GetMapping("/balances")
    BalancesResponse balances(@PathVariable String tripId) {
        return trips.balances(tripId);
    }
}
