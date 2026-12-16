package com.caravantrips.domain.money;

import com.caravantrips.domain.DomainException;

/** Thrown when code tries to add rupees to baht without converting first. */
public final class CurrencyMismatchException extends DomainException {

    private static final long serialVersionUID = 1L;

    public CurrencyMismatchException(Money left, Money right) {
        super("Cannot combine " + left.currency() + " with " + right.currency() + " without converting first");
    }
}
