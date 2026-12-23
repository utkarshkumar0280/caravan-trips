# Architecture decision records

An ADR is a one-page note that says what we decided, why, and what would make
us change our mind. They come from "Caravan Trips: Founding architecture
(Step 1)" and the review of it. Each one says where the code lives.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-money-as-integer-minor-units.md) | Money as whole minor units, exact FX rates | Accepted, built |
| [0002](0002-store-the-split-rule-and-the-shares.md) | Store the split rule and the computed shares | Accepted, built |
| [0003](0003-local-first-with-an-outbox.md) | Local-first web app with an outbox and idempotency keys | Accepted, built |
| [0004](0004-java-21-and-spring-boot-4.md) | Java 21 and Spring Boot 4, a modular monolith | Superseded by 0018 |
| [0005](0005-react-vite-pwa.md) | Keep the React and Vite web app, as a PWA | Accepted, built |
| [0006](0006-the-api-writes-its-own-contract.md) | The API writes its own contract, and the web app's types come from it | Accepted, built |
| [0007](0007-mongodb-for-a-money-app.md) | MongoDB, with the protections we add ourselves | Accepted, built |
| [0008](0008-identity-and-sign-in.md) | Our own emailed links and session cookies, not a login server | Accepted, built |
| [0009](0009-free-hosting.md) | Where it runs for free: Cloudflare, Render, Atlas and Brevo | Accepted, built, not deployed yet |
| [0010](0010-jobs-and-check-in-alerts.md) | A clock and a list of emails in MongoDB send the check-in alerts | Proposed, built |
| [0011](0011-live-updates.md) | Live updates: the server rings a bell, and the app looks again | Proposed, built |
| [0014](0014-mcp-server.md) | Your own assistant can read your trips, with a key you can take back | Proposed, built |
| [0015](0015-monitoring.md) | One number follows a request everywhere, and nothing private is written down | Proposed, built |
| [0017](0017-one-trip-never-sees-another.md) | One trip can never see another | Accepted, built |
| [0018](0018-python-3-13-and-fastapi.md) | Python 3.13 and FastAPI, a modular monolith | Accepted, built |
| [0020](0020-trip-roles-admin-and-crew.md) | Trip roles: admin and crew, like a WhatsApp group | Accepted, built |
| [0019](0019-ai-integration-rag-tools-local-model.md) | How AI works: a local model, RAG for words, tools for numbers, proposals a person confirms | Accepted, built |
| [0021](0021-solo-and-group-trips-share-one-model.md) | Solo and group trips share one trip model ("a solo trip is a group of one") | Accepted, built |
| [0022](0022-sign-in-with-a-single-use-emailed-link.md) | Sign in with a single-use emailed link, no passwords | Accepted, built |
| [0023](0023-onboarding-forks-on-solo-or-group.md) | Onboarding forks on solo or group; the money agreement is part of creating a group trip | Accepted, built |
| [0024](0024-friends-join-with-a-link.md) | Friends join a trip with a link | Accepted, built |
| [0025](0025-changes-never-overwrite-each-other.md) | Changes never overwrite each other in silence | Accepted, built |
| [0026](0026-one-collection-per-kind.md) | Plans, bookings, checklists and comments each get their own collection | Proposed, built |

"Accepted" means Utkarsh signed it off, by merging the PR that added it or on
Dec 18 2026 for the first ones. "Accepted, built" means the code in
this repo follows it; if the ADR changes, the code changes with it.
"Accepted, not built" means it is the agreed plan, but no code follows it yet.
"Proposed" means a plan for the team to discuss, not yet signed off.

The missing numbers from 0006 to 0017 are kept for the other ADRs proposed in
the founding architecture. Each file is written in the step that builds it.

What gets built next, in which order, and what each step waits on is in
[the build plan](../BUILD_PLAN.md).
