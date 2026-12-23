# ADR-0007: MongoDB for an app that handles money

- Status: Accepted by Utkarsh. MongoDB itself on Dec 14 2026, and the
  protections below on Dec 23 2026 (merged in PR 18). The validators
  came with ADR-0025.
- Code: `backend/src/caravan/persistence/`

## Context
MongoDB is quick to build with, but it does not protect you the way
PostgreSQL does. We have to add those protections ourselves.

## Decision
| What PostgreSQL gives | What we do | Built |
| --- | --- | --- |
| Unique rules | Unique indexes, such as one expense per idempotency key | Yes |
| "Only change it if nobody else did" | A `version` number on the trip and on each thing in it. A save names the version it read ([ADR-0025](0025-changes-never-overwrite-each-other.md)) | Yes |
| Row-level security | One door to each trip, [ADR-0017](0017-one-trip-never-sees-another.md) | Yes |
| Schema changes | A small migration runner, below | Yes |
| Column types | Checks inside the database for each collection, even that shares add up (`validators.py`) | Yes |

### Migrations, like you are ten
You have a box of old photo cards, and today you decide every card needs a
date. New cards will have one. Someone has to go through the old cards once
and write it on. That is a migration.

- Each one is a numbered file in `persistence/migrations/`.
- The API runs the new ones when it starts, and notes each one down.
- **Each must be safe to run twice**, because two copies of the API can start
  together, or one can stop halfway. So it only touches cards with no date yet.
- Never edit one that is merged. Write the next number instead.

Migration 1 gives old trips a creator and roles. It also repairs trips saved by
the old Java backend, the ones behind `KeyError: 'id'`. No more dropping the
database by hand.

## Why not a library
Mongock, from the founding plan, is Java only. Ours is about 30 lines, and you
can explain every one of them in an interview.

## What would change it
Reports that need many collections joined together.
