# Architecture decision records

An ADR is a one-page note that says what we decided, why, and what would make
us change our mind. They come from "Caravan Trips: Founding architecture
(Step 1)" and the review of it. Each one says where the code lives.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-money-as-integer-minor-units.md) | Money as whole minor units, exact FX rates | Proposed, built |
| [0002](0002-store-the-split-rule-and-the-shares.md) | Store the split rule and the computed shares | Proposed, built |
| [0003](0003-local-first-with-an-outbox.md) | Local-first web app with an outbox and idempotency keys | Proposed, built |
| [0004](0004-java-21-and-spring-boot-4.md) | Java 21 and Spring Boot 4, a modular monolith | Superseded by 0018 |
| [0005](0005-react-vite-pwa.md) | Keep the React and Vite web app, as a PWA | Proposed, built |
| [0018](0018-python-3-13-and-fastapi.md) | Python 3.13 and FastAPI, a modular monolith | Proposed, built |
| [0020](0020-trip-roles-admin-and-crew.md) | Trip roles: admin and crew, like a WhatsApp group | Proposed, built in the web app |
| [0021](0021-solo-and-group-trips-share-one-model.md) | Solo and group trips share one trip model | Proposed, prototype in the web app |
| [0019](0019-ai-integration-rag-tools-local-model.md) | How AI works: a local model, RAG for words, tools for numbers, proposals a person confirms | Proposed, not built |

"Proposed, built" means the code in this repo follows the ADR but the ADR
still needs Utkarsh's sign-off. If it changes, the code changes with it.
"Proposed, not built" means it is a plan for the team to discuss; no code
follows it yet.

Numbers 0006 to 0017 are kept for the other ADRs proposed in the founding
architecture, so the new backend ADR is 0018.
