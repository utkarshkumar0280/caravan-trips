package com.caravantrips.domain;

/** Base class for a rule in the domain being broken. The api turns these into 422 responses. */
public class DomainException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public DomainException(String message) {
        super(message);
    }
}
