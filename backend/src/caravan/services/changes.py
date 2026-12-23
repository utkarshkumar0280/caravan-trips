"""Changing a trip safely when several people press buttons at once.

Think of one notebook with a page number on it. You read page 7, decide, and
write "this changes page 7". If someone turned the page meanwhile, your change is
refused. You read page 8 and check **every** rule again, including whether you
are still allowed to do this.

A change is a small function from "the trip now" to "the trip after". It raises
an error when a rule says no, and returns the same trip when there is nothing to do.
"""

import asyncio
import random
from collections.abc import Callable

from caravan.domain import roles
from caravan.persistence.documents import TripDocument
from caravan.persistence.mongo import TripRepository
from caravan.services.access import TripAccess
from caravan.services.errors import NotAllowed, TripIsBusy, TripNotFound
from caravan.services.schemas import TripResponse

MAX_PEOPLE = 50
"""Members and open invites together. Far above a real group, and it keeps the trip document small."""

ATTEMPTS = 12

type Change = Callable[[TripDocument, str], TripDocument]


class TripChanges:
    def __init__(self, trips: TripRepository) -> None:
        self._trips = trips

    async def save(self, trip: TripDocument, change: Callable[[TripDocument], TripDocument]) -> TripDocument:
        for attempt in range(ATTEMPTS):
            if attempt:
                await asyncio.sleep(random.uniform(0, 0.02 * attempt))
                latest = await self._trips.find_by_id(trip.id)
                if latest is None:
                    raise TripNotFound(trip.id)
                trip = latest
            after = change(trip)
            if after is trip or await self._trips.save(after):
                return after
        raise TripIsBusy

    async def as_member(self, access: TripAccess, change: Change) -> TripResponse:
        """For what anyone in the trip may do, for themselves."""
        actor = access.member_id
        if actor is None:
            raise NotAllowed("The demo trip is only for looking around.")

        def checked(trip: TripDocument) -> TripDocument:
            if actor in trip.removed:
                raise TripNotFound(trip.id)
            return change(trip, actor)

        return TripResponse.of(await self.save(access.trip, checked), actor)

    async def as_admin(self, access: TripAccess, change: Change) -> TripResponse:
        actor = access.member_id

        def checked(trip: TripDocument) -> TripDocument:
            if actor is not None and actor in trip.removed:
                raise TripNotFound(trip.id)
            if actor is None or not roles.can_add_members(trip.roles, actor):
                raise NotAllowed(f"Ask an admin of this trip: {admin_names(trip)}.")
            return change(trip, actor)

        return TripResponse.of(await self.save(access.trip, checked), actor)


def admin_names(trip: TripDocument) -> str:
    return ", ".join(m.name for m in trip.members if m.role == "admin" and not m.removed)


def people_in(trip: TripDocument) -> int:
    return sum(not m.removed for m in trip.members) + len(trip.invites)
