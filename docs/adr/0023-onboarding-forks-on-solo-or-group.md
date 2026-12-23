# ADR-0023: Onboarding forks on solo or group, and the money agreement is part of creating a group trip

- Status: Accepted by Utkarsh on Dec 23 2026 (merged in PR 17). It writes
  down what Utkarsh built on his own laptop between Dec 18 and 21.
- Built: in the web app, and in the backend since Dec 23 (step 6 of the build
  plan). With no server the web app still runs on this device only.
- Code (paths inside `frontend/apps/web/src`): the `/start`,
  `/start/solo` and `/start/group` pages, `/solo/setup`, `/solo` with
  `SoloLayout`, `lib/checkIns.ts`, `/trips/new`, `/trips`, and the shared
  `StepForm`, `StepBar` and `ChoiceGroup`. Test: `test/tripFlows.test.tsx`.
- Related: ADR-0020 (roles), ADR-0021 (solo and group share one trip model), ADR-0022 (sign-in by emailed link).

## Context
On Dec 18 Utkarsh decided that the app opens signed out, that Get started asks
"solo or group?", that a real trip needs an account, and that for groups the
money agreement comes before anything else about money. He then built the
screens. This ADR writes down the choices those screens make, so the backend
and the next screens follow them.

## Decision
Simply put: **the first question picks your path, and each path ends with a
trip that is ready to use.**

1. **`/start` asks "Are you planning a solo trip or a group trip?"** The old
   start page moved, unchanged, to `/start/group`. `/start/solo` is new. Both
   offer the same two doors: create an account, or try the demo with no
   account.
2. **The answer travels inside the sign-in link** (ADR-0022), not as a URL
   parameter, so nobody can flip it to land someone in the wrong onboarding.
   After the link is opened:
   - a new **solo** account goes to `/solo/setup`;
   - a new **group** account goes to `/trips/new`;
   - someone who is only **signing in** goes to `/trips` (My trips).
3. **Solo setup is four steps** (DESIGN.md 6.4): where and when, your style,
   who should know you are safe, check and finish. The third step can be
   skipped. It ends on `/solo`, the solo trip home.
4. **The solo trip home puts the check-in first**, because it is the only
   thing with a deadline, then today's plan, today's spend against the daily
   budget, and a violet "AI draft" suggestion that saves nothing until Confirm
   (ADR-0019).
5. **Check-ins follow the 15-minute rule** decided on Dec 18: two reminders to
   **you**, at 0 and 5 minutes, then an email to **your people** at 15. Never
   sooner, never by SMS. "If you go quiet" shows that timeline so the email is
   never a surprise.
6. **Creating a group trip is three steps: basics, add your crew, money
   agreement.** The money agreement sits **inside** creation, not after it,
   because its whole point is to be settled before anyone books. Steps 2 and 3
   can be skipped; a skipped agreement shows "No money agreement yet" on the
   trip's card.
7. **Whoever writes the money agreement has agreed to it.** Everyone else
   still ticks "I agree".
8. **Everyone invited joins as crew.** Only an admin adds people or makes
   admins (ADR-0020, unchanged).
9. **My trips (`/trips`) lists solo and group trips together.** Each card
   shows the one thing it wants from you, for example "Nobody knows your plan
   yet", "2 still to agree on money" or "All set". Empty, it offers both ways
   to start.

## Why
- One question at the start decides everything after it, so it is asked
  once, first.
- Putting the money agreement inside creation makes the most important group
  rule the default path instead of a page people forget.
- Skippable steps keep a first trip fast; the card reminds you what is left.

## What we gave up
- A created trip opens its own page at `/trips/:tripId`, but that page has no days,
  bookings or expenses yet. They come with step 7 of the build plan.

## The money agreement on the server (added Dec 23, for Utkarsh's OK)
- **A tick is for one version.** Think of signing a paper: if someone changes the
  paper, your signature does not move to the new one. Every change makes the next
  version, clears the ticks, and counts the admin who changed it as agreed. If
  you press "I agree" on an old version still on your screen, the server says no
  and shows you the new one.
- **Two admins cannot overwrite each other.** A change says which version it
  started from. The second one is refused and reads the first one's words.
- **Only admins write it. Everyone ticks for themselves only.**
- Someone who joins later has not agreed until they tick.
- A person can still join without agreeing. The trip card keeps asking.

## Answered on Dec 23 2026
- A solo trip is stored as a group of one (ADR-0021).
- A safety contact needs a Caravan account to get alerts.
- Friends join with a link (ADR-0024).

## Not decided yet (do not decide these in code)
- Which free email sender sends links and alerts (after the UI phase).
