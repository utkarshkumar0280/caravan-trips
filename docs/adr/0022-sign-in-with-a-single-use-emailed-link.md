# ADR-0022: Sign in with a single-use emailed link, no passwords

- Status: Accepted by Utkarsh on Dec 23 2026 (merged in PR 17). It writes
  down what Utkarsh built on his own laptop between Dec 18 and 21.
- Built: the web app's screens and the backend, connected since Dec 23.
- Code (paths inside `frontend/apps/web/src`): `lib/auth.ts`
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

With no server, nothing is emailed. The "Check your email" screen shows the
link so the whole flow can be clicked through with no server, and the session
lives in `sessionStorage`. That is still how the app works when
`VITE_API_BASE_URL` is not set.

## Why
- No passwords to store, reset or leak.
- It proves the email address works, which the check-in alerts depend on.
- It costs nothing beyond sending an email.

## What we gave up
- You need access to your email to sign in. If your email is slow, sign-in is
  slow.
- Someone who can read your email can sign in as you. That is true of every
  "forgot password" flow too, so it is not a new risk.

## The web app with a real server (built on Dec 23 2026, step 5 of the build plan)
Code: `src/sync/signInServer.ts`, `src/store/useAuthStore.ts`,
`src/lib/afterSignIn.ts`. Tests: `src/test/serverSignIn.test.tsx`.

- **The link opens in a new tab**, which knows nothing about the old one. So the
  page you were heading for is noted on the device, for 15 minutes.
- **No signal is not the same as signed out.** The app remembers who was here
  last, so your trips still open in the mountains. The server checks the cookie
  every time it can be reached.
- **Signing out with no signal** works at once on the device. The server is told
  first thing when the signal is back.
- **An expense typed offline waits** if your session ran out meanwhile, and goes
  out after you sign in again. Before, it would have been thrown away.

## The backend (built on Dec 23 2026, step 3 of the build plan)
Code: `caravan/domain/auth.py` (the rules), `caravan/persistence/accounts.py`,
`caravan/services/accounts.py`, `caravan/services/mail.py`,
`caravan/api/auth.py`. Tests: `tests/domain/test_auth.py`,
`tests/api/test_auth_api.py`.

| Address | What it does |
| --- | --- |
| `POST /api/auth/links` | Takes an email (name and trip kind optional), emails a link. Always the same answer |
| `POST /api/auth/session` | Swaps the link's token for a session cookie. Works once |
| `GET /api/auth/me` | Who am I? 401 if nobody |
| `DELETE /api/auth/session` | Sign out |

How one sign-in goes:

```mermaid
sequenceDiagram
  participant You
  participant API
  participant DB as MongoDB
  You->>API: my email is u@...
  API->>DB: save the link's fingerprint, good for 15 minutes
  API->>You: email with the link
  You->>API: here is the token from the link
  API->>DB: mark it used, only if it is unused and in time
  API->>DB: find or make the account, save the session's fingerprint
  API->>You: a cookie that scripts cannot read
```

- **The database never holds a working link or session**, only a SHA-256
  fingerprint. Someone who steals a copy cannot sign in with it.
- **Two clicks at the same instant sign in once.** "Is it unused?" and "mark it
  used" are one database write.
- **The email has no name in it.** The person asking typed that name, so it
  could be used to send a stranger any words in our name.
- **Signing in with an email we have never seen makes the account**, as in
  Utkarsh's screens. That is also why nobody can tell from the answer who has
  one.
- **Emails go through any normal mail server** (SMTP). In Docker Compose that
  is Mailpit, a pretend server with an inbox at http://localhost:8025. With no
  mail server, a laptop prints the email in the API's log. An https site with
  no mail server refuses to sign anyone in rather than log working links.

### Numbers for Utkarsh's OK
| Rule | Number |
| --- | --- |
| Stay signed in | 30 days after your last visit |
| Links to one email | 5 an hour |
| Links asked for from one internet address | 20 an hour |

## Not decided yet
- Which free email sender sends the links (and, later, the check-in alerts).
  Its own small ADR, after the UI phase.
- "Continue with Google" as a second button. Suggestion so far: later, if at
  all.
