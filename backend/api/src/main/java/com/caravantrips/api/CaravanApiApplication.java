package com.caravantrips.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;

/**
 * Starts the API. Scans {@code com.caravantrips} so it also finds the
 * persistence module's repositories and components.
 */
@SpringBootApplication(scanBasePackages = "com.caravantrips")
@EnableMongoRepositories(basePackages = "com.caravantrips.persistence")
public class CaravanApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(CaravanApiApplication.class, args);
    }
}
