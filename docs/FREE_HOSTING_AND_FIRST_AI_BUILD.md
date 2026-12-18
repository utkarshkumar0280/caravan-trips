# Caravan Trips: free hosting and the first AI build

- Written: 18 Dec 2026, for Utkarsh and the friends building Caravan Trips.
- Status: a plan. Nothing here is signed up for or deployed yet. Utkarsh
  creates every account and signs up himself.
- Builds on: [ADR-0018](adr/0018-python-3-13-and-fastapi.md) (Python and
  FastAPI), ADR-0019 (how AI works, open as PR 4), and
  [the Python backend roadmap](PYTHON_BACKEND_ROADMAP.md).
- Free plans change often. Every limit below was read on the provider's own
  page on 18 Dec 2026. Check again before you rely on a number.

## The plan in one paragraph

Put the app online with four free services: **Vercel** serves the React web
app, **Render** runs the Python API from our Dockerfile, **MongoDB Atlas
Free** holds the data, and **GitHub** deploys both every time main changes
and the tests pass. For AI, add **one switch** (`AI_PROVIDER`): on a laptop
it stays `ollama` (free, private, ADR-0019's default), and on the hosted app
it is `gemini`, Google's free tier, because Render's free machine (512 MB) is
far too small to run a model. The first AI feature is **money questions and
"add an expense from a sentence"**, because that data is already in the
backend. "Ask the trip" (RAG over notes and bookings) comes right after the
step 2 data model puts notes and bookings in MongoDB. Total cost: 0.

## Explained like you are ten

Think of the app as a small shop.

- **Vercel is the shop window.** It shows the web pages to anyone who walks
  past. It never sleeps and it is fast.
- **Render is the shopkeeper in the back room.** It does the real work (the
  Python API). On the free plan the shopkeeper naps after 15 quiet minutes,
  and the first customer after a nap waits about a minute while they wake up.
- **Atlas is the shop's notebook.** It remembers every trip and expense,
  even while the shopkeeper naps.
- **GitHub is the delivery van.** When we merge a change, the van brings the
  new version to the window and the back room by itself.
- **Gemini is a helper we phone.** Our laptops have a helper living inside
  (Ollama), but the free back room has no space for one, so the hosted shop
  phones Google's free helper instead. One switch says which helper to use.

## What goes where

```mermaid
flowchart LR
  U[Browser or phone] --> V["Vercel (free)<br/>React web app<br/>caravan-trips.vercel.app"]
  V -->|"/api/* forwarded (a rewrite)"| R["Render (free)<br/>FastAPI in our Docker image<br/>caravan-trips-api.onrender.com"]
  R --> A[("MongoDB Atlas Free<br/>trips, expenses,<br/>later ai_chunks + vector index")]
  R -->|"AI_PROVIDER=gemini"| G["Gemini API free tier<br/>chat + embeddings"]
  GH["GitHub: merge to main"] -->|CI passes| R
  GH --> V
```

| Piece | Where it runs | Free plan |
| --- | --- | --- |
| Web app (`frontend/`) | Vercel, Hobby plan | Yes |
| Clickable prototype (`prototype/`), optional | A second Vercel project | Yes |
| Python API (`backend/`) | Render, free web service, Docker | Yes |
| Database | MongoDB Atlas, Free cluster | Yes |
| AI model on the hosted app | Gemini API free tier | Yes |
| AI model on laptops | Ollama, as today | Yes |
| Tests and deploy trigger | GitHub Actions (public repo) | Yes |

**Why the `/api` rewrite:** the web app already calls `/api/...` on its own
address (nginx does this in Docker). On Vercel, one rule in `vercel.json`
forwards `/api/*` to Render. The browser thinks it is talking to one site, so
we need no CORS setup and no API address baked into the web app.

## Today's free plans and their limits (read 18 Dec 2026)

| Service | What we get free | Limits that matter to us |
| --- | --- | --- |
| **Vercel Hobby** | Static hosting, preview links for every PR, a free `*.vercel.app` address | 100 GB transfer and 100 deploys a day. Going over pauses the feature for 30 days. Collaboration is free because our repo is **public**; on a private repo, friends' commits would not deploy on Hobby. |
| **Render free web service** | One Docker web service, free `*.onrender.com` address, HTTPS | 512 MB RAM. Sleeps after 15 minutes with no traffic; waking takes about a minute. 750 free hours a month per workspace (one service running all month uses about 744). 5 GB outbound bandwidth and 500 build minutes a month. No free background workers or cron jobs. Files on disk are lost on every restart. |
| **MongoDB Atlas Free** | One cluster per project, MongoDB 8.0, change streams, **Vector Search and Search** | 0.5 GB storage. 100 operations a second. 500 connections. 10 GB in and 10 GB out per 7 days. **At most 3 search or vector indexes.** The version is fixed by Atlas (8.0 today). Pauses after 30 days with no connections; you can resume it. |
| **Gemini API free tier** | Flash and Flash-Lite chat models, `gemini-embedding-001` and `gemini-embedding-2` | Rate limits are shown only in Google AI Studio for your project. **On the free tier Google uses what you send to improve its products**, so only demo data goes there. |
| **Groq free plan** (backup) | Fast open models such as `openai/gpt-oss-120b` and a Qwen model | The table I read showed about 10 requests a minute and 100 a day per model; check your own limits page. No embedding models, so it can only replace the chat part. |
| **GitHub Actions** | CI on every PR and push | Free for public repos. |

Two things I checked that change ADR-0019:

1. **Atlas Free already has Vector Search on MongoDB 8.0.** ADR-0019 says
   vector search needs MongoDB 8.3 or later, but that is only true for
   self-managed Community Edition with `mongot`. On Atlas, MongoDB runs the
   search process for us.
2. **Ollama Cloud has no free plan now.** Its pricing page shows pay-as-you-go
   only, so it cannot be our free hosted model.

## The AI on a free plan: one switch

The AI code (`caravan.ai`, ADR-0019) never names a provider directly. It asks
for a **role** (`chat`, `small`, `embed`), and settings decide which provider
and model fill it.

| Setting | On a laptop (`.env`) | On Render |
| --- | --- | --- |
| `AI_PROVIDER` | `ollama` | `gemini` |
| `AI_CHAT_MODEL` | a Qwen model of about 8B (ADR-0019) | the current free Flash or Flash-Lite model, id copied from AI Studio |
| `AI_EMBED_MODEL` | `embeddinggemma` | `gemini-embedding-001` |
| `AI_EMBED_DIMENSIONS` | `768` | `768` (Gemini lets you ask for 768) |
| Where the model runs | Your machine, nothing leaves it | Google's servers |

- **Pydantic AI** (ADR-0019's agent library) has built-in providers for
  `ollama:`, `google:` and `groq:`, so switching is a settings change, not a
  code change. Tests use Pydantic AI's fake test model, so CI needs no key
  and no model.
- **Both sides use 768-number vectors**, so the same index definition works
  everywhere. Vectors from two models still cannot be mixed, so each chunk
  keeps its `embedModel`, and a database is embedded by one model only.
- **The key stays on the server.** `GEMINI_API_KEY` lives only in Render. A
  variable that starts with `VITE_` is baked into the web app and anyone can
  read it, so no secret ever goes in one.
- **Privacy rule for the hosted app:** only the demo trip and made-up data.
  The chat shows a line saying "AI by Google Gemini free tier, don't type
  private details". Real trips use the local model until we choose a paid,
  no-training provider later.
- **Guards against running out:** an `AI_ENABLED` kill switch, a daily limit
  per trip (`AI_DAILY_LIMIT`, start at 50 messages), and, until sign-in exists
  (roadmap phase 3), a `DEMO_ACCESS_CODE` that the chat must send. Without it,
  anyone who finds the URL could use up the free quota.
- **When the limit is hit or Gemini is down,** the chat shows the "AI not
  answering" state from prototype screen W10. The rest of the app keeps
  working.

## The accounts Utkarsh makes (he signs up himself)

Nothing here is done for you. Each sign-up is yours, and so is accepting each
service's terms. I couldn't confirm from their pages whether any of them asks
for a card on the free plan; if one does, stop and we pick another option.

1. **MongoDB Atlas.** Create a project `caravan-trips` and one Free cluster.
   Pick AWS Singapore or Mumbai, whichever the free option offers, and keep
   Render in the same part of the world.
2. **Render.** Sign in with GitHub and give it access to `caravan-trips` only.
3. **Vercel.** Sign in with GitHub, Hobby plan, and import `caravan-trips`.
4. **Google AI Studio.** Create an API key for a new project. Keep it private.
5. **Groq** (optional backup). Create an API key.

## Step by step: getting online

Do these after PR A (below) is merged.

**1. Database (Atlas)**
1. Create the Free cluster.
2. Database Access: add a user `caravan-api` with a long random password and
   "read and write to any database".
3. Network Access: allow `0.0.0.0/0`. Render's free plan has no fixed outgoing
   address, so we cannot allow just Render. The long password is the lock.
4. Connect, Drivers: copy the `mongodb+srv://...` string, put the password in,
   and add `/caravan` before the `?` so the database is named.

**2. API (Render)**
1. New, Blueprint, pick the repo. Render reads `render.yaml` from PR A and
   creates the free web service `caravan-trips-api` from `backend/Dockerfile`.
2. Fill in the secret values it asks for (`MONGODB_URI`, and later
   `GEMINI_API_KEY` and `DEMO_ACCESS_CODE`).
3. Wait for the first deploy, then open
   `https://caravan-trips-api.onrender.com/health`. It should say `UP`.
   (If that name is taken, Render adds letters; then update `vercel.json`.)
4. Settings: copy the **Deploy Hook** URL and turn auto-deploy off (GitHub
   will call the hook after the tests pass).

**3. Web app (Vercel)**
1. Import the repo. Root directory `frontend`. Vercel reads
   `frontend/vercel.json` from PR A (build command, output folder, rewrites).
2. Environment variable `VITE_API_BASE_URL` = `/` (so sync is on and goes to
   the same address).
3. Deploy, open `https://caravan-trips.vercel.app` (or the name Vercel gives),
   add an expense, and check it appears in Atlas under `caravan.expenses`.

**4. GitHub**
1. Repo Settings, Secrets and variables, Actions: add
   `RENDER_DEPLOY_HOOK_URL` with the hook from step 2.4.

**5. Optional: the prototype**
- A second Vercel project with root directory `prototype`, so friends can
  click through the 10 screens without installing anything.

## Environment variables and secrets

| Name | Where | Example | Secret? |
| --- | --- | --- | --- |
| `MONGODB_URI` | Render | `mongodb+srv://caravan-api:...@.../caravan?retryWrites=true` | Yes |
| `CARAVAN_DEMO_ENABLED` | Render | `true` | No |
| `PORT` | Render | `8080` (tells Render which port the image listens on) | No |
| `AI_ENABLED` | Render, `.env` | `true` | No |
| `AI_PROVIDER` | Render, `.env` | `gemini` / `ollama` | No |
| `AI_CHAT_MODEL`, `AI_SMALL_MODEL` | Render, `.env` | from AI Studio / an Ollama tag | No |
| `AI_EMBED_MODEL`, `AI_EMBED_DIMENSIONS` | Render, `.env` | `gemini-embedding-001`, `768` | No |
| `GEMINI_API_KEY` | Render only | from AI Studio | Yes |
| `GROQ_API_KEY` | Render only, if used | from Groq | Yes |
| `OLLAMA_BASE_URL` | `.env` | `http://localhost:11434` (`http://host.docker.internal:11434` from Compose on a Mac) | No |
| `AI_DAILY_LIMIT` | Render, `.env` | `50` | No |
| `DEMO_ACCESS_CODE` | Render only | a word you share with friends | Yes |
| `VITE_API_BASE_URL` | Vercel | `/` | No, and never put a secret in a `VITE_` variable |
| `RENDER_DEPLOY_HOOK_URL` | GitHub Actions secret | from Render | Yes |

- Secrets never go in git. `.gitignore` already blocks `.env`; PR A adds a
  `.env.example` with every name and no real values.
- In `render.yaml`, secret values are marked `sync: false`, which means
  "ask a person in the dashboard", so the file in git holds names only.

## CI/CD: from a merge to a live app

```mermaid
flowchart LR
  PR[Pull request] --> CI[GitHub Actions: backend + frontend tests]
  PR --> PV[Vercel preview link for that PR]
  M[Merge to main] --> CI2[Same tests on main]
  CI2 -->|both jobs pass| DJ["deploy job: call RENDER_DEPLOY_HOOK_URL"]
  DJ --> RD[Render builds the Docker image and swaps it in]
  M --> VD[Vercel builds and publishes the web app]
```

- A new `deploy` job in `ci.yml` runs only on pushes to main, after the
  `backend` and `frontend` jobs pass, and calls the Render hook. A red build
  never reaches the hosted API.
- Vercel deploys main by itself and gives every PR a preview link, which is
  handy for friends to try a change before you merge.
- Render checks `/health` before it sends traffic to a new version, so a
  version that cannot reach Atlas never goes live.

## Local and hosted, side by side

| | On a laptop (Docker Compose) | Hosted |
| --- | --- | --- |
| Web app | nginx container, port 3000 | Vercel |
| API | `api` container, port 8080 | Render free |
| Database | today `mongo:8.0`; after PR B `mongodb/mongodb-atlas-local:8.0` | Atlas Free, MongoDB 8.0 |
| Vector search | `mongot` inside the atlas-local container | Atlas runs it |
| AI | Ollama on your machine | Gemini free tier |
| Data | anything, stays on your machine | demo trip and made-up data only |
| Sleeps? | no | API sleeps after 15 quiet minutes |
| Cost | 0 | 0 |

**Why `mongodb/mongodb-atlas-local`:** it is MongoDB's own image with
`mongod` and the search process in one container, already a one-node replica
set, with tags `8.0`, `8.3` and `9.0`. Using `8.0` locally matches Atlas Free
exactly, so the same `$vectorSearch` and index code runs in both places. It
replaces ADR-0019's plan of upgrading to Community 8.3 and running a separate
`mongot` container. (MongoDB's page calls the search process in its 8.x
images "local-dev"; that is fine for a laptop. We move the tag to 9.0 when
Atlas moves.)

## The order of PRs

Each PR ends with something that runs and is tested. You merge each one
yourself.

**PR A: Get ready to host (no AI yet)**
- `frontend/vercel.json`: build and output settings, `/api/*` forwarded to
  Render, and every other path to `index.html`.
- `render.yaml`: one free Docker web service, health check `/health`, env
  names with `sync: false` for secrets.
- Dockerfile listens on `$PORT` (default 8080). `.env.example`.
- `ci.yml`: the `deploy` job above.
- `docs/DEPLOYMENT.md`: the step-by-step above, kept up to date.
- Done when: you follow the steps, the Vercel address shows the demo trip,
  and an expense added there lands in Atlas.

**PR B: Search-ready MongoDB everywhere** (ADR-0019 phase 5a, changed)
- Compose uses `mongodb/mongodb-atlas-local:8.0`.
- On start, the API creates the `ai_chunks` vector index (768 numbers,
  filter on `tripId`) and one keyword search index, with PyMongo's
  `create_search_index`. That uses 2 of Atlas Free's 3 index slots.
- Done when: a test seeds one chunk and `$vectorSearch` finds it, locally and
  in CI.

**PR C: The AI foundation** (phase 5b)
- `caravan.ai` with settings, `get_model(role)` for `ollama`, `gemini`,
  `groq` and a fake model for tests, `embed(texts)`, versioned prompts,
  guards, the kill switch, the daily limit and the access code.
- Done when: with the fake model, "Ankit paid 1,200 for dinner for all four"
  becomes a checked `DraftExpense`; the same sentence works against Gemini
  with your key in a local, skipped-by-default test.

**PR D: The first AI feature: money questions and an expense from a sentence**
(phase 6a and 6b, reordered)
- `POST /api/trips/{tripId}/ai/chat` with a streamed answer, tools
  `get_balances`, `list_members` and `propose_expense`, the `ai_proposals`
  collection, and confirm or reject endpoints. Confirm saves through the
  existing expense service with an idempotency key.
- Why this first and not "ask the trip": today the backend stores trips,
  members and expenses only. Notes, itinerary days and bookings still live in
  the web app's seed file until the step 2 data model.
- Done when: "who still owes Vikas?" matches `/balances` exactly, and a
  sentence becomes a draft that is saved only after Confirm.

**PR E: The chat panel in the real web app**
- Bring the prototype's chat panel into `frontend/apps/web`, wired to the new
  endpoint: draft card, Confirm, the W10 "AI not answering" state, and a
  "waking up the server" message for Render's first slow request.
- Done when: on the Vercel address, a friend with the access code adds an
  expense by typing a sentence.

**PR F: First eval sets** (phase 7, small start)
- 20 expense sentences and 10 money questions from the demo trip. CI runs
  them with the fake model; a manual GitHub workflow can run them against
  Gemini with a key stored as a secret, so free quota is not spent on every PR.

**After the step 2 data model:** ingestion and "ask the trip" (phase 5c and
6a). On Render free there is no separate worker, so indexing runs inside the
API: right after a save (a FastAPI background task) plus a catch-up sweep on
every start, which also covers the time the API was asleep.

## Limits to watch, and what happens when you hit them

| Limit | What you would notice | What we do |
| --- | --- | --- |
| Render sleeps after 15 minutes | First request after a quiet spell takes about a minute | The web app's outbox already retries; the chat says "waking up the server" |
| Render 750 hours a month | All free services stop until next month | Keep one free service; don't add a second always-on one |
| Render 5 GB bandwidth | Free services suspended for the month | Fine for a demo; watch the dashboard |
| Atlas 0.5 GB | Writes fail | Our data is tiny; chunks for one trip are a few MB |
| Atlas 3 search indexes | Can't create a fourth | We plan for 2 |
| Atlas 30 days unused | Cluster pauses | Resume it in the Atlas page |
| Gemini free rate limits | The AI says it is busy | Daily limit per trip; Groq as a backup for chat |
| Vercel 100 GB | Hosting paused for 30 days | Very unlikely for us |

## Risks, said honestly

- **The hosted app is open to the internet.** There is no sign-in until
  roadmap phase 3, so anyone with the address can add expenses to the demo
  trip. That's acceptable for a demo; the AI is behind the access code, and
  the demo trip can be reset by re-seeding.
- **Gemini's free tier trains on what we send.** Only demo and made-up data
  goes there, and the chat says so.
- **Atlas is open to all addresses (`0.0.0.0/0`).** A long random password
  protects it; never share or commit the connection string.
- **Free plans change.** Each provider can change limits. The switch and the
  plain Docker image keep us free to move: Koyeb or another container host
  for the API, Cloudflare Pages or Netlify for the web app.
- **A request through the Vercel rewrite while Render is waking up** may time
  out once. The outbox retries; if streaming answers misbehave through the
  rewrite, the chat can call the Render address directly with CORS allowed
  for the Vercel address only.
- **Two embedding models.** Local and hosted databases each use their own
  model. Never copy `ai_chunks` from one to the other; re-index instead.

## Proposed changes to ADR-0019 (PR 4 is still open)

These are proposals for you and the friends to accept or reject:

1. **Local database:** use `mongodb/mongodb-atlas-local:8.0` in Compose
   instead of upgrading to Community 8.3 or 9.0 with a separate `mongot`.
   Same vector search code as Atlas Free.
2. **Hosted switch:** keep Ollama as the local default, but say the hosted
   demo runs with `AI_PROVIDER=gemini` on the free tier, demo data only. Drop
   Ollama Cloud from the list of free options (it has no free plan now).
3. **Worker on free hosting:** where there is no free background worker,
   index inside the API (background task plus catch-up on start), as section
   5 of ADR-0019 already allows for restarts.
4. **First feature:** money questions and "expense from a sentence" before
   "ask the trip", because that data is in the backend today.

## Open questions

1. Is Singapore or Mumbai offered for Atlas Free when you create it? Keep
   Atlas and Render close together.
2. Which free Gemini chat model to start with: Flash (smarter) or Flash-Lite
   (higher limits)? I suggest Flash-Lite for the first build and switching if
   the eval scores say so.
3. Do we want Groq set up as a backup from day one, or only when Gemini's
   limits bite?
4. Should the clickable prototype also go online as a second Vercel project?

## Sources (read 18 Dec 2026)

- Vercel, [Hobby plan](https://vercel.com/docs/plans/hobby), [Fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines), [Troubleshoot project collaboration](https://vercel.com/docs/deployments/troubleshoot-project-collaboration), [Reverse proxy with rewrites](https://vercel.com/kb/guide/vercel-reverse-proxy-rewrites-external)
- Render, [Deploy for free](https://render.com/docs/free), [Pricing](https://render.com/pricing)
- MongoDB, [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [Vector Search compatibility and limitations](https://www.mongodb.com/docs/vector-search/deployment/compatibility-limitations/), [mongodb-atlas-local image](https://hub.docker.com/r/mongodb/mongodb-atlas-local)
- Google, [Gemini API pricing](https://aistudio.google.com/docs/pricing), [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [Gemini Embedding announcement](https://developers.googleblog.com/gemini-embedding-available-gemini-api/)
- Groq, [Rate limits](https://console.groq.com/docs/rate-limits)
- Ollama, [Pricing](https://ollama.com/pricing)
- Pydantic AI, [Model providers](https://pydantic.dev/docs/ai/models/overview/)
