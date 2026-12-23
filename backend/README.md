# Caravan Trips API (Python)

Python 3.13 + FastAPI + Pydantic + MongoDB (PyMongo's async client), managed
with [uv](https://docs.astral.sh/uv/). Why Python: see
[ADR-0018](../docs/adr/0018-python-3-13-and-fastapi.md).

```
src/caravan/
  domain/        money, splits, settle-up. Plain Python, no web or database code
  persistence/   MongoDB documents, indexes and repositories
  api/           FastAPI routes, request and response shapes, error handling
tests/
  domain/        unit tests and the shared golden vectors in ../test-vectors
  api/           the real app against a real MongoDB in Docker (Testcontainers)
```

Imports only go one way, `domain <- persistence <- api`. `tests/test_layers.py`
fails if one goes the other way, so the future `caravan.ai` package can reuse
the money rules without pulling in FastAPI.

## Commands

```bash
uv sync                                   # install Python 3.13 deps into .venv
uv run pytest                             # all tests (Docker must be running)
uv run pytest tests/domain                # just the maths, no Docker needed
uv run ruff check . && uv run ruff format --check .
uv run mypy                               # strict type check
uv run uvicorn caravan.api.app:create_app --factory --reload --port 8080
```

With the server running, http://localhost:8080/docs shows every endpoint and
lets you try it in the browser.

Set `MONGODB_URI_FOR_TESTS` to use a MongoDB you already have running instead
of starting one in Docker for the API tests.

## If every trip request fails with `KeyError: 'id'`

Your MongoDB still holds trips written by the old Java backend (they carry
`_class: com.caravantrips...` and key members by `_id`, where the Python code
expects `id`). The Python app only seeds its demo trip when no trip exists, so
it never replaces them. Utkarsh hit this between Dec 18 and 21 2026. Fix it like this:

```bash
# 1. Keep a copy of the old data, just in case
docker compose -f ../infra/compose/docker-compose.yml exec -T mongo \
  mongodump --db caravan --archive > old-caravan-data.archive
# 2. Drop the old database
docker compose -f ../infra/compose/docker-compose.yml exec mongo \
  mongosh caravan --eval 'db.dropDatabase()'
# 3. Restart the API; it seeds its own demo trip
```
