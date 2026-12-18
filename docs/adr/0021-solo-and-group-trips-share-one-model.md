# ADR-0021: Solo and group trips share one trip model

- Status: Proposed on Dec 18 2026, for Utkarsh's OK. A clickable prototype is
  in the web app; nothing is in the backend yet.
- Code: `frontend/apps/web/src/types/trip.ts` (`TripKind`),
  `frontend/apps/web/src/types/solo.ts` (the solo extras),
  `frontend/apps/web/src/store/useSoloStore.ts` (the demo),
  `frontend/apps/web/src/pages/solo/` (the screens)
- Research behind it: [docs/SOLO_AND_GROUP_TRAVEL.md](../SOLO_AND_GROUP_TRAVEL.md)

## Context
Until now Caravan Trips was only for groups of two or more. Utkarsh asked
(Dec 18) for solo travel too, without taking anything away from groups: after
Get started, the app asks "Are you planning a solo trip or a group trip?".

A solo traveller does every job alone: planning, paying, finding the way,
staying safe and finding company. The research says their top worries are
safety, the extra cost of being alone (the "solo tax") and loneliness.

The big design question is: is a solo trip a different thing from a group
trip, or the same thing with one person in it?

## Decision
**One trip model for both.** A solo trip is a normal trip with
`kind: 'solo'` and a crew of one. Simply put: a solo trip is a group of one.

1. `TripMeta.kind` is `'solo' | 'group'`. A trip with no `kind` is a group
   trip, so all saved data keeps working.
2. The solo traveller is the trip's admin (ADR-0020), like any trip creator.
3. **Inviting a friend turns a solo trip into a group trip.** Only `kind`
   changes. The plan, spends and check-ins stay where they are, and the person
   stays admin. Nothing is copied or moved.
4. The solo extras are **added** next to the trip, never mixed into the money
   rules: trusted contacts, check-ins, travel legs with fair-fare ranges,
   spends with an optional `soloExtra` (the solo tax), meetup ideas and an
   emergency card. Their shapes never say "solo", because groups can use them
   too (a friend who splits off for a day wants check-ins).
5. The app shows different screens by `kind`: groups see Crew and Split; solo
   sees Safety, Money for one, Getting around and Meet people.

## Why
- **It scales without a rewrite.** One collection, one API, one set of money
  rules. A second "SoloTrip" model would need its own API, its own sync and a
  migration the day a solo traveller brings a friend.
- **Real trips change shape.** People start alone and get joined, or a group
  splits for a few days. One model handles both.
- **Groups get the safety features for free** when we want them.

## What we gave up
- Some fields are empty on many trips (a group trip may have no check-ins).
  That is cheap in MongoDB.
- Screens must check `kind`. We keep that check in the layout, not in every
  component.

## Prototype choices (for Utkarsh's OK)
| Choice | What the prototype does | Why |
| --- | --- | --- |
| Where the question sits | Get started, then "solo or group?", then the start page for that kind | The question changes what we ask next, so it comes first |
| Sign-in for solo | A real solo trip needs an account (decided Dec 18); the demo needs none | People can try it first; real check-ins need a real person behind them |
| Demo data | In memory, resets on reload, sends nothing | It is a prototype; real check-ins need a sending service |
| Check-in grace | 15 minutes at most (decided Dec 18, was 30). Reminders at 0 and 5 minutes, then contacts are emailed | As close to instant as we can, without scaring people over a late lunch |
| Alert channel | Email only, to registered Caravan users on the trip (decided Dec 18) | Free to send, and only people with an account get trip details |
| Meet people | Plans run by hostels and guides only (decided Dec 18) | Traveller-to-traveller meetups need much more safety work |
| AI ideas | Shown as a draft; nothing changes until you press Confirm | Same rule as ADR-0019 |

## Later
- Backend: add `kind` to the trip document and the extras as their own
  collections keyed by trip id (check-ins and contacts change often and
  should not rewrite the whole trip).
- Sending check-in alerts needs an email service (decided Dec 18: email only,
  no SMS or WhatsApp). Picking a free email sender is its own small ADR.
