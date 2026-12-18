# ADR-0018: Python 3.13 and FastAPI, a modular monolith

- Status: Accepted by Utkarsh on Dec 18 2026 (merged in PR 2), built. Replaces
  [ADR-0004](0004-java-21-and-spring-boot-4.md), which picked Java 21 and
  Spring Boot.
- Code: `backend/`

## Context
The backend was Java 21 and Spring Boot 4. On Dec 18 Utkarsh decided to write
the whole backend in Python instead, so the API and the AI work that comes
later (itinerary drafts, reading booking PDFs, search over trip notes, a local
model through Ollama) share one language, one set of tools and one test suite.
Python is where the AI libraries live: the Ollama and MCP SDKs, embeddings,
PDF reading and evaluation tools all come first, or only, in Python.

The Java backend was small when we moved (one trip read, balances, and an
idempotent expense create), so porting it cost a day, not a month.

## Decision
- Python 3.13, FastAPI for HTTP, Pydantic 2 for request and response shapes,
  and PyMongo's async client (`AsyncMongoClient`) for MongoDB. Motor is
  deprecated, so we do not use it.
- uv for packages and a lock file (`backend/uv.lock`), ruff for lint and
  format, mypy in strict mode, pytest with Testcontainers for MongoDB.
- Still one deployable app with one-way layers, now Python packages:
  `caravan.domain` (pure Python, no web or database) <- `caravan.persistence`
  (MongoDB) <- `caravan.api` (FastAPI). A test (`tests/test_layers.py`) fails
  the build if an import goes the wrong way. `caravan.worker` and `caravan.ai`
  come later.
- The HTTP contract, the MongoDB documents and the money rules stay exactly as
  they were in Java. The shared golden vectors in `test-vectors/` prove the
  maths, and the request fingerprint was checked byte for byte against the
  Java version, so a key sent to the Java server replays on the Python one.

## What stays the same
- MongoDB (ADR-007) and the same collections and field names, so data written
  by the Java backend is still readable.
- The zero-cost local runtime (ADR-009): Docker Compose, nothing paid.
- Idempotency keys with a unique index per trip (ADR-0003).
- Money in whole minor units and exact decimal rates (ADR-0001).

## Consequences
- We lose the Java compiler's type checks. mypy strict, Pydantic strict mode
  and the tests stand in for them, and CI runs all three.
- Python has traps Java did not, and the code guards each one:
  - Python's whole numbers never overflow, so `Money` checks the 64-bit range
    itself, to stay equal with Java's `long` and with what MongoDB stores.
  - `Decimal` keeps only 28 digits by default. FX conversion runs with 100
    digits of precision, then rounds half to even once.
  - Python sorts strings by code point, Java and JavaScript by UTF-16 code
    unit. Ties are broken with a UTF-16 sort key (`caravan.domain.ordering`).
  - `//` and `%` round towards minus infinity, so negative weights and totals
    are refused before any division.
- The health check moves from Spring's `/actuator/health` to `/health`.
- Requests are stricter: a number sent as a string (`"amountMinor": "100"`)
  is refused with 400, where Spring would have converted it. 400 answers also
  list each bad field in an `errors` array.
- Mongock is no longer an option. When the data model changes (step 2), a
  small migration runner in Python will apply numbered, idempotent changes on
  start-up.
- Utkarsh's day job is Java, so this project now shows a second backend
  language. The ADRs still explain the Java choices for anyone who reads the
  history.

## What would change it
A part of the system that needs a lot of CPU per request (heavy model
inference inside the API, say) would move to its own worker or service. It
would not move the API back to Java.
