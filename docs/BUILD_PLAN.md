# Caravan Trips: the build plan for the remaining ADRs

- Written: 23 Dec 2026, after Utkarsh asked for every remaining ADR to be
  built step by step: sign-in, permissions, the rest, then AI.
- How to use it: one step is one pull request (the AI step is several). Merge
  them in order. Each ends with something that runs and is tested.
- Updated: 23 Dec 2026, after steps 1 to 6 were merged. Utkarsh asked to build
  the rest today and to see it online, so hosting (step 11) now comes first.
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
| 0003 | Offline outbox with idempotency keys | Built, for everything inside a trip | - |
| 0004 | Java and Spring Boot | Replaced by 0018 | - |
| 0005 | React web app | Built | - |
| 0006 | API contract | Built | - |
| 0007 | MongoDB rules: migrations, validators | Built | - |
| 0008 | Identity and sign-in | Built. Its Keycloak idea is replaced by your emailed links (0022) | - |
| 0009 | Free runtime | Built. It goes online when you open the accounts | 11 |
| 0010 | Background jobs | Built | 8 |
| 0011 | Live updates | Built | 9 |
| 0012 | No cache until we measure a need | Nothing to build | - |
| 0013 | AI layer | Replaced by 0019 | 12 |
| 0014 | MCP server | Built, for reading | 13 |
| 0015 | Monitoring | Built | 10 |
| 0016 | Same split engine in two languages | Already built, with shared test cases | - |
| 0017 | One trip can never see another | Built | - |
| 0018 | Python and FastAPI | Built | - |
| 0019 | AI | Built | 12 |
| 0020 | Admin and crew | Built | - |
| 0021 | Solo and group share one model | Built | - |
| 0022 | Sign in with an emailed link | Built, screens and backend connected | - |
| 0023 | Solo or group fork, money agreement | Built | - |
| 0024 | Friends join with a link | Built | - |
| 0025 | Changes never overwrite each other | Built | - |
| 0026 | One collection for each kind of thing in a trip | Built | - |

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

## Today: what is left, in the order we build it

Steps keep their old numbers, so older notes still make sense. Only the order
changed. Each line is one or more pull requests.

| Order | Step | You will see | What you learn | What it needs from you |
| --- | --- | --- | --- | --- |
| 1, built | 11. Online for free | The app at your own `workers.dev` address, with real sign-in emails | Reverse proxies, secrets, environment settings, deploying from GitHub | Four free accounts, below |
| 2, built | 7. Money on your own trips | Add, change, delete and settle, even with no signal | Optimistic locking, conflicts, database validation, offline queues | A look at the choices in the PR |
| 3, built | 7. Days, bookings, checklists, comments | A whole trip that is yours, not the demo | Data modelling: when to embed, when to keep apart | A look at the choices in the PR |
| 4, built | 8. Check-in alerts | An email to your people 15 minutes after a missed check-in | Job queues, retries, "at least once", schedulers | Your OK on how the free server stays awake |
| 5, built | 9. Live updates | A friend adds dinner and your screen changes by itself | Server-sent events, change streams, reconnecting | Nothing |
| 6, built | 10. Monitoring | One request followed through the whole app | Traces, metrics, logs without private data | Nothing |
| 7, built | 12. AI | "Who still owes Vikas?" answered, and an expense made from a sentence | Tools, structured output, evaluation, then RAG | Whether Google may answer online. On your laptop, nothing |
| 8, built | 13. MCP server | Claude or Cursor can read your trip | The Model Context Protocol, scoped access | Nothing |

**Is one day enough?** The building can go on without a stop. What sets the pace
is yours: opening the accounts, and reading and merging each PR. If a day runs
out, stop after any line. Each one leaves a working app.

### The four accounts, and where each key goes

Only you can open these, because each asks you to accept its terms. Stop if one
asks for a card. None of the pages read today says a card is needed.

| Account | What it is for | What you copy | Where you paste it |
| --- | --- | --- | --- |
| [MongoDB Atlas](https://www.mongodb.com/atlas) | The database, online | The connection string | Render, `MONGODB_URI` |
| [Brevo](https://www.brevo.com) | Sends the sign-in emails, 300 a day | An API key | Render, `BREVO_API_KEY` |
| [Render](https://render.com) | Runs the Python API | Its address | Cloudflare, `API_ORIGIN` |
| [Cloudflare](https://www.cloudflare.com) | Shows the web app and passes `/api` on | Its address | Render, `CARAVAN_WEB_URL` |

A key goes from one website to the other. **Never** into the repo, a PR, or a
chat, not even this one. The Gemini key comes later, with step 12.

### What was checked on 23 Dec, in a fresh copy of `main`

The production web build, the API, MongoDB and a real mail server were started
together and walked through: ask for a link, open it from the inbox, sign in,
make a trip, join it as a second person, add an expense, read who owes whom,
sign out. All of it worked. 214 web tests and 159 backend tests pass. Not one
private file is in the repo. Nobody has clicked through it in a real browser yet:
[RUN_AND_TEST.md](RUN_AND_TEST.md) is the list for that.

## The steps

### Step 1. Tidy the folders, and this plan. Done
- **Built:** every web file you uploaded is in `frontend/apps/web`, with the
  duplicates and `__pycache__` gone.

### Step 2. Your web screens. Done
- **Built:** your sign-in, solo, create trip and My trips screens, all 163 of
  your tests passing.

### Step 3. Sign-in in the backend (ADR-0022, replaces 0008). Done
- **Builds:** ask for a link, use it once, stay signed in with a cookie the
  page's own scripts cannot read, sign out. Limits on how many links anyone
  can ask for. Email goes through any normal mail server; on a laptop it lands
  in a local test inbox, so no account is needed.
- **Tests:** expired link, used link, two clicks at the same instant, too many
  requests, a request from another website.
- **Later:** choosing the real mail provider.

### Step 4. Permissions (ADR-0020, 0017, and 0007's migrations). Done
- **Builds:** real trips with an admin and crew; every trip address checks
  "are you in this trip, and may you do this?" in one place; add, remove,
  promote and step down; the last admin can never vanish, even when two admins
  press at once.
- **Tests:** a stranger is tried against **every** trip address automatically,
  so a new one cannot be forgotten. The role rules run from one shared file of
  examples in both Python and TypeScript.
- **Waits on:** step 3.

### Step 5. Connect the web app to the real sign-in (ADR-0006, 0022, 0003). Done
- **Builds:** your sign-in screens call the real API; TypeScript types
  generated from it; an expense queued offline waits politely if your session
  ran out, then sends after you sign in.
- **Tests:** your screen tests against a pretend server; CI fails on drift.
- **Waits on:** steps 2, 3 and 4.

### Step 6. Creating and joining trips (ADR-0021, 0023, 0024). Done
Two pull requests:
- **First:** group trips with the money agreement saved on the server, solo
  trips, joining with a link, and each trip opening its own page.
- **Second:** the four extra solo pages (Safety, Money, Getting around, Meet
  people), rebuilt on your version. The demo shows all of it. A real trip shows
  only what is true: no invented fares, and no check-in button until step 8.
- **Tests:** five friends join at the same instant; a removed person tries the link
  again; two admins change the agreement at once; a friend who joins a solo trip
  never sees its owner's budget or contacts.
- **Waits on:** step 5.

### Step 7. The rest of a trip's data (ADR-0007, 0003)
Two pull requests:
- **First, money:** change and delete an expense, settle up, "someone else
  changed this, keep mine or theirs?", expenses only you can see, and
  database-level checks. All of it works with no signal.
- **Second, the plan:** days, bookings, checklists and comments.
- **Tests:** two phones edit the same expense offline and nothing is lost.
- **Waits on:** step 6. Both parts are built.

### Step 8. Background jobs and check-in alerts (ADR-0010)
- **Builds:** a jobs collection with retries, the 0 and 5 minute reminders, the
  email to your people before 15 minutes are over, and the link with which a contact
  says yes. On solo and on group trips.
- **Tests:** a crash halfway never loses an alert, and writes each one down only once.
  This plan first said "never twice". Nobody can promise that and "never lost" together
  (ADR-0010, rule 2), so an alarm may, in rare cases, come twice.
- **Waits on:** step 7. Built.
- **The sleeping server:** the free Render plan falls asleep after 15 quiet
  minutes, and a sleeping server cannot notice a missed check-in. So a
  free Cloudflare timer knocks on the API every 5 minutes, and the server's own
  clock does the rest. It uses about 744 of Render's 750 free hours a month, so there
  is room for this one service and no second one. Render's pages say regular
  traffic keeps a service awake, and none that I read forbids it.

### Step 9. Live updates (ADR-0011)
- **Builds:** a friend adds an expense, your screen updates by itself.
- **Tests:** drop the connection, reconnect, and miss nothing. A removed
  person's stream closes.
- **Waits on:** step 7. Built.

### Step 10. Monitoring (ADR-0015)
- **Builds:** follow one request through the whole app; logs that never hold
  emails, links or booking codes, with a test that proves it.
- **Waits on:** step 4. Built.

### Step 11. Online for free (ADR-0009). Built, not deployed yet
- **Builds:** the web app on Cloudflare Workers, a small Worker that passes
  `/api` on to Render, email sent over HTTPS, the settings files, and a guide
  [you follow click by click](DEPLOYMENT.md). The numbers behind it are in
  [the hosting plan](FREE_HOSTING_AND_FIRST_AI_BUILD.md).
- **Tests:** the Worker is tested like any other code, and GitHub starts the
  whole app in Docker on every PR and walks through it.
- **Waits on:** the four accounts above.
- **Changed from the 18 Dec plan:** Cloudflare instead of Vercel, because you
  asked for it. The Python API stays on Render: Cloudflare runs containers only
  on its paid plan, and its free Python runtime cannot load our database driver
  as far as its docs show.
- **The demo trip** stays on each visitor's own device when the app is online,
  so strangers cannot write on a page everyone sees.

### Step 12. AI (ADR-0019)
- **Builds:** milestones AI-1 to AI-11 in
  [AI_BUILD_GUIDE.md](AI_BUILD_GUIDE.md), one PR each: the model switch, money
  questions, expense drafts, Confirm, the chat panel, the scored tests, then
  "ask the trip".
- **Waits on:** AI-1 to AI-8 need only step 5. AI-9 to AI-11 need step 7. So
  if you want to see AI sooner, the first half can jump ahead without redoing
  anything.
- **One simplification:** sign-in exists by then, so the guide's demo access
  code is not needed for real trips.

- **Built:** AI-1 to AI-10: questions about money, plans, bookings and checklists, an
  expense from a sentence, the panel, the practice exam, and searching comments and notes by meaning. What differs from the guide,
  and why, is in its [section 0.2](AI_BUILD_GUIDE.md).
- **AI-11** came along with step 10: each question is one trace, with every tool the model used,
  how long it took and how many words it read. Never the words themselves.

### Step 13. MCP server (ADR-0014)
- **Builds:** Claude or Cursor can read a trip and propose changes.
- **Waits on:** step 12. It stays last, as the ADR review suggested.
- **Built:** the reading half, with a key that you make on the **Assistants** page and can switch
  off. Changes are left out on purpose, and [ADR-0014](adr/0014-mcp-server.md) says why.

## Questions you answered on 23 Dec

| # | Question | Your answer | Used in |
| --- | --- | --- | --- |
| 1 | How does a friend join a trip: a link, a code or a phone number? | A link | Step 6 |
| 2 | Your solo version is in. Do you also want the four pages only PR 8 had (Safety, Money, Getting around, Meet people)? | Yes, rebuilt on your version | Step 6 |
| 3 | Is a solo trip stored as a group of one? | Yes: inviting a friend later just works | Step 6 |
| 4 | Must a safety contact have a Caravan account? | Yes, your Dec 18 rule was "registered emails" | Step 8 |
