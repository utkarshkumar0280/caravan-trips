# ADR-0022: Sign in with a single-use emailed link, no passwords

- Status: Proposed on Dec 21 2026. It writes down what Utkarsh built on his
  own laptop between Dec 18 and 21. It becomes Accepted when he merges the PR
  that adds it.
- Built: in the web app on Utkarsh's laptop, with fake sending. **That code is
  not in this repository yet**, because his working copy is not under git.
  Nothing is built in the backend.
- Code (on his laptop, paths inside `frontend/apps/web/src`): `lib/auth.ts`
  (the rules), `store/useAuthStore.ts` (the session), the pages `/signup`,
  `/signin`, `/signin/check-email` and `/auth/callback`, which share one
  `AuthCard` layout. Tests: `lib/auth.test.ts`, `test/auth.test.tsx`.
- Builds on: the "magic link" line in `docs/PYTHON_BACKEND_ROADMAP.md`
  phase 3, and the decisions of Dec 18 that a real solo trip needs an account
  and the demos need none (DESIGN.md 6.2).

## Context
Real trips need real people: roles (ADR-0020) need to know who is asking, and
check-in alerts go only to registered emails (DESIGN.md 6.6). We have zero
budget and do not want to store passwords, because a leaked password table is
the worst thing a small project can lose.

## Decision
Simply put: **you type your email, we send you a link, the link signs you in.**
No password ever exists.

1. **Same flow for new and returning people.** `/signup` asks for your name
   and email, `/signin` for your email only. Both end on "Check your email".
2. **A link works once, for 15 minutes.** After that it shows "This link has
   expired" with a way to get a new one.
3. **"Send it again" waits 30 seconds** between sends, with a countdown.
4. **The same message whether or not the email has an account.** Nobody can
   find out who uses Caravan by typing addresses in.
5. **The email is shown masked** on "Check your email" (`n•••@gmail.com`).
6. **The account session is kept apart from the demo.** The demo trip's
   pretend sign-in (`currentUserId`) and the real account never know about
   each other, because the demos need no account.
7. **The rules are plain functions with no React** (`lib/auth.ts`), written
   the same way as `lib/roles.ts`, so the backend can copy them and both sides
   agree. The same idea as ADR-0020's `roles.ts`.
8. **What the link carries:** the kind of trip you asked for (solo or group)
   rides inside the pending link, so the link itself decides where you land
   next. ADR-0023 says where.

In the UI phase nothing is emailed. The "Check your email" screen shows the
link so the whole flow can be clicked through with no server, and the session
lives in `sessionStorage`. When the backend arrives, only `requestLink` in the
store changes.

## Why
- No passwords to store, reset or leak.
- It proves the email address works, which the check-in alerts depend on.
- It costs nothing beyond sending an email.

## What we gave up
- You need access to your email to sign in. If your email is slow, sign-in is
  slow.
- Someone who can read your email can sign in as you. That is true of every
  "forgot password" flow too, so it is not a new risk.

## For the backend later (Proposed, not decided)
These are suggestions for when phase 3 starts, so the server matches the rules
above:
- Store only a hash of each link's secret, with its expiry, the email and the
  trip kind. Mark it used in the same database write that signs the person in,
  so the same link cannot work twice even if clicked twice at once.
- Keep the session in an HTTP-only cookie (roadmap phase 3), not in
  JavaScript-readable storage.
- Limit how many links one email and one address can ask for, on the server,
  not only with the 30-second button.
- Copy `lib/auth.ts` into `caravan.domain.auth` with the same tests.

## Not decided yet
- Which free email sender sends the links (and, later, the check-in alerts).
  Its own small ADR, after the UI phase.
- "Continue with Google" as a second button. Suggestion so far: later, if at
  all.
- How long a signed-in session lasts on the real server.
