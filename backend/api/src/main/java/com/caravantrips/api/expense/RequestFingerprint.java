package com.caravantrips.api.expense;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.stereotype.Component;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * A SHA-256 fingerprint of a request body. Stored with the expense so that a
 * retry with the same Idempotency-Key can be told apart from a mistake that
 * reuses the key for a different expense.
 */
@Component
class RequestFingerprint {

    // Map keys are written in sorted order, so the same request always hashes the same.
    private final JsonMapper canonical = JsonMapper.builder()
            .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
            .build();

    String of(Object request) {
        byte[] json = canonical.writeValueAsBytes(request);
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(json);
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Every Java runtime has SHA-256", e);
        }
    }
}
