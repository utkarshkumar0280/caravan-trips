"""The line that stays open while you look at a trip (ADR-0011)."""

import asyncio
import random
from collections.abc import AsyncIterator
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent

from caravan.api.access import Access
from caravan.api.auth import SignedInAccount
from caravan.persistence.mongo import TRIPS
from caravan.services.access import TripDoor
from caravan.services.errors import TripNotFound
from caravan.services.live import EVERYTHING, Listener, LiveUpdates
from caravan.services.schemas import Wire

router = APIRouter(prefix="/api/trips/{trip_id}", tags=["live updates"])

LONGEST_SECONDS = 10 * 60
"""Then we hang up and the browser calls again. So someone who signed out elsewhere does
not stay on the line for days."""


class Bell(Wire):
    what: list[
        Literal[
            "everything",
            "trips",
            "expenses",
            "settlements",
            "plans",
            "bookings",
            "checklist",
            "comments",
            "checkIns",
        ]
    ]
    """What to ask for again. Never what changed, or who changed it."""


async def _listener(access: Access, request: Request) -> AsyncIterator[Listener]:
    """Before the first byte goes out, so that a "no" can still be a normal error."""
    live: LiveUpdates = request.app.state.live_updates
    with live.listen(access) as listener:
        yield listener


@router.get("/live", response_class=EventSourceResponse)
async def live(
    trip_id: str,
    request: Request,
    account: SignedInAccount,
    listener: Annotated[Listener, Depends(_listener)],
) -> AsyncIterator[ServerSentEvent]:
    """Rings when something in this trip changes. The event ``gone`` means: you are no longer in it."""
    door: TripDoor = request.app.state.trip_door
    # A little different for everybody, or they would all call back at the same moment.
    hang_up = asyncio.get_running_loop().time() + LONGEST_SECONDS * random.uniform(0.8, 1.2)
    # While the line was down, anything may have happened.
    yield ServerSentEvent(event="look", data=Bell.model_validate({"what": [EVERYTHING]}), retry=3000)
    while (left := hang_up - asyncio.get_running_loop().time()) > 0:
        try:
            what = await asyncio.wait_for(listener.next(), left)
        except TimeoutError:
            return
        if TRIPS in what or EVERYTHING in what:
            try:
                await door.open(trip_id, account)
            except TripNotFound:  # they were removed from the trip
                yield ServerSentEvent(event="gone", data={})
                return
        yield ServerSentEvent(event="look", data=Bell.model_validate({"what": what}))
