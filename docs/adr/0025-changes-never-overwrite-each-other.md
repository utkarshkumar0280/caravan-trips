# ADR-0025: Changes never overwrite each other in silence

- Status: Accepted by Utkarsh on Dec 23 2026 (merged in PR 26). The rule on who
  may change an expense was tightened the same day.
- Completes: [ADR-0003](0003-local-first-with-an-outbox.md), which could only
  send a new expense, and the validators of [ADR-0007](0007-mongodb-for-a-money-app.md)
- Code: `backend/src/caravan/services/items.py`, `persistence/items.py`,
  `persistence/validators.py`, and in the web app `lib/pendingChanges.ts`,
  `store/useTripData.ts`, `components/trip/ChangesToLookAt.tsx`

## Context
You are in Tosh with no signal and change the dinner to ₹900. At the same time
Ankit, in Kasol, changes it to ₹850. An hour later both phones find a signal. What
should the dinner cost?

If the last one to arrive wins, somebody's number disappears and nobody is told.
With money, that ends in an argument.

## Decision

### Like you are ten
Every expense has a page number. When you change it you say "I am changing page
3". If the book is already on page 4, the server doesn't scribble over it. It
shows you page 4 and asks: yours, or this one?

### The rules
1. **Each item has a `version`.** A change or a delete names the version it was
   based on. If that is not the newest, the answer is 409 with the newest one in it.
2. **A person picks.** The screen shows both, side by side: "Keep mine" or "Keep
   the other one". Keeping mine sends it again, now based on the newest.
3. **The same request twice is not a clash.** Every change carries a random key. The
   server remembers the last 10 keys on each item, so a retry gets the same answer.
4. **Changes wait in a pile on the device,** oldest first. The screen shows them at
   once. The app tries again when the signal returns, when you come back to the app, and every 30
   seconds.
5. **A change that was never sent is folded into the one before it.** Once it may
   have reached the server, it never is.
6. **A delete only hides.** So "Ankit deleted it, but I changed it" can still be put
   right, and the balances of last week can be explained.
7. **A refusal is shown,** with the reason. Nothing you typed vanishes quietly.
8. **The database checks too.** MongoDB refuses an expense whose shares don't add up
   to its amount, even if a bug in our code sends one.

### Who may do what
- Anyone in the trip may add a shared expense. Only the person who added it, or an
  admin, may change or delete it (Utkarsh, Dec 23). Each one says who added it and
  who changed it last. For everyone else the buttons are not there, and the server
  answers 403 even if somebody asks it directly.
- "Mark as paid" on a planned expense is a change too, so the same people can press it.
- We check this before the version. "Keep mine or theirs?" is no question for
  someone who may do neither.
- An expense can be private. Only whoever added it can see it. It has to be paid
  by them, for them alone, and it stays out of the trip's totals.
- On a solo trip every spend is private. So a friend who joins later doesn't see
  what you spent before.
- A payment between two people is not edited. Undo it, and record it again.

## Why not
- **The last one wins.** Simple, and it loses money in silence.
- **Lock an expense while someone edits it.** The phone that holds the lock can
  be in a valley for a day.
- **CRDTs,** which merge by themselves. They are good for text. Two prices for one
  dinner can't be merged; one of them is wrong, and only people know which.

## What we gave up
- The pile lives in this browser. If someone clears the browser's data while offline, the
  waiting changes go too.
- Signing out keeps the pile for that person, so nothing is lost, but it means the
  waiting expenses stay on that device until they sign in again.

## What would change it
Two people typing in the same note at the same time. For that we would look at
CRDTs, for notes only.
