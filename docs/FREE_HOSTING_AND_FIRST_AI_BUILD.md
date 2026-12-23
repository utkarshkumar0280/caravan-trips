# Caravan Trips: free hosting and the first AI build

- Written: 18 Dec 2026, for Utkarsh and the friends building Caravan Trips.
- Updated: 23 Dec 2026. The web app goes on **Cloudflare** instead of Vercel,
  because Utkarsh asked for it, and emails go out over **Brevo**.
- Status: a plan. Nothing here is signed up for or deployed yet. Utkarsh
  creates every account and signs up himself.
- Builds on: [ADR-0018](adr/0018-python-3-13-and-fastapi.md) (Python and
  FastAPI), ADR-0019 (how AI works), and
  [the Python backend roadmap](PYTHON_BACKEND_ROADMAP.md).
- Free plans change often. Every limit below was read on the provider's own
  page on 18 Dec 2026, and Cloudflare's, Render's and Brevo's again on 23 Dec.
  Check again before you rely on a number.

## The plan in one paragraph

Put the app online with free services: **Cloudflare** serves the React web app
and passes `/api` on, **Render** runs the Python API from our Dockerfile,
**MongoDB Atlas Free** holds the data, and **Brevo** sends the sign-in emails.
Cloudflare and Render both watch GitHub and publish when `main` changes. For AI, add **one switch** (`AI_PROVIDER`): on a laptop
it stays `ollama` (free, private, ADR-0019's default), and on the hosted app
it is `gemini`, Google's free tier, because Render's free machine (512 MB) is
far too small to run a model. The first AI feature is **money questions and
"add an expense from a sentence"**, because that data is already in the
backend. "Ask the trip" (RAG over notes and bookings) comes right after the
step 2 data model puts notes and bookings in MongoDB. Total cost: 0.

## Explained like you are ten

Think of the app as a small shop.

- **Cloudflare is the shop window, with a doorman.** The window shows the web
  pages to anyone who walks past, and it never sleeps. When you ask for
  something from the back room, the doorman (a tiny program called a Worker)
  carries your question there and brings the answer back.
- **Render is the shopkeeper in the back room.** It does the real work (the
  Python API). On the free plan the shopkeeper naps after 15 quiet minutes,
  and the first customer after a nap waits about a minute while they wake up.
- **Atlas is the shop's notebook.** It remembers every trip and expense,
  even while the shopkeeper naps.
- **Brevo is the postman.** It takes our sign-in letters to people's inboxes.
- **GitHub is the delivery van.** When we merge a change, the van brings the
  new version to the window and the back room by itself.
- **Gemini is a helper we phone.** Our laptops have a helper living inside
  (Ollama), but the free back room has no space for one, so the hosted shop
  phones Google's free helper instead. One switch says which helper to use.

## What goes where

```mermaid
flowchart LR
  U[Browser or phone] --> C["Cloudflare (free)<br/>React web app + a small Worker<br/>caravan-trips.YOUR-NAME.workers.dev"]
  C -->|"/api/* passed on by the Worker"| R["Render (free)<br/>FastAPI in our Docker image"]
  C -.->|"a timer, every 5 minutes (step 8)"| R
  R --> A[("MongoDB Atlas Free<br/>accounts, trips, expenses,<br/>later ai_chunks + vector index")]
  R -->|"HTTPS, not SMTP"| B["Brevo (free)<br/>sign-in emails"]
  R -->|"AI_PROVIDER=gemini"| G["Gemini API free tier<br/>chat + embeddings"]
  GH["GitHub: merge to main"] -->|CI passes| R
  GH --> C
```

| Piece | Where it runs | Free plan |
| --- | --- | --- |
| Web app (`frontend/`) and the `/api` Worker | Cloudflare Workers, Free plan | Yes |
| Sign-in emails | Brevo, Free plan | Yes |
| Clickable prototype (`prototype/`), optional | A second Cloudflare Worker | Yes |
| Python API (`backend/`) | Render, free web service, Docker | Yes |
| Database | MongoDB Atlas, Free cluster | Yes |
| AI model on the hosted app | Gemini API free tier | Yes |
| AI model on laptops | Ollama, as today | Yes |
| Tests and deploy trigger | GitHub Actions (public repo) | Yes |

**Why the Worker passes `/api` on:** the web app already calls `/api/...` on its
own address (nginx does this in Docker). The browser thinks it is talking to one
site. That matters for sign-in: our session cookie is only ever sent to the site
that set it, and browsers block cookies from other sites more and more. With one
address it simply works, and we need no CORS setup.

**Why Python stays on Render:** Cloudflare runs containers only on its paid plan.
It can run Python in a Worker, but only packages made for it, and its pages
don't mention PyMongo, our database driver. Moving there would mean rewriting
the whole database layer to save nothing.

**Three things that would have gone wrong, found while checking:**

1. **Email.** Render's free plan blocks ports 25, 465 and 587, the ones all
   normal email uses. Our code sends email that way, so sign-in would have
   failed online while working perfectly on a laptop. Fix: send through Brevo
   over HTTPS.
2. **Who is asking?** We slow down anyone who asks for too many links, by
   address. Behind a Worker every request seems to come from Cloudflare. Fix:
   the Worker adds the real address and a shared secret, and the API believes
   the address only when the secret is right. Nobody can fake it by calling
   Render directly.
3. **Database rights.** From step 7 the API puts rules inside the database when it
   starts. "Read and write" may not be enough for that, so the database user
   also gets "administer this database", for this one database only.

## Today's free plans and their limits

| Service | What we get free | Limits that matter to us |
| --- | --- | --- |
| **Cloudflare Workers Free** | The web app's files, "free and unlimited"; a free `*.workers.dev` address with HTTPS; 5 timers | 100,000 Worker requests a day (only `/api` calls count), 10 ms of computing each. Waiting for Render does not count as computing. Over the limit, `/api` stops until midnight UTC. |
| **Brevo Free** | 300 emails a day, sent over HTTPS or SMTP. "No credit card" | With no domain of our own, we send from a Gmail address you own. Brevo then changes the visible sender to one of its own, so the letter may land in spam. A domain of your own fixes that later. |
| **Render free web service** | One Docker web service, free `*.onrender.com` address, HTTPS | 512 MB RAM. Sleeps after 15 minutes with no traffic; waking takes about a minute. 750 free hours a month per workspace (one service running all month uses about 744). 5 GB outbound bandwidth and 500 build minutes a month. No free background workers or cron jobs. Files on disk are lost on every restart. **Outgoing email ports 25, 465 and 587 are blocked.** |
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
  per trip (`AI_DAILY_LIMIT`, start at 50 messages), and sign-in: only people in
  the trip can ask. The demo access code from the first plan is not needed.
- **When the limit is hit or Gemini is down,** the chat shows the "AI not
  answering" state from prototype screen W10. The rest of the app keeps
  working.

## The accounts Utkarsh makes (he signs up himself)

Nothing here is done for you. Each sign-up is yours, and so is accepting each
service's terms. If one asks for a card, stop and we pick another option.

1. **MongoDB Atlas.** A project `caravan-trips` with one Free cluster. Pick
   Singapore if the free option offers it, because Render is there too.
2. **Brevo.** Add yourself as a sender, with an email address you can open,
   and confirm it. Then make an API key.
3. **Render.** Sign in with GitHub and give it access to `caravan-trips` only.
4. **Cloudflare.** The free plan is enough. It asks you to pick a name for your
   `workers.dev` address.
5. **Google AI Studio**, later, for step 12. An API key for a new project.

## Step by step: getting online

Do these after the hosting PR is merged. It adds `docs/DEPLOYMENT.md`, with these
steps in more detail.

**1. Database (Atlas)**
1. Create the Free cluster.
2. Database Access: add a user `caravan-api` with a long random password, and
   two rights on the database `caravan` only: `readWrite` and `dbAdmin`.
3. Network Access: allow `0.0.0.0/0`. Render's free plan has no fixed outgoing
   address, so we cannot allow just Render. The long password is the lock.
4. Connect, Drivers: copy the `mongodb+srv://...` string, put the password in,
   and add `/caravan` before the `?` so the database is named.

**2. API (Render)**
1. New, Blueprint, pick the repo. Render reads `render.yaml` and asks for the
   secret values. Leave `CARAVAN_WEB_URL` for later if you don't know it yet.
2. When it is up, open its address with `/health` at the end. It should say `UP`.

**3. Web app (Cloudflare)**
1. Workers, import the repo. Root directory `frontend`.
2. Set `API_ORIGIN` to Render's address, and `CARAVAN_PROXY_SECRET` to the same
   long random text you gave Render.
3. Copy the `workers.dev` address into Render as `CARAVAN_WEB_URL`. The links in
   the emails point there.

**4. Try it**
- Sign in with your own email, make a trip, and open its invite on your phone.

## Environment variables and secrets

| Name | Where | Example | Secret? |
| --- | --- | --- | --- |
| `MONGODB_URI` | Render | `mongodb+srv://caravan-api:...@.../caravan?retryWrites=true` | Yes |
| `CARAVAN_WEB_URL` | Render | your `https://….workers.dev` address | No |
| `BREVO_API_KEY` | Render | from Brevo | Yes |
| `MAIL_FROM` | Render | `Caravan Trips <you@…>`, the sender you confirmed | No, but it is your email address, so it stays out of the repo |
| `CARAVAN_PROXY_SECRET` | Render and Cloudflare, the same in both | long random text | Yes |
| `API_ORIGIN` | Cloudflare | Render's address | No |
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
| `VITE_API_BASE_URL` | Cloudflare, at build time | `/` | No, and never put a secret in a `VITE_` variable |

- Secrets never go in git. `.gitignore` already blocks `.env`; PR A adds a
  `.env.example` with every name and no real values.
- In `render.yaml`, secret values are marked `sync: false`, which means
  "ask a person in the dashboard", so the file in git holds names only.

## CI/CD: from a merge to a live app

```mermaid
flowchart LR
  PR[Pull request] --> CI[GitHub: tests, and the whole app started in Docker]
  M[Merge to main] --> CI2[Same checks on main]
  CI2 -->|all pass| RD[Render builds the Docker image and swaps it in]
  M --> CD[Cloudflare builds and publishes the web app]
```

- Render waits for the checks (`autoDeployTrigger: checksPass`), so a red build
  never reaches the hosted API. No deploy key has to live in GitHub.
- Cloudflare publishes `main` by itself.
- Render checks `/health` before it sends traffic to a new version, so a
  version that cannot reach Atlas never goes live.

## Local and hosted, side by side

| | On a laptop (Docker Compose) | Hosted |
| --- | --- | --- |
| Web app | nginx container, port 3000 | Cloudflare |
| Email | Mailpit, a pretend inbox | Brevo, real inboxes |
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
- The Worker that serves the web app and passes `/api` on, with its tests.
- `render.yaml`: one free Docker web service in Singapore, health check
  `/health`, names only for the secrets (`sync: false`).
- Email over HTTPS through Brevo. The API believes the real address of a visitor
  only from our own Worker.
- `docs/DEPLOYMENT.md`: the step-by-step above, kept up to date.
- Done when: you follow the steps, sign in at your `workers.dev` address with a
  real email, and the trip you make lands in Atlas.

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
  guards, the kill switch and the daily limit.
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
- Done when: on the hosted address, a friend in the trip adds an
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
| Cloudflare 100,000 requests a day | `/api` stops until midnight UTC; the pages still open | Very unlikely for us |
| Brevo 300 emails a day | Sign-in says "we could not send the email" | Fine for friends; people stay signed in for 30 days |

## Risks, said honestly

- **The hosted app is open to the internet.** Trips need sign-in, and a stranger
  sees none of them. The demo trip stays on each visitor's own device, so nobody
  can write on a page that everyone sees.
- **Gemini's free tier trains on what we send.** Only demo and made-up data
  goes there, and the chat says so.
- **Atlas is open to all addresses (`0.0.0.0/0`).** A long random password
  protects it; never share or commit the connection string.
- **Free plans change.** Each provider can change limits. The switch and the
  plain Docker image keep us free to move: Koyeb or another container host
  for the API, Vercel or Netlify for the web app.
- **The first request after a nap takes about a minute.** The Worker waits for
  it; Cloudflare sets no time limit on waiting. The step 8 timer makes naps rare.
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
4. Should the clickable prototype also go online as a second Worker?

## Sources (read 18 Dec 2026)

- Cloudflare, read 23 Dec, [Static assets: billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Limits](https://developers.cloudflare.com/workers/platform/limits/), [Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- Brevo, read 23 Dec, [Free plan](https://www.brevo.com/free-smtp-server/), [Sending from a Gmail address](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders)
- Render, read again 23 Dec, [Blocked email ports](https://render.com/articles/can-i-send-email-over-smtp-from-render), [Sleeping](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts), [Deploy for free](https://render.com/docs/free), [Pricing](https://render.com/pricing)
- MongoDB, [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [Vector Search compatibility and limitations](https://www.mongodb.com/docs/vector-search/deployment/compatibility-limitations/), [mongodb-atlas-local image](https://hub.docker.com/r/mongodb/mongodb-atlas-local)
- Google, [Gemini API pricing](https://aistudio.google.com/docs/pricing), [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [Gemini Embedding announcement](https://developers.googleblog.com/gemini-embedding-available-gemini-api/)
- Groq, [Rate limits](https://console.groq.com/docs/rate-limits)
- Ollama, [Pricing](https://ollama.com/pricing)
- Pydantic AI, [Model providers](https://pydantic.dev/docs/ai/models/overview/)
