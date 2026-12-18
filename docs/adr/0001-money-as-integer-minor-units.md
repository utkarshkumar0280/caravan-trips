# ADR-0001: Money as whole minor units, exact FX rates

- Status: Proposed, built (accepted with changes in review, Dec 16 2026)
- Code: `backend/src/caravan/domain/money.py`, `frontend/apps/web/src/lib/fx.ts`

## Context
Floating point cannot hold 0.1 exactly, so `0.1 + 0.2` is `0.30000000000000004`.
A trip app that adds hundreds of expenses in floats will be a paisa out
sooner or later, and then the group's balances do not add up to zero.

## Decision
- Store every amount as a whole number of the currency's minor unit (paise,
  cents) in a signed 64-bit integer, with its ISO 4217 code. The number of decimals comes from
  the currency (INR 2, JPY 0, BHD 3).
- On the wire, money is `{"amountMinor": 3340000, "currency": "INR"}`. JavaScript
  reads integers exactly up to 2^53, far beyond any trip.
- A foreign expense keeps its original amount and the rate used. The rate is
  a decimal string such as `"2.4512"`, never a float (review change).
- Convert once, round once, with round-half-even (banker's rounding).

## Consequences
- Python uses `int` with an explicit 64-bit range check (Python ints never
  overflow by themselves), and `Decimal` with 100 digits of precision only for
  the rate. TypeScript uses `number` for amounts and `BigInt` for the
  conversion. (Until Dec 18 the backend was Java: `long` with
  `Math.addExact`, and `BigDecimal`. See ADR-0018.)
- Shared golden vectors in `test-vectors/fx-conversion.json` keep both sides equal.

## What would change it
Amounts beyond 2^53 minor units, or a currency whose decimals change.
