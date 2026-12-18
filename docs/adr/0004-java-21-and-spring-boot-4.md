# ADR-0004: Java 21 and Spring Boot 4, a modular monolith

- Status: Superseded by [ADR-0018](0018-python-3-13-and-fastapi.md) on Dec 18
  2026, when Utkarsh moved the backend to Python. Before that it was accepted
  on Dec 14 2026 (Java 21, Spring Boot), with Spring Boot 4 from the Dec 16
  review.
- Code: none now. The Java backend is in git history, at commit `2329fc8`.

## Context
Java and Spring Boot are the skills the project should show. Open source
support for Spring Boot 3.x ended in June 2026, so a new project on 3.x would
start out of support.

## Decision
- Java 21 (LTS), Spring Boot 4.2.0, Gradle with the Kotlin DSL.
- Virtual threads on, so blocking MongoDB calls do not tie up a thread each.
- One deployable app split into Gradle modules with one-way dependencies:
  `domain` (pure Java, no Spring) <- `persistence` (MongoDB) <- `api` (web).
  A `worker` module comes later.

## Consequences
- Spring Boot 4 brings Jackson 3 (`tools.jackson` packages) and
  `spring.mongodb.uri` in place of `spring.data.mongodb.uri`.
- Tests use Testcontainers, so Docker must be running for `./gradlew test`.
- Mongock with Boot 4 is not confirmed yet; indexes are created in code.

## What would change it
A part of the system that must scale or deploy on its own, which would become
its own service.
