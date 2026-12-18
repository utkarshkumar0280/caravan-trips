"""Builds the FastAPI app.

Run it with ``uv run uvicorn caravan.api.app:create_app --factory --port 8080``.
Interactive API docs are then at http://localhost:8080/docs, written for us
by FastAPI from the Pydantic models.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from caravan.api import errors, expenses, trips
from caravan.api.demo import seed_if_missing
from caravan.api.settings import Settings
from caravan.persistence.mongo import (
    ExpenseRepository,
    TripRepository,
    connect,
    database_of,
    ensure_indexes,
)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        # Runs once at start: connect, make sure indexes exist, load the demo trip.
        client = connect(settings.mongodb_uri)
        db = database_of(client)
        trip_repo, expense_repo = TripRepository(db), ExpenseRepository(db)
        await ensure_indexes(db)
        await seed_if_missing(trip_repo, settings.caravan_demo_enabled)
        app.state.db = db
        app.state.trip_service = trips.TripService(trip_repo, expense_repo)
        app.state.expense_service = expenses.ExpenseService(trip_repo, expense_repo)
        yield
        await client.close()

    app = FastAPI(title="Caravan Trips API", version="0.2.0", lifespan=lifespan)
    errors.install(app)
    app.include_router(trips.router)
    app.include_router(expenses.router)

    @app.get("/health", tags=["health"])
    async def health(request: Request) -> JSONResponse:
        """UP when the API can reach MongoDB. Docker Compose and uptime checks call this."""
        try:
            await request.app.state.db.command("ping")
        except Exception:
            return JSONResponse({"status": "DOWN"}, status_code=503)
        return JSONResponse({"status": "UP"})

    return app
