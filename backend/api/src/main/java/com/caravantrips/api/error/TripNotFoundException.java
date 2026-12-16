package com.caravantrips.api.error;

/** No trip with this id. Answered with 404. */
public final class TripNotFoundException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public TripNotFoundException(String tripId) {
        super("There is no trip with id " + tripId);
    }
}
