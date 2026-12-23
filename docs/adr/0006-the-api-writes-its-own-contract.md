# ADR-0006: The API writes its own contract

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Code: `backend/src/caravan/api/contract.py`, `api-spec/openapi.json`,
  `frontend/tools/api-types`, `frontend/apps/web/src/api/`

## Context
The backend speaks Python and the web app speaks TypeScript. If someone renames
`homeCurrency` on one side only, nothing breaks until a real person opens the
page.

The founding plan was to write the contract by hand first and generate Java
from it. Python already has the exact shapes, as Pydantic types. Writing them a
second time by hand would be one more thing to get wrong.

## Decision
Think of a menu in a restaurant. The kitchen prints it, and the waiter reads
from that same menu. Nobody writes a second one from memory.

1. **The kitchen prints the menu.** FastAPI writes the contract from the Python
   types. We save it as `api-spec/openapi.json`, so a change shows up in the PR.
2. **The waiter reads that menu.** `openapi-typescript` turns it into
   TypeScript types, `src/api/schema.d.ts`. Nobody edits that file by hand.
3. **CI checks both.** A backend test fails if the saved contract is old. The
   frontend job fails if the types are old. Then the compiler points at every
   screen that used the old name.
4. **Every error has one shape**, called `Problem` (RFC 9457): a stable `title`
   for the code and a `detail` for people.

After changing the API:

```bash
cd backend && uv run python -m caravan.api.contract
pnpm -C ../frontend generate:api
```

## What we gave up
- The contract follows the code, so design talks happen in the PR, not in a
  separate file first.
- The generator needs TypeScript 5 and the web app uses 7, so it lives in a
  small package of its own.

## What would change it
Someone outside the team building against our API. Then the contract is a
promise, and it should come first.
