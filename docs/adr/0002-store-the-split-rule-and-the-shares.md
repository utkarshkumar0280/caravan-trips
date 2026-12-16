# ADR-0002: Store the split rule and the computed shares

- Status: Proposed, built (accepted with changes in review, Dec 16 2026)
- Code: `backend/domain/.../split`, `frontend/apps/web/src/lib/split.ts`

## Context
"Split ₹33,400 between three" leaves one paisa over. Who gets it must be a
rule, the same rule everywhere, or the phone and the server will disagree.

## Decision
- Three rules: equal, weighted, and exact amounts per person (review change:
  exact must add up to the total, or it is refused with how far it is off).
- One remainder rule, largest remainder: everyone gets the rounded-down share,
  then the leftover minor units go one each to the largest remainders. Ties go
  to the member id that sorts first in UTF-16 code-unit order (Java
  `String.compareTo`, JavaScript `<`), never a locale-aware sort.
- Store the rule and the computed shares side by side (review change), so an
  old expense still shows what people agreed even if the code changes.

## Consequences
- `test-vectors/allocation.json` and `settle-up.json` run in both the Java and
  the TypeScript test suites.
- Balances are computed from stored shares; settle-up is greedy (largest
  debtor pays largest creditor).

## What would change it
A rule that cannot be written as weights, such as "pay for what you ate".
