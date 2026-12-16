package com.caravantrips.api.demo;

import com.caravantrips.persistence.trip.MemberDocument;
import com.caravantrips.persistence.trip.TripDocument;
import com.caravantrips.persistence.trip.TripRepository;
import java.time.LocalDate;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Loads the Himachal trip that every visitor sees as the demo. The member ids
 * match the web app's seed data, so expenses the web app syncs line up.
 */
@Component
public class DemoTripSeeder {

    public static final String DEMO_TRIP_ID = "himalayan-2026";

    private static final Logger log = LoggerFactory.getLogger(DemoTripSeeder.class);

    private final TripRepository trips;
    private final boolean enabled;

    public DemoTripSeeder(TripRepository trips, @Value("${caravan.demo.enabled:true}") boolean enabled) {
        this.trips = trips;
        this.enabled = enabled;
    }

    public void seedIfMissing() {
        if (!enabled || trips.existsById(DEMO_TRIP_ID)) {
            return;
        }
        trips.save(new TripDocument(
                DEMO_TRIP_ID,
                "The Himalayan",
                "INR",
                LocalDate.of(2026, 12, 21),
                LocalDate.of(2026, 12, 28),
                List.of(
                        new MemberDocument("utkarsh", "Utkarsh Kumar"),
                        new MemberDocument("ankit", "Ankit Kumar"),
                        new MemberDocument("aiiyan", "Aiiyan"),
                        new MemberDocument("pranay", "Pranay Verma")),
                TripDocument.SCHEMA_VERSION));
        log.info("Created the demo trip {}", DEMO_TRIP_ID);
    }
}
