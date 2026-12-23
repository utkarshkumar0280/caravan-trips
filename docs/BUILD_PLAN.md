# Caravan Trips: the build plan for the remaining ADRs

- Written: 23 Dec 2026, after Utkarsh asked for every remaining ADR to be
  built step by step: sign-in, permissions, the rest, then AI.
- How to use it: one step is one pull request (the AI step is several). Merge
  them in order. Each ends with something that runs and is tested.
- "Waits on" is the honest part. If a step needs a decision from you, it says
  so, and nothing is decided in code before you answer.

## Explained like you are ten

We are building a house, and the ADRs are the drawings.

1. First we **tidy the building site** (folders).
2. Then we put in a **front door with a lock** (sign-in: who are you?).
3. Then **keys for each room** (permissions: which trips are yours, and what
   may you do there?).
4. Then the **furniture** (days, bookings, checklists, comments).
5. Then **wiring** (background jobs, live updates, monitoring).
6. Last, the **clever helper moves in** (AI). It comes last because it must use
   the same door and the same keys as everyone else.

If the helper moved in before the locks were fitted, anyone could ask it about
anyone's money.

## Every ADR, and where it stands

| ADR | What it decides | State on 23 Dec | Built in step |
| --- | --- | --- | --- |
| 0001, 0002 | Exact money, stored splits | Built | - |
| 0003 | Offline outbox with idempotency keys | Built for "add expense" | 5 and 7 finish it |
| 0004 | Java and Spring Boot | Replaced by 0018 | - |
| 0005 | React web app | Built | - |
| 0006 | API contract | Not built | 5 |
| 0007 | MongoDB rules: migrations, validators | Repositories built; migrations and validators not | 4 and 7 |
| 0008 | Identity and sign-in | Not built. Its Keycloak idea is replaced by your emailed links (0022) | 3 |
| 0009 | Free runtime | Local part built; hosting not | 11 |
| 0010 | Background jobs | Not built | 8 |
| 0011 | Live updates | Not built | 9 |
| 0012 | No cache until we measure a need | Nothing to build | - |
| 0013 | AI layer | Replaced by 0019 | 12 |
| 0014 | MCP server | Not built | 13 |
| 0015 | Monitoring | Not built | 10 |
| 0016 | Same split engine in two languages | Already built, with shared test cases | - |
| 0017 | One trip can never see another | Partly: queries name the trip, nothing checks who asks | 4 |
| 0018 | Python and FastAPI | Built | - |
| 0019 | AI | Not built | 12 |
| 0020 | Admin and crew | Web app only | 4 |
| 0021 | Solo and group share one model | Open, in PR 8 | 6 |
| 0022 | Sign in with an emailed link | Your screens, fake sending | 3 and 5 |
| 0023 | Solo or group fork, money agreement | Your screens, fake stores | 6 |

### What changed from the founding document

ADRs 0006 to 0017 were written for Java, pretend cloud services on a laptop
and a separate login server. You have since moved to Python (0018), emailed links
(0022) and free hosting. So each one keeps its **goal** and changes its
**tool**. The change becomes an ADR file in the step that builds it, for your
OK in that PR.

| ADR | Founding idea | What we build instead | Why |
| --- | --- | --- | --- |
| 0006 | Write the API contract by hand, generate Java | FastAPI writes the contract, we generate TypeScript types from it, and CI fails if they drift | Python already has the types; writing them twice invites mistakes |
| 0007 | Mongock | A small migration runner of our own | Mongock is Java only |
| 0008 | Keycloak login server | Our own emailed links and session cookies | A login server needs more memory than the free host gives the whole app, and you already chose links |
| 0010 | Queue on LocalStack | Jobs in a MongoDB collection | Nothing extra to run, and LocalStack now needs an account |
| 0011 | One stream per browser | One MongoDB stream per server, shared out to browsers | Free Atlas allows few connections |
| 0013 | Hand-written AI client | Pydantic AI | Already decided in 0019 |
| 0015 | Five monitoring containers | One container that holds all five | Same learning, one thing to start |

## The steps

### Step 1. Tidy the folders, and this plan
- **Builds:** your upload moved into `frontend/apps/web`, duplicates and
  `__pycache__` removed, this file.
- **Tests:** type check, web tests and build all pass.
- **Waits on:** nothing.

### Step 2. The rest of your web screens
- **Builds:** your sign-in, solo, create trip and My trips screens.
- **Tests:** your own 163.
- **Waits on:** the files that did not reach GitHub (list below).

### Step 3. Sign-in in the backend (ADR-0022, replaces 0008)
- **Builds:** ask for a link, use it once, stay signed in with a cookie the
  page's own scripts cannot read, sign out. Limits on how many links anyone
  can ask for. Email goes through any normal mail server; on a laptop it lands
  in a local test inbox, so no account is needed.
- **Tests:** expired link, used link, two clicks at the same instant, too many
  requests, a request from another website.
- **Waits on:** nothing. Choosing the real mail provider can come later.

### Step 4. Permissions (ADR-0020, 0017, and 0007's migrations)
- **Builds:** real trips with an admin and crew; every trip address checks
  "are you in this trip, and may you do this?" in one place; add, remove,
  promote and step down; the last admin can never vanish, even when two admins
  press at once.
- **Tests:** a stranger is tried against **every** trip address automatically,
  so a new one cannot be forgotten. The role rules run from one shared file of
  examples in both Python and TypeScript.
- **Waits on:** step 3.

### Step 5. Connect the web app to the real sign-in (ADR-0006, 0022, 0003)
- **Builds:** your sign-in screens call the real API; TypeScript types
  generated from it; an expense queued offline waits politely if your session
  ran out, then sends after you sign in.
- **Tests:** your screen tests against a pretend server; CI fails on drift.
- **Waits on:** steps 2, 3 and 4.

### Step 6. Creating and joining trips (ADR-0021, 0023)
- **Builds:** group trips with the money agreement saved on the server, solo
  trips, joining a trip, and each trip opening its own pages.
- **Waits on:** step 5, and your answers to questions 1, 2 and 3 below.

### Step 7. The rest of a trip's data (ADR-0007, 0003)
- **Builds:** days, bookings, checklists, comments and settlements on the
  server; edit and delete; "someone else changed this, keep mine or theirs?";
  database-level checks on each collection.
- **Tests:** two phones edit the same expense offline and nothing is lost.
- **Waits on:** step 6.

### Step 8. Background jobs and check-in alerts (ADR-0010)
- **Builds:** a jobs collection with retries, the 0, 5 and 15 minute check-in
  reminders, and the email to your people.
- **Tests:** a crash halfway never sends an alert twice, and never loses one.
- **Waits on:** step 7, question 4, and a real mail provider (your account).
- **A risk to know now:** the free Render plan falls asleep after 15 quiet
  minutes. A sleeping server cannot notice a missed check-in, so the 15 minute
  promise cannot be kept there without something that keeps it awake. This
  step has to solve that before anyone relies on the alerts.

### Step 9. Live updates (ADR-0011)
- **Builds:** a friend adds an expense, your screen updates by itself.
- **Tests:** drop the connection, reconnect, and miss nothing. A removed
  person's stream closes.
- **Waits on:** step 7.

### Step 10. Monitoring (ADR-0015)
- **Builds:** follow one request through the whole app; logs that never hold
  emails, links or booking codes, with a test that proves it.
- **Waits on:** step 4.

### Step 11. Online for free (ADR-0009)
- **Builds:** PR A of `FREE_HOSTING_AND_FIRST_AI_BUILD.md`: settings for
  Vercel, Render and Atlas.
- **Waits on:** step 5, and accounts only you can open.

### Step 12. AI (ADR-0019)
- **Builds:** milestones AI-1 to AI-11 in
  [AI_BUILD_GUIDE.md](AI_BUILD_GUIDE.md), one PR each: the model switch, money
  questions, expense drafts, Confirm, the chat panel, the scored tests, then
  "ask the trip".
- **Waits on:** AI-1 to AI-8 need only step 5. AI-9 to AI-11 need step 7. So
  if you want to see AI sooner, the first half can jump ahead of steps 6 to 11
  without redoing anything.
- **One simplification:** sign-in exists by then, so the guide's demo access
  code is not needed for real trips.

### Step 13. MCP server (ADR-0014)
- **Builds:** Claude or Cursor can read a trip and propose changes.
- **Waits on:** step 12. It stays last, as the ADR review suggested.

## Files that did not reach GitHub

Your two uploads on 23 Dec brought 39 files from `src`. These are missing, and
nothing in the repo can stand in for them:

| Folder | Files |
| --- | --- |
| `src/lib` | `auth.ts`, `auth.test.ts`, `useOnlineStatus.ts` |
| `src/store` | `useAuthStore.ts`, `useTripsStore.ts` |
| `src/pages` | `CreateTrip.tsx`, `MyTrips.tsx` |
| `src/pages/public` | `AuthCallback`, `CheckEmail`, `ChooseTripKind`, `SignIn`, `SignUp`, `StartGroup`, `StartSolo` (all `.tsx`), and `AuthCard` wherever it lives |
| `src/pages/solo` | `SoloSetup.tsx`, `SoloToday.tsx` |

Send the **whole** folders `pages`, `store`, `lib`, `sync` and `data`, not only
these names. The older files with the same names may have changed on your laptop
too, and a list made from the imports cannot see that. Leave out
`data/private.local.json`: it holds booking codes and must never reach GitHub.

## Questions only you can answer

| # | Question | Suggestion | Needed by |
| --- | --- | --- | --- |
| 1 | How does a friend join a trip: a link, a code or a phone number? | A link | Step 6 |
| 2 | Which solo version stays: yours or PR 8's? | Yours, plus the four extra pages only PR 8 has (Safety, Money, Getting around, Meet people) | Step 6 |
| 3 | Is a solo trip stored as a group of one? | Yes: inviting a friend later just works | Step 6 |
| 4 | Must a safety contact have a Caravan account? | Yes, your Dec 18 rule was "registered emails" | Step 8 |
