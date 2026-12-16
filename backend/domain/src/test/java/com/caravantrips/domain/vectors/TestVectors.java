package com.caravantrips.domain.vectors;

import java.nio.file.Path;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Reads the shared golden vectors from {@code test-vectors/} at the repo root. */
public final class TestVectors {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private TestVectors() {
    }

    public static JsonNode cases(String fileName) {
        String dir = System.getProperty("testVectorsDir");
        if (dir == null) {
            throw new IllegalStateException("Run tests through Gradle so testVectorsDir is set");
        }
        return MAPPER.readTree(Path.of(dir, fileName).toFile()).get("cases");
    }
}
