# Caravan Trips: the Python backend roadmap

Last updated: 18 Dec 2026. Decision: [ADR-0018](adr/0018-python-3-13-and-fastapi.md).

This is the plan from the backend we have today to the AI features, in
phases. Each phase ends with something that runs and is tested, so the
project is never half-moved. Everything stays free and runs on a laptop
(ADR-009).

## Why Python, in one paragraph

The backend and the AI work should speak one language. In Python the same
`caravan.domain` code that splits a bill can be called by the API, by a
background worker, by an AI agent and by an MCP server, with one test suite.
The AI tools we want (Ollama's client, the MCP SDK, embeddings, PDF readers,
evaluation tools) are best supported in Python.

## The shape we are building towards

```
backend/src/caravan/
  domain/        money, splits, settle-up, trip rules. Pure Python, no I/O.
  persistence/   MongoDB documents, repositories, migrations
  api/           FastAPI: HTTP, validation, errors, auth
  worker/        background jobs: imports, reminders, agent runs   (phase 4)
  ai/            model client, prompts, tools, retrieval, evals    (phase 5)
  mcp/           MCP server over the same services                 (built, ADR-0014)
```

Arrows only point down the list's dependency order: `api`, `worker`, `ai` and
`mcp` may use `domain` and `persistence`; `domain` uses nothing. A test
already enforces this for the first three and grows with each new package.

## Phase 0: the port (done, this PR)

- What: the Java API rewritten in Python with the same endpoints, the same
  JSON, the same MongoDB documents and the same money rules.
- Stack: Python 3.13, FastAPI, Pydantic 2, PyMongo async, uv, ruff, mypy
  strict, pytest, Testcontainers.
- Done when: the shared golden vectors pass in Python and TypeScript, the
  13 API tests from Java pass in Python, ten requests racing with one key
  save one expense, CI is green, and `docker compose up` works.

## Phase 1: the step 2 data model and a contract both sides trust

- What: the full trip model from architecture step 2 (trips, members,
  itinerary days, bookings, checklists, comments, payments) as Pydantic
  models and domain classes.
- A small migration runner in `caravan.persistence.migrations`: numbered
  Python files, each run once and recorded in a `migrations` collection, safe
  to run twice. It replaces Mongock.
- FastAPI already writes an OpenAPI file. CI turns it into TypeScript types
  for the web app (`openapi-typescript`), and fails if the web app and the
  API disagree.
- Trips are created on the server; the demo trip becomes ordinary seed data.
- Done when: the web app's types come from the API, and every new endpoint
  has a test against a real MongoDB.

## Phase 2: sync that handles edits and deletes

- What: the outbox (ADR-0003) grows from "create expense" to edit, delete,
  comments and checklist ticks.
- Every document gets a `version` number. An edit says which version it
  started from; if someone else changed it first, the server answers 409 with
  both versions, and the app shows a "keep mine / keep theirs" choice.
- Deletes become "tombstones" (marked deleted, kept for a while) so an
  offline phone learns about them.
- A `GET /changes?since=` feed lets a phone catch up after days offline.
- Done when: two phones edit the same expense offline, both come online, and
  nobody's change is lost without being asked.

## Phase 3: accounts, sign-in and roles

- What: real users. Sign-in by emailed magic link (free, no passwords to
  store), sessions in HTTP-only cookies, roles per trip: admin and crew
  (ADR-0020; this line said "owner, member, viewer" before Dec 21).
- Match the web app (Dec 21): ADR-0022 sets the link rules (single use,
  15 minutes, 30 s between sends, the same answer whether or not an email has
  an account) and ADR-0023 says where each new account lands. Copy the web
  app's `lib/auth.ts` and `lib/roles.ts` into `caravan.domain` with the same
  tests, so the two sides never disagree.
- Every endpoint checks "is this person in this trip, and may they do this?"
  in one place (a FastAPI dependency), with tests for each role.
- Done when: a stranger with a trip id sees nothing, and the security tests
  are part of CI.

## Phase 4: a background worker and file storage

- What: `caravan.worker`, a second process from the same code, for slow jobs:
  reading a booking PDF, sending reminders, running an agent.
- Jobs live in a MongoDB collection with a status and retries, so no new
  queue software is needed yet. Files (booking PDFs, receipts) go to
  LocalStack S3 on the laptop.
- Done when: a user uploads a PDF, gets an answer straight away, and the
  worker finishes the job in the background without the API waiting.

## Phase 5: the AI foundation (`caravan.ai`)

The full AI design for phases 5 to 8 (models, RAG, tools, proposals, evals,
tracing) is in [ADR-0019](adr/0019-ai-integration-rag-tools-local-model.md).

This is the part that made us pick Python. Nothing user-facing yet: the
plumbing every AI feature will stand on.

- A `ModelClient` interface with one job: "send messages, get text or a typed
  object back". The default is a local open model through Ollama, so it costs
  nothing. A cloud model can be added later behind the same interface without
  touching any feature.
- Structured output: the model must answer in a Pydantic shape (for example a
  `DraftExpense`), and the answer is checked before anything uses it. Bad
  output is retried or refused, never trusted.
- Prompts live in files with a version number, so a change to a prompt is a
  reviewed change like code.
- Tools: plain Python functions over our own services ("get balances", "list
  itinerary days"), described once and usable by the model, by the API and,
  later, by MCP.
- Every model call is logged with the prompt version, the model and the time
  taken, without personal data.
- Done when: a test can ask the local model to turn "Ankit paid 1,200 for
  dinner for all four" into a checked `DraftExpense`.

The order of the first AI PRs, and how the AI runs on free hosting, is in
[Free hosting and the first AI build](FREE_HOSTING_AND_FIRST_AI_BUILD.md).

## Phase 6: AI features people use

Each one proposes; a person approves. Nothing changes the trip silently.

1. Expense from a sentence or a photo of a bill: the model drafts it, the
   user taps Save. The split maths stays in `caravan.domain`; the model never
   does arithmetic.
2. Booking PDF reader: the worker reads a ticket or hotel confirmation and
   drafts the booking card.
3. Trip Q&A over the group's own notes and bookings (retrieval): notes are
   split into chunks, turned into vectors with a free local embedding model,
   and searched to answer "what time is our Manali check-in?" with a link to
   where the answer came from.
4. Itinerary draft and "Plan B" suggestions, with sources, which the group
   accepts or rejects day by day.
5. An MCP server (`caravan.mcp`, the official Python MCP SDK) so Claude,
   Cursor and other MCP clients can read a trip and propose changes, with the
   same permission checks as the API.
- Done when: each feature has its own evaluation set (phase 7) and a way for
  the user to say "that was wrong".

## Phase 7: evaluations in CI

- What: for each AI feature, a small set of real examples with the right
  answer (for example 50 bill photos and their correct totals).
- CI runs them against the local model and records the score. A prompt or
  model change that lowers the score fails the build, the same way a broken
  split does today.
- Done when: we can say "the bill reader is right 47 times out of 50" and
  prove it.

## Phase 8: observability, load and deployment

- OpenTelemetry traces across the API, the worker and the model calls, shown
  in a local Grafana stack (all free).
- A load test (Locust, in Python) that shows how many expense creates a
  second the API takes and where it slows down.
- Deployment: the plan to host for free (Cloudflare, Render, MongoDB Atlas
  Free, Gemini free tier behind one AI switch) is in
  [Free hosting and the first AI build](FREE_HOSTING_AND_FIRST_AI_BUILD.md).
  It can happen before this phase, as soon as its PR A is merged.

## "Our own LLM", said honestly

Training a large language model from scratch costs millions and is not
needed. What "our own model" means for a zero-budget project:

1. Use open models (Llama, Qwen, Mistral and others) running locally through
   Ollama. They are ours to run, offline, for free.
2. Make them good at our job with prompts, tools, retrieval and structured
   output (phases 5 and 6). This solves most problems.
3. Only if the evaluations (phase 7) show a gap that prompting cannot close,
   fine-tune a small open model with LoRA (a small add-on trained on our own
   examples). That can run on a free Colab GPU, and Python is the language
   for it.

So the order is: measure first, fine-tune last. Python keeps every step of
that path open.

## What stays the same through every phase

- MongoDB, with the field names we have today (ADR-007).
- Everything runs locally for free (ADR-009).
- Money in whole minor units, one rounding rule, golden vectors shared with
  the web app (ADR-0001, ADR-0002).
- Idempotency keys on every write that can be retried (ADR-0003).
