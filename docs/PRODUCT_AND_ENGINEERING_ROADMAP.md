# The Himalayan: Product and Engineering Roadmap

This document records what The Himalayan is today and what it should grow into. The goal is a group-travel product that any traveller can use, and a single deep project that shows modern engineering end to end: product thinking, AI, MCP, agentic workflows, backend, security, cloud and observability.

It is written to be honest. Everything under "What exists today" is built and verified. Everything else is a plan, and nothing in the plan should appear on a resume until it is shipped and measured.

Last updated: 14 Dec 2026.

---

## 1. The idea in one paragraph

Group trips break down in the same three places: nobody knows the current plan, nobody agrees on who owes what, and the one person who did the research becomes the bottleneck. The Himalayan puts the plan, the money and the conversation in one place, and adds an AI planner that does the research, checks its own facts, and asks the group before it changes anything. It started as one real trip (four friends, Himachal Pradesh, 21-28 Dec 2026). That trip becomes the demo every new user sees.

### Why this works as a resume project

The video this roadmap responds to ("The ONE project rule", Phillip Choi) makes one argument: companies hire for understanding of systems, not for the number of projects. Depth means hitting the problems real teams hit, such as concurrent edits, caching, deployment, security and observability, and then documenting the decisions. A group-trip product forces all of those:

| Real problem in this product | Engineering skill it forces |
| --- | --- |
| Four people edit the same expense list from four phones | Sync, conflict resolution, optimistic UI, idempotency |
| Money split across currencies, rounding to the paisa | Data modelling, correctness, property-based testing |
| Booking references, passport-adjacent data | Encryption, access control, privacy law |
| "Is the Atal Tunnel open tomorrow?" | AI with live tools, citations, verification |
| Weather or a road closure should change the plan | Agentic workflows, scheduling, human approval |
| Travellers on hotel wifi in the mountains | Offline-first, performance budgets, PWA |
| A global audience | i18n, time zones, multi-currency, accessibility |

---

## 2. What exists today

### 2.1 Features

| Area | What it does |
| --- | --- |
| Overview | Countdown, booking status, a "book these first" list, season warnings, spend snapshot, crew wall |
| Itinerary | Nine day cards with morning, afternoon and evening timings, transport, food, stay, an insider tip and a Plan B each. Route map with the selected day highlighted. Per-day checklist and comments |
| Expenses | Splitwise-style tracker. Common, subgroup and personal expenses. Equal, weighted and exact splits. Paid and planned states. Balances, minimum settle-up transfers, recorded payments with undo. Per-person and group budgets the user sets. Category chart. Hidden-cost reminders |
| Checklists | Pre-trip, bookings, packing, documents and per-day groups. Per-person items ticked by each traveller; shared items ticked once with attribution |
| Crew | Traveller cards with paid out, trip cost and net balance. Comment wall plus a feed of every comment in the app, filterable by person. Reset to seed |
| Bookings | Booked and to-book cards with details, cancellation terms, copyable address and a comment thread each |
| Comments | On days, expenses, bookings and the wall. Edit, delete and emoji reactions. Attributed to whoever is selected in the "You are" switcher |
| Export | PDF and Excel, generated in the browser from one shared report model, so the two files always agree |
| Theme | Light and dark mode |

### 2.2 Stack and numbers

| Item | Value |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 7 (strict), Tailwind CSS v4 |
| State | Zustand with the persist middleware, behind a `StorageAdapter` interface |
| Map and charts | React Leaflet with OpenStreetMap, Recharts |
| Export | jsPDF with autotable, write-excel-file |
| Tests | Vitest and Testing Library, 3 test files, 56 tests |
| Code size | About 5,600 lines of TypeScript and TSX in `src/` |
| Dependencies | 0 known vulnerabilities (`npm audit`) |
| CI/CD | GitHub Actions workflow written for typecheck, test, build and GitHub Pages deploy. **Not yet run: the repo has no remote.** |
| Data | One seed file, `src/data/trip.json`, holding 4 travellers, 30 places, 9 days, 9 bookings, 52 checklist items and 12 expenses |

### 2.3 Decisions already made, and why

These are the decisions worth talking about in an interview, because each one has a reason and a trade-off.

1. **Money is stored as integer paise.** Floating point cannot represent ₹0.10 exactly, and a three-way split of ₹33,400 has to produce ₹11,133.34 + ₹11,133.33 + ₹11,133.33, not lose a paisa. Leftover paise go to the largest remainders, ties broken alphabetically, so the same input always gives the same answer. A test checks the total over 2,000 awkward splits.
2. **Expense shares are computed, not stored.** An expense stores its split rule (equal, weighted, exact). The engine derives the shares. One source of truth means a stored share can never drift out of sync with a changed amount.
3. **Planned spend is excluded from balances.** Nobody should owe money for an estimate. Planned items count toward budgets only.
4. **Booking references never enter the repo.** PNRs and confirmation codes live in a gitignored `private.local.json`, merged at load time. The public build shows a notice instead.
5. **Local-first, behind an adapter.** Shipping without a backend was the right call for a four-person trip. The `StorageAdapter` interface means a synced backend is one new adapter, not a rewrite.
6. **No JSON import or export.** PDF and Excel are the only way data leaves the device. That was a product decision: the outputs are for people, not for round-tripping state.
7. **`write-excel-file` instead of `exceljs`.** exceljs needed Node polyfills in the browser and brought in transitive packages with known vulnerabilities. The swap took `npm audit` to zero.
8. **HashRouter.** GitHub Pages serves static files and would 404 on a refreshed deep link.
9. **Lazy routes for the heavy pages.** Leaflet and Recharts load only with the Itinerary and Expenses pages, keeping the first load lighter.

### 2.4 Honest limitations

These are what stand between the current app and a real product.

| Limitation | Why it matters |
| --- | --- |
| One hardcoded trip and four hardcoded travellers | No other user can use it |
| No accounts | "You are" is a dropdown anyone can change; there is no identity |
| Data lives in one browser | Friends cannot see each other's comments or expenses |
| INR and IST are hardcoded | Not usable outside India |
| Trip content is hand-written JSON | Creating a trip means editing code |
| No AI | The "Rajiv" planner voice is static text, not a model |
| No end-to-end, accessibility or load tests | Rendering is smoke-tested in jsdom only |
| No error tracking, logs or metrics | A crash on a user's phone would be invisible |
| Not deployed | Nothing a recruiter can open |
| Node version not pinned | A machine on Node 18 cannot build it; there is no `.nvmrc` or `engines` field |
| No pre-commit checks | A working copy once reverted 15 files to a stale import and broke the app; CI would have caught it only after a push |

---

## 3. Product vision: from one trip to any trip

### 3.1 Who it is for

Groups of 2 to 12 people planning a trip together, anywhere in the world: friends, families, small teams. The organiser is the main user; everyone else has to be able to join in under a minute without friction.

### 3.2 First-run experience ("Get started")

A new visitor should understand the product in ten seconds and have their own trip in two minutes.

```mermaid
flowchart TD
  landing[Landing page] --> choice{New or returning}
  choice -->|Returning| signin[Sign in]
  choice -->|New| getStarted[Get started]
  getStarted --> demo[Explore the demo trip: Himachal, Dec 2026]
  getStarted --> create[Create my trip]
  demo --> create
  create --> basics["Basics: destination, dates, home currency"]
  basics --> crew[Add travellers or share an invite link]
  crew --> seedPlan{How to start the plan}
  seedPlan -->|Blank| dashboard[Trip dashboard]
  seedPlan -->|AI draft| aiDraft[AI drafts an itinerary for review]
  seedPlan -->|Upload bookings| upload[Upload tickets, AI extracts bookings for review]
  aiDraft --> dashboard
  upload --> dashboard
  signin --> trips[My trips]
```

Principles:

- **The demo needs no sign-in.** The Himachal trip, read-only, shows every feature with real content. It is the best sales page the product has.
- **Accounts come later in the flow.** Ask for sign-in when the user wants to save or invite, not before they have seen value.
- **Invites are links.** A friend opens the link, picks their name, and is in. Upgrading to a full account is optional.
- **Every AI suggestion is a draft.** The user accepts, edits or rejects it. Nothing AI-generated is saved silently.
- **Empty states teach.** Each page explains what it is for and offers the one action that fills it.

### 3.3 Going global

| Concern | Approach |
| --- | --- |
| Currency | Each trip has a home currency; each expense has its own. Store the FX rate used at entry time, so balances do not shift when rates move. Respect per-currency minor units (JPY has 0 decimals, INR 2, BHD 3) |
| Time zones | Store instants in UTC with an IANA zone per event. Display in the event's local zone ("lands 10:25 Chandigarh time"), not the viewer's |
| Language | Externalise strings, ship English first, add locales by demand. Format numbers, dates and money with `Intl` (already used) |
| Accessibility | WCAG 2.2 AA as a release gate, checked with axe in CI |
| Connectivity | Offline-first PWA. Travel happens on bad networks |
| Law | Data export and deletion for every user (GDPR, India's DPDP Act). Minimal data collection |

---

## 4. Roadmap by capability

Each section gives today's state, the target, what to build, and what it proves. The order of the sections follows the brief; the order of work is in section 6.

### 4.1 Product and architecture foundations

**Today:** single-page React app, one trip, local state. Clean separation between data (`types`, `data`), domain logic (`lib/split.ts`), state (`store`) and UI, which is what makes the next step possible.

**Target:** a monorepo with a shared domain core used by the web app, the API and the MCP server.

```
the-himalayan/
  apps/
    web/          React app (today's code, refactored)
    api/          HTTP API
    mcp/          MCP server
    worker/       background jobs and agents
  packages/
    core/         domain logic: split engine, money, currency, validation (today's lib/)
    db/           schema, migrations, typed queries
    ai/           model client, prompts, tools, evals
    ui/           shared components
  infra/          infrastructure as code
  docs/
    adr/          architecture decision records
```

**What to build:**

- Move `src/lib/split.ts` and `src/lib/money.ts` into `packages/core` unchanged. They are already pure and tested, so this is the first proof that the design was right.
- Multi-trip data model: users, trips, memberships with roles, travellers (who may or may not have accounts), days, items, bookings, expenses, settlements, comments, checklist state.
- A trip-creation wizard instead of hand-edited JSON.
- Architecture Decision Records for every significant choice (section 7).

**Proves:** domain modelling, modular design, the ability to refactor a working system without breaking it.

### 4.2 Backend, APIs and data layer

**Today:** none. All state is in `localStorage`.

**Target:** a typed HTTP API over PostgreSQL, with the browser keeping a local copy for offline use.

**What to build:**

- **Database:** PostgreSQL with a typed ORM and versioned migrations run in CI. Money as `bigint` minor units plus a currency code. Row-level security as a second line of defence behind the API's own checks.
- **API:** TypeScript HTTP service with request validation from shared schemas, cursor pagination, consistent error shapes and an OpenAPI document generated from the code.
- **Sync:** the existing `StorageAdapter` gets a remote implementation. Writes queue locally and replay when online. Every mutation carries an idempotency key, so a flaky connection cannot create a duplicate expense.
- **Conflicts:** last-writer-wins per field for simple edits; append-only for comments and settlements, where there is nothing to conflict.
- **Realtime:** server push for comments, ticks and expenses, so a friend's change appears without a refresh.
- **Caching:** Redis for rate limits, session lookups and expensive derived views such as trip balances, invalidated on write.
- **Files:** object storage for uploaded tickets, with signed URLs and short expiry.

**Decision to make (and record):** a managed backend (auth, database, realtime and storage in one) ships far faster; a custom API shows more backend skill. A reasonable middle path is a custom API on managed PostgreSQL, so the interesting code is yours and the undifferentiated parts are not.

**Proves:** API design, relational modelling, sync and offline, caching, idempotency.

### 4.3 Security and auth

**Today:** no identity. One good habit: booking references are kept out of the repository.

**Target:** real accounts, per-trip permissions, and sensitive data protected at rest.

**What to build:**

- **Sign-in:** OAuth (Google, Apple) and passkeys through a maintained auth library. No hand-rolled password storage.
- **Sessions:** HTTP-only, secure, same-site cookies with rotation; short-lived tokens for the MCP server.
- **Authorisation:** roles per trip: owner, editor, viewer. Every API handler checks membership; database row-level security enforces it again.
- **Invites:** single-use, expiring, revocable links.
- **Sensitive fields:** PNRs, confirmation codes and phone numbers encrypted at the application layer with keys from a secrets manager, masked by default in the UI, never sent to an AI model.
- **Web hardening:** strict Content Security Policy, input validation on every endpoint, output encoding, rate limits per user and per IP, dependency and secret scanning in CI.
- **Audit log:** who changed which expense or booking, and when.
- **Privacy:** self-serve data export and account deletion.

**Proves:** auth flows, authorisation design, threat modelling, privacy engineering.

### 4.4 Security and reliability

**Today:** storage errors are caught so a full quota cannot crash the page; schema versioning resets incompatible saved data rather than corrupting it.

**What to build:**

- **Threat model** (STRIDE) written down for the API, the AI features and the MCP server.
- **Prompt-injection defence.** Uploaded tickets and web pages are untrusted input. The model never gets authority from content; tool calls that change data need user confirmation; tools are scoped to the current trip.
- **Reliability:** retries with backoff and jitter on external calls, timeouts everywhere, circuit breakers on AI and weather providers, graceful degradation (the itinerary still works when the AI provider is down).
- **Data safety:** automated backups, point-in-time recovery, and a restore that has actually been tested.
- **Defined targets:** for example, 99.5% API availability and p95 read latency under 300 ms, measured rather than assumed.
- **Process:** pre-commit hooks for typecheck and lint, a pinned Node version, branch protection requiring green CI. The stale-file incident in section 2.4 is the reason.

**Proves:** that failure was designed for, not discovered in production.

### 4.5 AI integration and verification

**Today:** the planner persona ("Rajiv Menon", a veteran travel planner) exists as hand-written text in the seed data. There is no model in the app.

**Target:** AI that does real work and can show that its output is right.

**What to build:**

- **Itinerary drafting.** Given destination, dates, group and pace, the model returns a structured draft: days, activities, timings, Plan Bs. It is validated against a schema and presented as a diff the user accepts or edits.
- **Booking extraction.** Upload a ticket PDF; the model extracts flight, train or stay details into the booking schema. This is exactly what was done by hand for this trip's Akasa flight, IRCTC ticket and Airbnb confirmation. The user confirms each field before it is saved.
- **Ask the trip.** "Who still owes Pranay?", "What do we need before Sissu?" Answered from the trip's own data through tools, not from model memory.
- **Live facts with citations.** Road status, weather, opening hours: fetched through tools, shown with the source and the time it was checked.

**Verification, the part most AI demos skip:**

- **Schema validation** on every structured output; invalid output is retried or rejected, never saved.
- **Deterministic checks after the model:** does the draft drive in the dark? Do two activities overlap? Does a stay cover every night? Does the arithmetic in a budget summary match the split engine? Code checks these, not the model.
- **Citations required** for any factual claim about the real world; claims without sources are labelled as unverified.
- **Evaluation suite:** a fixed set of trips and questions with expected properties, run in CI on every prompt or model change. Track accuracy, schema-pass rate, citation rate, latency and cost per request. A prompt change that lowers the scores does not merge.
- **Prompt versioning** so every output can be traced to the prompt and model that produced it.
- **Cost controls:** per-user quotas, response caching for repeated questions, smaller models for simple tasks.

**Proves:** applied AI with engineering discipline: structured outputs, tool use, grounding, evals, cost management.

### 4.6 Applied AI, agentic workflows and MCP

**Today:** none in the app. During planning, an external agent built from a Cursor skill did this work: it searched Airbnb, researched roads and kept the ledger. That is the prototype for what follows.

**MCP (Model Context Protocol):**

- **The Himalayan as an MCP server.** Expose trips to any MCP client (Claude, Cursor, ChatGPT and others):
  - *Resources:* the itinerary, the bookings, the ledger.
  - *Tools:* `add_expense`, `settle_up`, `tick_checklist_item`, `add_comment`, `propose_itinerary_change`.
  - *Prompts:* "plan a day", "summarise who owes whom".
  - OAuth-scoped per user and per trip; write tools require confirmation.
- **The Himalayan as an MCP client.** Consume weather, maps and search through MCP servers rather than hard-wiring each provider.

**Agents (each with a narrow job, limited tools and a human in the loop):**

| Agent | Job | Tools | Human approval |
| --- | --- | --- | --- |
| Planner | Draft and revise the itinerary | Places, routes, weather, trip read | Every change is a proposal |
| Trip watch | Daily check of weather, road closures and advisories for upcoming days | Weather, news search, trip read | Posts an alert and a suggested Plan B; does not edit the plan |
| Ledger | Turn "I paid 3,200 for dinner, split with Ankit and me" into an expense | Expense write, traveller lookup | Confirm before saving |
| Booking scout | Shortlist stays that meet the group's hard requirements | Stay search, trip read | Never books or pays |

**What to build:**

- A **durable workflow engine** for agents that run over time (trip watch runs daily for weeks), with retries and resumable state.
- **Bounded autonomy:** step limits, tool allow-lists per agent, spending caps, and a full trace of every step.
- **Agent evals:** does the trip watch raise an alert when the test data contains a road closure, and stay quiet when it does not?

**Proves:** current agentic patterns (tool use, MCP on both sides, human-in-the-loop, durable execution), applied with restraint.

### 4.7 Cloud and DevOps basics

**Today:** a GitHub Actions workflow is written for typecheck, test, build and deploy to GitHub Pages. It has not run, because the repository has never been pushed.

**What to build:**

1. Push to GitHub and get the existing workflow green. This is the cheapest high-value step on the whole list.
2. Pin Node (`.nvmrc` and `engines`) and add pre-commit hooks.
3. Containerise the API and worker with Docker; run the whole stack locally with Docker Compose.
4. Preview deployments for every pull request.
5. Staging and production environments, with database migrations run as a pipeline step.
6. Infrastructure as code for databases, storage, secrets and DNS.
7. Secrets in a secrets manager, never in the repo or CI logs.
8. Dependency updates automated, with CI as the gate.

**Hosting shape:** static web app on an edge CDN; API and worker as containers on a managed platform; managed PostgreSQL and Redis. Choose by cost and simplicity, and record the choice in an ADR.

**Proves:** that the software can be shipped, rolled back and reproduced by someone else.

### 4.8 Testing and observability

**Today:** 56 tests. The split engine is tested for exactness, determinism, edge cases and settle-up correctness. Every page has a render smoke test. The seed data is checked for broken references. The export pipeline is tested. Map and chart libraries are mocked, because jsdom cannot lay them out.

**Testing to add:**

| Layer | What |
| --- | --- |
| Property-based | Generated splits and currencies: balances always sum to zero, settle-up always clears every balance |
| Integration | API against a real PostgreSQL in a container |
| Contract | Shared schemas tested against both the API and the web client |
| End to end | Playwright: create trip, invite, add expense, settle up, on desktop and mobile viewports |
| Accessibility | axe in CI; keyboard-only run-through of core flows |
| Load | k6 against the API with realistic concurrent editing |
| AI evals | As in section 4.5, gated in CI |

**Observability to add:**

- **Errors:** front-end and back-end error tracking with source maps and release tags.
- **Traces:** OpenTelemetry from browser to API to database and to AI providers, so one slow request can be followed end to end.
- **Logs:** structured JSON with request ids; no personal data or booking references in logs.
- **Metrics and dashboards:** request rate, errors, latency, sync queue depth, AI tokens, cost and eval scores, with alerts tied to the targets in 4.4.
- **AI tracing:** prompt version, model, tokens, latency and tool calls for every AI request.
- **Product analytics, privacy-respecting:** where onboarding drops off, which features are used.

**Proves:** the ability to know what production is doing, and to prove a fix worked.

---

## 5. Target architecture

```mermaid
flowchart LR
  subgraph clients [Clients]
    web["Web app (PWA, offline)"]
    mcpClient["MCP clients: Claude, Cursor, others"]
  end

  subgraph edge [Edge]
    cdn[CDN and static hosting]
  end

  subgraph platform [Platform]
    api[HTTP API]
    mcpServer[MCP server]
    worker[Worker and agents]
    realtime[Realtime push]
  end

  subgraph data [Data]
    pg[(PostgreSQL)]
    redis[(Redis)]
    blob[(Object storage)]
  end

  subgraph external [External services]
    llm[LLM providers]
    weather[Weather and maps]
    search[Web search]
  end

  subgraph ops [Operations]
    otel[OpenTelemetry]
    errors[Error tracking]
    evals[Eval runs]
  end

  web --> cdn
  web --> api
  web <--> realtime
  mcpClient --> mcpServer
  mcpServer --> api
  api --> pg
  api --> redis
  api --> blob
  api --> worker
  worker --> pg
  worker --> llm
  worker --> weather
  worker --> search
  api --> llm
  api --> otel
  worker --> otel
  web --> errors
  api --> errors
  evals --> llm
```

The shared `packages/core` (split engine, money, validation) runs in the browser, the API and the MCP server alike, so a balance computed offline matches the one computed on the server.

---

## 6. Phased plan

Each phase ends with something a user can use and a recruiter can open. Durations are estimates for part-time work.

| Phase | Theme | Main deliverables | Done when |
| --- | --- | --- | --- |
| 0 | Ship what exists (1 week) | Push to GitHub, green CI, live on Pages, pinned Node, pre-commit hooks, README with screenshots and a short demo video | A public URL works and CI is green |
| 1 | Any user, any trip (3-4 weeks) | Landing page, Get started, demo trip, trip wizard, multi-currency and time zones, monorepo with `packages/core` | A stranger can create their own trip without editing code |
| 2 | Accounts and shared data (4-5 weeks) | API, PostgreSQL, auth, roles, invites, sync with idempotency, realtime, encrypted booking fields | Four friends on four phones see the same trip live |
| 3 | AI with verification (3-4 weeks) | Itinerary drafts, booking extraction from PDFs, ask-the-trip, citations, eval suite in CI, cost tracking | AI output is schema-valid, checked by code, and eval scores are published |
| 4 | MCP and agents (3-4 weeks) | MCP server with OAuth, trip watch agent, ledger agent, durable workflows, human approval | A trip can be run from Claude or Cursor, safely |
| 5 | Production quality (ongoing) | Playwright, load tests, accessibility gate, OpenTelemetry, dashboards, alerts, backups with a tested restore, threat model | Measured targets are met and documented |

Phase 0 is small and gives the most value. Until the app is live, none of the rest can be shown.

---

## 7. Engineering judgment

How decisions are made matters as much as what gets built. This section is where that shows.

### 7.1 Architecture Decision Records to write

Each ADR covers the context, the options, the decision, and what would change it.

1. Integer minor units for money, and per-currency exponents (written up in 2.3, needs its own ADR)
2. Computed shares rather than stored shares
3. Local-first with a storage adapter, and the move to sync
4. Managed backend versus custom API
5. Conflict resolution strategy per entity
6. HashRouter now, browser routing once there is a server
7. Where AI is allowed to write, and where it may only propose
8. MCP tool scope and authentication
9. Hosting and cost model
10. What is logged, and what is never logged

### 7.2 Deliberately not building

Saying no is part of judgment. Each of these is out of scope unless the evidence changes.

- **Booking and payments inside the app.** Liability, payment compliance and refunds, for little gain over linking out. The AI shortlists; people book.
- **A custom LLM or fine-tuning.** Prompting, tools and evals solve the actual problems. Fine-tuning only if evals show a gap that prompting cannot close.
- **Microservices.** One API, one worker, one database until load says otherwise. The monorepo keeps the boundaries clean without the operational cost.
- **Fully autonomous agents.** Agents propose; people approve. A wrong booking or a silently changed plan costs more trust than the automation saves.
- **Native mobile apps.** A good PWA covers offline and install for this audience. Revisit if push notifications or background sync on iOS become blockers.
- **Real-time co-editing of free text.** Comments are append-only and fields are small. CRDTs would be complexity without a use case.

### 7.3 Known risks

| Risk | Mitigation |
| --- | --- |
| AI states a road is open when it is not | Live tools with citations, "checked at" timestamps, explicit "verify locally" on safety-relevant claims |
| Scope grows faster than finished work | Phases end in something shippable; phase 0 before anything else |
| AI cost grows with users | Quotas, caching, small models for simple tasks, cost per active user tracked as a metric |
| Personal data leaks through logs or prompts | Field encryption, log scrubbing, never sending booking references to models, tests that assert both |
| Demo data looks fake | The demo is a real trip with real bookings (references removed) |

---

## 8. Presenting it

### 8.1 Resume bullets: fill in only when true

These are templates. Every number in brackets must come from a real measurement before it goes on a resume.

- Built The Himalayan, a local-first group-travel planner (React, TypeScript, PostgreSQL), with an exact integer-money split engine verified by [N] property-based tests.
- Added offline sync with idempotent writes and realtime updates; [N] users across [N] trips with zero duplicate expenses under flaky networks.
- Shipped AI itinerary drafting and ticket extraction with schema validation, code-level fact checks and a CI eval suite ([X]% schema pass rate, [X]% cited claims, [X] ms p95).
- Exposed trips through an OAuth-scoped MCP server so Claude and Cursor can manage expenses and itineraries with human confirmation on every write.
- Instrumented the stack with OpenTelemetry, error tracking and SLO dashboards; reduced p95 API latency from [X] ms to [Y] ms through [specific change].

What can be said truthfully today:

- Built a local-first group-trip planner in React 19 and TypeScript with a Splitwise-style engine that splits money in integer paise, tested for exact totals across 2,000 generated splits, with 56 automated tests in total.
- Generated PDF and Excel reports in the browser from a single shared report model, and replaced a spreadsheet dependency that carried known vulnerabilities, bringing `npm audit` to zero.

### 8.2 The README and the story

Following the video's advice: the README should explain the problem, the decisions, and the hard parts, not just list technologies. Add screenshots, a 2-minute demo video, an architecture diagram, and links to the ADRs. Write one post per phase about a real problem and how it was solved. The paisa-rounding problem and the stale-file incident are both good first posts.

---

## 9. Next step

Do phase 0: push the repository to GitHub, get the existing CI workflow green, and put the app on a public URL. It takes about a week of part-time work. Every later phase depends on there being something live to show.
