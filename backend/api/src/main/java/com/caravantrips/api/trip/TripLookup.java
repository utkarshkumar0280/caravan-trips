package com.caravantrips.api.trip;

import com.caravantrips.api.error.TripNotFoundException;
import com.caravantrips.persistence.trip.TripDocument;
import com.caravantrips.persistence.trip.TripRepository;
import org.springframework.stereotype.Component;

/** Finds a trip or answers 404, so no caller has to repeat that check. */
@Component
public class TripLookup {

    private final TripRepository trips;

    TripLookup(TripRepository trips) {
        this.trips = trips;
    }

    public TripDocument require(String tripId) {
        return trips.findById(tripId).orElseThrow(() -> new TripNotFoundException(tripId));
    }
}
