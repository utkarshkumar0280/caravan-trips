# ADR-0026: Plans, bookings, checklists and comments each get their own collection

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Builds on: [ADR-0007](0007-mongodb-for-a-money-app.md) (MongoDB),
  [ADR-0025](0025-changes-never-overwrite-each-other.md) (nothing is overwritten
  in silence)
- Code: `backend/src/caravan/persistence/plan_documents.py`,
  `services/planning.py`, `api/planning.py`, and in the web app `types/plan.ts`,
  `pages/trip/TripPlan.tsx`, `TripBookings.tsx`, `TripChecklists.tsx`,
  `components/CommentBook.tsx`

## Context
A trip needs more than money: what you do each day, what is booked, what to pack,
and a place to talk. In MongoDB there are two ways to keep these. **Embed** them
inside the trip's own document, or give each kind its own **collection**.

## Decision

### Like you are ten
You can keep everything about the trip on one big sheet of paper, or give every
thing its own card in a box. With one sheet, only one person can write at a time.
With cards, you can change the dinner while Ankit packs the boots.

### The rules
1. **One card per thing.** Each plan, booking, checklist line and comment is one
   document, with its own version. Two people only clash when they change the same
   one.
2. **There is no "day" document.** A day is every plan with that date. The days come
   from the trip's first and last date. So moving a plan is changing one date, and
   changing the trip's dates breaks nothing.
3. **They share one engine.** Retries, versions, deleting and the offline pile are the
   same code as for expenses. A new kind says only what is special about it.
4. **A tick or a reaction needs no version.** "I have my boots" can't clash with "I
   have mine". The order doesn't matter, and doing it twice changes nothing. So it is
   sent as a small letter of its own, and never asks "keep mine or theirs?"
5. **The cost of a booking is not in the booking.** It goes in Expenses. A number
   written in two places is soon two different numbers.
6. **Times are the time where you are.** A bus at 07:05 is stored as "07:05", with no
   time zone. Nobody in Kaza wants to see it in London time.

### Who may do what
- Anyone in the trip can add, change and delete plans, bookings and checklist
  lines (ADR-0020). Each one keeps who added it and who changed it last.
- Packing and documents: everyone ticks their own. Nobody can tick for you. A
  shared job has one tick, and anyone can take it off again.
- Only you can edit your comment. You or an admin can delete it, like in WhatsApp.
- A comment on a private expense is private too.
- On a trip on your own there are no comments, because there is nobody to talk to.
- **A friend who joins your solo trip later sees its plans, bookings and
  checklists.** They need them to join in. They still never see your spends.

## Why not
- **All of it inside the trip.** One read gets everything, which is nice. But every tick
  rewrites the whole trip, everyone clashes with everyone, and a document has a limit
  of 16 MB, which a chatty group would one day reach.
- **Embed the comments in what they are about.** Then a comment changes the
  expense's version, and "someone changed this" appears because somebody said "yum".
- **One collection for everything, with a "kind" field.** Then the database can't check
  the shape of each kind.

## What we gave up
- Opening a trip asks for six lists instead of one. They go out together, each
  list has an index, and a trip holds hundreds of things, not millions.
- Deleting an expense leaves its comments in the database. Nobody sees them, and if
  the expense is brought back, so is the talk.

## What would change it
A trip that is slow to open. Then one request that returns all six lists is the first
thing to try, and it changes no data.
