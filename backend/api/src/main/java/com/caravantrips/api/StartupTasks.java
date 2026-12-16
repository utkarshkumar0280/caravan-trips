package com.caravantrips.api;

import com.caravantrips.api.demo.DemoTripSeeder;
import com.caravantrips.persistence.MongoIndexes;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Runs once the app has started: make sure indexes exist, then load the demo trip. */
@Component
class StartupTasks implements ApplicationRunner {

    private final MongoIndexes indexes;
    private final DemoTripSeeder demoTrip;

    StartupTasks(MongoIndexes indexes, DemoTripSeeder demoTrip) {
        this.indexes = indexes;
        this.demoTrip = demoTrip;
    }

    @Override
    public void run(ApplicationArguments args) {
        indexes.ensure();
        demoTrip.seedIfMissing();
    }
}
