package com.caravantrips.api.error;

/** The same Idempotency-Key came back with a different request body. Answered with 422. */
public final class IdempotencyKeyReusedException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public IdempotencyKeyReusedException() {
        super("This Idempotency-Key was already used for a different request. Send a new key for a new expense.");
    }
}
