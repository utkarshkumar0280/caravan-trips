# ADR-0021: Solo and group trips share one trip model

- Status: Accepted by Utkarsh on Dec 23 2026 ("a solo trip is stored as a
  group of one"). Built in the backend and the web app the same day.
- Code: `backend/src/caravan/domain/trips.py` (`TripKind`),
  `backend/src/caravan/persistence/documents.py` (`TripDocument.kind`,
  `PersonalDocument`), `frontend/apps/web/src/store/useTripsStore.ts`,
  `frontend/apps/web/src/pages/solo/`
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

1. A trip's `kind` is `'solo' | 'group'`. Trips saved before this were all group
   trips, and a migration (`m0002_trip_kind`) writes that down.
2. The solo traveller is the trip's admin (ADR-0020), like any trip creator.
3. **A friend joining turns a solo trip into a group trip.** Only `kind`
   changes. (The first draft said "inviting". But a link nobody opens should not
   change your trip.) The plan, spends and check-ins stay where they are, and the person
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

## How it is stored (added Dec 23, for Utkarsh's OK)
Your style, daily budget, check-in time and safety contacts sit inside **your own
entry** in the trip's list of members. Three reasons:

- They are saved in the same write as the trip, so a crash can never leave a trip
  without its safety contacts.
- They belong to a person, not to the trip. In a group, everyone can have their own.
- They are **private**. The API sends them only to the person they belong to. When
  a friend joins your solo trip, they never see your budget or your mother's email.
  If someone is removed from a trip, theirs are deleted.

Check-ins themselves, which are added every day, will get their own collection
(step 8 of the build plan).

A **safety contact needs a Caravan account** to get alerts (Utkarsh, Dec 23).
Contacts are saved now; the emails, and asking a contact to make an account, come
with the alerts in step 8. Until then the app says plainly that nobody is emailed.

## Prototype choices (from Dec 18)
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
- Check-ins, travel legs and spends get their own collections, keyed by trip id
  (steps 7 and 8 of the build plan).
- Sending check-in alerts needs an email service (decided Dec 18: email only,
  no SMS or WhatsApp). Picking a free email sender is its own small ADR.
