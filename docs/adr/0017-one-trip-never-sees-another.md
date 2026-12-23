# ADR-0017: One trip can never see another

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Code: `caravan/services/access.py` (the door), `caravan/api/access.py`,
  `TripCollection` in `caravan/persistence/mongo.py`
- Tests: `tests/api/test_trip_permissions.py`

## Context
Every trip lives in the same database. One forgotten check, on one address,
and a stranger reads who owes whom. Remembering to check every time is not a
plan.

## Decision
Think of a hotel. Reception looks at who you are and gives you a key card. No
room opens without a card, and only reception makes them.

1. **`TripDoor.open` is reception.** It is the only thing that makes a
   `TripAccess`, the key card.
2. **Every service asks for the card, not for a trip's id.** Code that forgets
   the check has no card to hand over, so the type checker stops it.
3. **`TripCollection` adds the trip to every question** asked about expenses.
   Whatever the caller typed, the answer comes from that one trip.
4. **A stranger hears "no such trip"**, word for word the same as for a trip
   that does not exist. "You may not see it" would tell them it is real.

| Who is asking | A real trip | The demo trip |
| --- | --- | --- |
| Not signed in | 401, please sign in | May look, and add expenses |
| Signed in, not in the trip | 404, no such trip | May look, and add expenses |
| Crew | Everything except changing the crew | |
| Admin | Everything | |
| Removed | 404, from the very next click | |

**The test finds every trip address by itself** and tries each one as a
stranger. A new address added next month is tested without anyone remembering.

The AI tools (step 12) and live updates (step 9) will need the same card.

## What we gave up
One extra read of the trip on every request. The trip is small and found by
its id, so this is cheap. We measure before we add a cache (ADR-0012).

## For Utkarsh's OK
Visitors can add expenses to the demo trip, as they can today. Before the demo
goes online for everyone (step 11), that needs a limit or a nightly reset.
