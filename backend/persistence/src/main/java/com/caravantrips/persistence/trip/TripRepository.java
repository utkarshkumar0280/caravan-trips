package com.caravantrips.persistence.trip;

import org.springframework.data.mongodb.repository.MongoRepository;

public interface TripRepository extends MongoRepository<TripDocument, String> {
}
