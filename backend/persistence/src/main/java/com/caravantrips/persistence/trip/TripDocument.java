package com.caravantrips.persistence.trip;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * A trip and its members. Kept deliberately small for now: step 2 (the domain
 * and data model) decides what else is embedded here.
 */
@Document("trips")
public record TripDocument(
        @Id String id,
        String name,
        String homeCurrency,
        LocalDate startDate,
        LocalDate endDate,
        List<MemberDocument> members,
        int schemaVersion) {

    public static final int SCHEMA_VERSION = 1;

    public boolean hasMember(String memberId) {
        return members.stream().anyMatch(member -> member.id().equals(memberId));
    }
}
