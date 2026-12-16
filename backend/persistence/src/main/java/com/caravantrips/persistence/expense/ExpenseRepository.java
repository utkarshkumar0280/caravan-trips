package com.caravantrips.persistence.expense;

import java.util.List;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;

/** Every query names the trip, so one trip's data never leaks into another's. */
public interface ExpenseRepository extends MongoRepository<ExpenseDocument, String> {

    List<ExpenseDocument> findByTripIdOrderByDateAscCreatedAtAsc(String tripId);

    Optional<ExpenseDocument> findByTripIdAndIdempotencyKey(String tripId, String idempotencyKey);
}
