package com.caravantrips.persistence;

import com.caravantrips.persistence.expense.ExpenseDocument;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.stereotype.Component;

/**
 * Creates the indexes the app relies on. Written out by hand rather than with
 * annotations so every index is visible in one place and created on purpose.
 * Creating an index that already exists is a no-op, so this is safe on every start.
 */
@Component
public class MongoIndexes {

    private final MongoTemplate mongo;

    public MongoIndexes(MongoTemplate mongo) {
        this.mongo = mongo;
    }

    public void ensure() {
        var expenses = mongo.indexOps(ExpenseDocument.class);
        // The guard against duplicates: one idempotency key, one expense, per trip.
        expenses.createIndex(new Index()
                .on("tripId", Sort.Direction.ASC)
                .on("idempotencyKey", Sort.Direction.ASC)
                .unique()
                .named("trip_idempotency_key_unique"));
        // Listing a trip's expenses in date order. Every trip index starts with tripId.
        expenses.createIndex(new Index()
                .on("tripId", Sort.Direction.ASC)
                .on("date", Sort.Direction.ASC)
                .on("createdAt", Sort.Direction.ASC)
                .named("trip_date"));
    }
}
