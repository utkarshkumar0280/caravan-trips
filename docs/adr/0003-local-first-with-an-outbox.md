# ADR-0003: Local-first web app with an outbox and idempotency keys

- Status: Accepted by Utkarsh on Dec 18 2026 (merged in PR 1), built
- Changes and deletes: [ADR-0025](0025-changes-never-overwrite-each-other.md)
- Code: `frontend/apps/web/src/store/storage.ts`, `store/useTripData.ts`,
  `lib/pendingChanges.ts`, `backend/src/caravan/api/expenses.py`

## Context
Half the trip is in the mountains with no signal. Adding an expense must work
offline and reach the server later, exactly once.

## Decision
- The app saves to IndexedDB on the device first. Anything the old prototype
  saved in localStorage is moved across on first load.
- Each change is put in an outbox with a random idempotency key, and sent in
  order. A send that fails for lack of signal is tried again with the same key.
- The server stores the key with a unique index per trip. The same key with
  the same body returns the first answer with `Idempotent-Replayed: true`; the
  same key with a different body is refused with 422.
- Replays run on app start and on the browser's `online` event, not only
  Background Sync, which Safari lacks (review change).
- At first only expenses, comments and checklist ticks are queued offline;
  the itinerary stays online-only until step 5 (review change). Today expenses
  and payments are queued, on your own trips. The demo trip never leaves the device.

## Consequences
- Sync is off unless `VITE_API_BASE_URL` is set, so the app still works with
  no server.
- Edits and deletes needed a conflict rule first. That is ADR-0025.

## What would change it
Real-time collaboration on the same item, which would need a CRDT or a lock.
