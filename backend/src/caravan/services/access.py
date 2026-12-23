"""The one door to a trip (ADR-0017, ADR-0020).

Everything about a trip needs a ``TripAccess``, and only ``TripDoor.open`` makes
one. So no code can read a trip without someone first asking "who is this,
and are they in it?". The AI tools and live updates will use the same door.
"""

from dataclasses import dataclass

from caravan.persistence.accounts import Account
from caravan.persistence.documents import MemberDocument, TripDocument
from caravan.persistence.mongo import TripRepository
from caravan.services.errors import NotSignedIn, TripNotFound


@dataclass(frozen=True, slots=True)
class TripAccess:
    """Someone who may look at this trip. ``member`` is ``None`` for a visitor to the demo."""

    trip: TripDocument
    member: MemberDocument | None

    @property
    def member_id(self) -> str | None:
        return self.member.id if self.member else None


class TripDoor:
    def __init__(self, trips: TripRepository, demo_trip_id: str | None) -> None:
        self._trips = trips
        self._demo_trip_id = demo_trip_id

    async def open(self, trip_id: str, account: Account | None) -> TripAccess:
        """Let a member in, let anyone into the demo, and turn everyone else away.

        A stranger gets the same "no such trip" as for a trip that does not
        exist. "You may not see it" would tell them that it does.
        """
        is_demo = self._demo_trip_id is not None and trip_id == self._demo_trip_id
        if account is None and not is_demo:
            raise NotSignedIn
        trip = await self._trips.find_by_id(trip_id)
        if trip is None:
            raise TripNotFound(trip_id)
        member = trip.member_for(account.id) if account else None
        if member is None and not is_demo:
            raise TripNotFound(trip_id)
        return TripAccess(trip, member)
