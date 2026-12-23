# ADR-0015: One number follows a request everywhere, and nothing private is written down

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Changes the plan in the founding architecture: one container on your laptop instead of
  five, and no monitoring service online yet.
- Builds on: [ADR-0009](0009-free-hosting.md) (free hosting),
  [ADR-0010](0010-jobs-and-check-in-alerts.md) (the emails)
- Code: `backend/src/caravan/telemetry.py`, `infra/compose/watch.yml`,
  `infra/grafana/`, `frontend/apps/web/src/api/client.ts`

## Context
"It says something went wrong." Which request was it? Was it our code, MongoDB or the mail
service? Without notes, you guess. With too many notes, you have a list of where
people travel, what they spend and who their mother is.

## Decision

### Like you are ten
You send a parcel. It gets a number. At every stop someone writes down the number
and the time. When it is late, you look up the number and see at which stop it
got stuck. Nobody has to open the parcel to know where it is.

### Three kinds of notes, one number
| Note | What it is | It answers |
| --- | --- | --- |
| **Trace** | The path of one request: each step, and how long it took | Where did it get stuck? |
| **Metric** | A number over time | Is it slower than yesterday? |
| **Log** | A sentence | What happened? |

The number is the **trace id**. Your browser makes it up for every request. The API, each
question to MongoDB, and an email that goes out a minute later all write it down. When
our side breaks, the person sees "The code is 4bf92f35". That is the start of
the number, and it is in the log.

### The rules
1. **Write down what is on the list. Never "everything, except".** If you leave out what you
   know is private, you forget one thing. So a request's note holds the method, the
   **kind** of address (`/api/trips/{trip_id}`), the answer's number and the time.
   Nothing else.
2. **A question to MongoDB is named, not quoted.** "find plans", never what was searched for.
3. **An exception is noted by its kind.** MongoDB's "duplicate key" error quotes the email it
   found twice. So its words stay out of traces, and are cleaned before they are printed.
4. **A safety net under it.** Every printed line goes through a cleaner that removes emails,
   passwords in addresses and long codes. It is there for what other people's
   libraries say, not an excuse to be careless.
5. **A test walks a whole trip and looks for leaks.** Signing in, a friend who joins, money, a
   booking code and an alarm. Then it searches every note for the names, emails, links,
   codes and amounts. It found one while we built this: FastAPI has tracing of its own, and
   it wrote down whole addresses with whatever was typed in them. It is off now.
6. **No news is not news.** The clock looks every 15 seconds. It leaves a trace only when it
   found something to do.

### On your laptop
One more file starts Grafana next to the app, with a page called **Caravan Trips**:

```bash
docker compose -f infra/compose/docker-compose.yml -f infra/compose/watch.yml up --build
```

Then open http://localhost:3001. Without that file nothing is sent anywhere.

### Online
Render shows the log, one line of JSON for each thing that happened, with the number in it.
That is enough to find a code that somebody sends you. Traces and numbers can go to a free
Grafana Cloud account later. That takes two settings and no code: we use
**OpenTelemetry**, which nearly every monitoring tool understands.

## Why not
- **A paid tool, like Datadog or New Relic.** Good, and not free for long.
- **Prometheus, Loki, Tempo, a collector and Grafana as five containers.** That is how a company runs
  them. For learning, one box with all five inside teaches the same.
- **FastAPI's own tracing, or the ready-made package.** Less code for us. But they decide
  what is written down, and that is the one thing we want to decide ourselves.
- **Only logs.** You can read what happened, but not where the time went.

## What we gave up
- About 290 lines of our own, where a package would be ten.
- Online there are no graphs yet.
- A log line says "GET /api/trips/{trip_id}", not which trip. To help one person, we need
  the code from their screen. That is on purpose.

## What would change it
Real users who write "it is slow sometimes". Then the free Grafana Cloud account pays for
the ten minutes it takes to set up.
