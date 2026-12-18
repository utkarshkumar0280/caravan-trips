# Caravan Trips

Caravan Trips is a group trip planner: friends plan the itinerary, split
expenses and settle up in one place, even with no signal in the mountains.
It is a learning project built to show full-stack skills, so the decisions
behind it are written down in [docs/adr](docs/adr).

The demo trip is a week in Himachal Pradesh, 21 to 28 December 2026.

## What is in the repo

| Folder | What it is |
| --- | --- |
| `frontend/apps/web` | React 19 + Vite + TypeScript web app, installable as a PWA, works offline |
| `backend` | Python 3.13 + FastAPI API, packages `caravan.domain`, `caravan.persistence`, `caravan.api` |
| `test-vectors` | JSON examples of the money maths that both Python and TypeScript tests must pass |
| `infra/compose` | Docker Compose file that runs MongoDB, the API and the web app together |
| `docs/adr` | Architecture decision records |
| `prototype` | Clickable React prototype of the AI chat for the web app (fake data, see its README) |

## Run it locally

You need Docker. For the pieces on their own you also need
[uv](https://docs.astral.sh/uv/) (it installs Python 3.13 for you) and
Node 22 with pnpm (`corepack enable` sets pnpm up).

### Everything in Docker

```bash
docker compose -f infra/compose/docker-compose.yml up --build
```

Then open http://localhost:3000. The API is on http://localhost:8080, for
example http://localhost:8080/api/trips/himalayan-2026/balances.

### The pieces on their own

```bash
# 1. MongoDB only
docker compose -f infra/compose/docker-compose.yml up mongo

# 2. The API (another terminal)
cd backend
uv sync
uv run uvicorn caravan.api.app:create_app --factory --reload --port 8080

# 3. The web app (another terminal)
cd frontend
pnpm install
VITE_API_BASE_URL=/ pnpm dev
```

Open http://localhost:5173. The API's own docs are at
http://localhost:8080/docs. Vite forwards `/api` to the API on port 8080.
Leave out `VITE_API_BASE_URL` to run the web app with no server at all; it
keeps everything on the device.

The web app opens signed out, on the Get started page. Press **Get started**
and it asks whether you are planning a solo trip or a group trip.

- **A group trip:** press **Continue as** one of the four friends to explore
  the demo trip. This is a pretend sign-in that lasts while the tab is open;
  the menu at the top right switches person or signs out.
- **A solo trip:** press **Open the solo demo** to explore a pretend solo trip
  to Rishikesh: safety check-ins, a budget for one, arrival plans and people to
  meet. Its data lives in memory and resets when you reload. See
  [docs/SOLO_AND_GROUP_TRAVEL.md](docs/SOLO_AND_GROUP_TRAVEL.md) for why.

Real accounts come with onboarding.

### Try the API

```bash
curl -X POST localhost:8080/api/trips/himalayan-2026/expenses \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: my-first-expense' \
  -d '{"description":"Flight","category":"travel","date":"2026-12-21",
       "status":"paid","paidBy":"utkarsh",
       "amount":{"amountMinor":3340000,"currency":"INR"},
       "split":{"mode":"equal","participants":["utkarsh","ankit","aiiyan"]}}'
```

Run it twice: the second answer has `Idempotent-Replayed: true` and nothing
is saved twice. ₹33,400 split three ways gives one person the extra paisa.

## Tests

```bash
cd backend && uv run pytest && uv run ruff check . && uv run mypy   # pytest needs Docker, for Testcontainers
cd frontend && pnpm test && pnpm typecheck && pnpm build
```

## Private booking details

PNRs and confirmation codes never go in git. Copy
`frontend/apps/web/src/data/private.local.example.json` to
`private.local.json` next to it; that file is in `.gitignore`.
