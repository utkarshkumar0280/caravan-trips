"""Builds the FastAPI app.

Run it with ``uv run uvicorn caravan.api.app:create_app --factory --port 8080``.
Interactive API docs are then at http://localhost:8080/docs, written for us
by FastAPI from the Pydantic models.
"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from mcp.server.transport_security import TransportSecuritySettings
from starlette.routing import Route

from caravan.ai.desk import Books
from caravan.ai.models import model_for, search_model_for
from caravan.ai.search import Meanings
from caravan.ai.settings import AiSettings
from caravan.api import (
    ask,
    assistant_keys,
    auth,
    contract,
    crew,
    errors,
    expenses,
    joining,
    live,
    planning,
    safety,
    trips,
)
from caravan.api.demo import DEMO_TRIP_ID, seed_if_missing
from caravan.api.mcp import PATH, AssistantDoor
from caravan.api.origin import check_origin
from caravan.api.settings import Settings
from caravan.mcp.server import Library, make_server
from caravan.persistence.accounts import (
    AccountRepository,
    SessionRepository,
    SignInLinkRepository,
    ThrottleRepository,
    ensure_account_indexes,
)
from caravan.persistence.changes import ChangeFeed
from caravan.persistence.check_ins import CheckInRepository, ensure_check_in_indexes
from caravan.persistence.jobs import JobRepository, ensure_job_indexes
from caravan.persistence.keys import AssistantKeyRepository, ensure_key_indexes
from caravan.persistence.meanings import MeaningRepository, ensure_meaning_indexes
from caravan.persistence.migrations import migrate
from caravan.persistence.mongo import (
    IN_A_TRIP,
    TRIPS,
    BookingRepository,
    ChecklistRepository,
    CommentRepository,
    ExpenseRepository,
    PlanRepository,
    SettlementRepository,
    TripRepository,
    connect,
    database_of,
    ensure_indexes,
)
from caravan.persistence.validators import ensure_validators
from caravan.services.access import TripDoor
from caravan.services.accounts import AccountService
from caravan.services.assistant_keys import AssistantKeyService
from caravan.services.clockwork import Clockwork
from caravan.services.expenses import ExpenseService
from caravan.services.joining import JoinService
from caravan.services.live import LiveUpdates
from caravan.services.mail import Mail
from caravan.services.planning import BookingService, ChecklistService, CommentService, PlanService
from caravan.services.safety import CheckInService, ContactService
from caravan.services.settlements import SettlementService
from caravan.services.trips import TripService
from caravan.telemetry import WatchRequests, switch_on

VERSION = "0.12.0"


def create_app(settings: Settings | None = None, mail: Mail | None = None) -> FastAPI:
    """``mail`` lets a test read the emails instead of sending them."""
    settings = settings or Settings()
    switch_on(collector=settings.otel_exporter_otlp_endpoint, as_json=settings.is_https, version=VERSION)

    mcp_server = make_server(lambda: Library(app.state.trip_door, app.state.books))
    mcp_server.streamable_http_app(
        # Nothing to remember between two calls, so any copy of the API can answer the next one.
        stateless_http=True,
        json_response=True,
        # Our own door checks who comes in (AssistantDoor). Behind a proxy the host has another name.
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )
    assistants = mcp_server.session_manager

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        # Runs once at start: connect, update old data, make sure the database's own
        # checks and indexes are there, load the demo trip.
        client = connect(settings.mongodb_uri)
        db = database_of(client)
        trip_repo, expense_repo = TripRepository(db), ExpenseRepository(db)
        settlement_repo = SettlementRepository(db)
        await migrate(db)
        await ensure_validators(db)
        await ensure_indexes(db)
        await ensure_account_indexes(db)
        await ensure_check_in_indexes(db)
        await ensure_job_indexes(db)
        await ensure_meaning_indexes(db)
        await ensure_key_indexes(db)
        await seed_if_missing(trip_repo, settings.caravan_demo_enabled)
        app.state.db = db
        app.state.trip_service = TripService(trip_repo, expense_repo, settlement_repo)
        app.state.join_service = JoinService(trip_repo)
        app.state.trip_door = TripDoor(trip_repo, DEMO_TRIP_ID if settings.caravan_demo_enabled else None)
        app.state.expense_service = ExpenseService(expense_repo)
        app.state.settlement_service = SettlementService(settlement_repo)
        booking_repo = BookingRepository(db)
        postman = mail or settings.mail()
        plan_repo, account_repo = PlanRepository(db), AccountRepository(db)
        app.state.plan_service = PlanService(plan_repo)
        app.state.booking_service = BookingService(booking_repo)
        app.state.checklist_service = ChecklistService(ChecklistRepository(db))
        app.state.comment_service = CommentService(CommentRepository(db), booking_repo, expense_repo)
        app.state.throttles = ThrottleRepository(db)
        search_model = search_model_for(ai)
        app.state.ai_meanings = Meanings(search_model, MeaningRepository(db)) if search_model else None
        app.state.books = Books(
            app.state.trip_service,
            app.state.expense_service,
            app.state.plan_service,
            app.state.booking_service,
            app.state.checklist_service,
            app.state.comment_service,
            app.state.ai_meanings,
        )
        app.state.assistant_keys = AssistantKeyService(
            AssistantKeyRepository(db), account_repo, app.state.throttles
        )
        app.state.account_service = AccountService(
            account_repo,
            SignInLinkRepository(db),
            SessionRepository(db),
            ThrottleRepository(db),
            mail=postman,
            web_url=settings.caravan_web_url,
        )
        check_in_repo, job_repo = CheckInRepository(db), JobRepository(db)
        app.state.check_in_service = CheckInService(check_in_repo, job_repo)
        app.state.contact_service = ContactService(trip_repo, account_repo, job_repo)
        app.state.clockwork = Clockwork(
            check_in_repo,
            job_repo,
            trip_repo,
            account_repo,
            plan_repo,
            booking_repo,
            mail=postman,
            web_url=settings.caravan_web_url,
        )
        app.state.live_updates = LiveUpdates(ChangeFeed(db, [TRIPS, *IN_A_TRIP]))
        # What goes on by itself, next to answering people.
        background = [asyncio.create_task(app.state.live_updates.run_forever())]
        if settings.caravan_clock_seconds > 0:
            ticking = app.state.clockwork.run_forever(settings.caravan_clock_seconds)
            background.append(asyncio.create_task(ticking))
        async with assistants.run():
            yield
        for task in background:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        await client.close()

    app = FastAPI(
        title="Caravan Trips API",
        version=VERSION,
        lifespan=lifespan,
        # FastAPI's own tracing writes down whole addresses, with whatever someone typed in
        # them, and the words of exceptions. Ours writes down less (``caravan.telemetry``).
        telemetry={"tracing": False, "metrics": False, "logs": False, "auto_configure": False},
        dependencies=[Depends(check_origin)],  # every route, so a new one cannot forget it
    )
    app.state.settings = settings
    app.state.ai_settings = ai = AiSettings()
    app.state.ai_model = model_for(ai)
    app.add_middleware(WatchRequests)
    errors.install(app)
    contract.install(app)
    app.include_router(auth.router)
    app.include_router(trips.router)
    app.include_router(expenses.router)
    app.include_router(planning.router)
    app.include_router(safety.router)
    app.include_router(crew.router)
    app.include_router(live.router)
    app.include_router(ask.router)
    app.include_router(assistant_keys.router)
    app.router.routes.append(Route(PATH, AssistantDoor(assistants)))
    app.include_router(joining.router)

    @app.get("/health", tags=["health"])
    async def health(request: Request) -> JSONResponse:
        """UP when the API can reach MongoDB. Docker Compose and uptime checks call this."""
        try:
            await request.app.state.db.command("ping")
        except Exception:
            return JSONResponse({"status": "DOWN"}, status_code=503)
        return JSONResponse({"status": "UP"})

    return app
