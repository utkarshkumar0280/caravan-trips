package com.caravantrips.persistence.trip;

/** A traveller on a trip, embedded in the trip because the list is small and edited with it. */
public record MemberDocument(String id, String name) {
}
