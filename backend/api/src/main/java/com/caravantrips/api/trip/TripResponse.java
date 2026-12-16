package com.caravantrips.api.trip;

import com.caravantrips.persistence.trip.TripDocument;
import java.time.LocalDate;
import java.util.List;

public record TripResponse(
        String id, String name, String homeCurrency, LocalDate startDate, LocalDate endDate, List<Member> members) {

    public record Member(String id, String name) {
    }

    static TripResponse from(TripDocument trip) {
        return new TripResponse(trip.id(), trip.name(), trip.homeCurrency(), trip.startDate(), trip.endDate(),
                trip.members().stream().map(m -> new Member(m.id(), m.name())).toList());
    }
}
