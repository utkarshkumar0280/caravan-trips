package com.caravantrips.domain.split;

import com.caravantrips.domain.DomainException;

/** The split rule cannot be applied to this amount, for example exact parts that miss the total. */
public final class InvalidSplitException extends DomainException {

    private static final long serialVersionUID = 1L;

    public InvalidSplitException(String message) {
        super(message);
    }
}
