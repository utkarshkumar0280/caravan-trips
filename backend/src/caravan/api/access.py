"""``Access`` in a route's arguments means "checked: this person may see this trip"."""

from typing import Annotated

from fastapi import Depends, Request

from caravan.api.auth import current_account
from caravan.persistence.accounts import Account
from caravan.services.access import TripAccess, TripDoor


async def trip_access(
    trip_id: str, request: Request, account: Annotated[Account | None, Depends(current_account)]
) -> TripAccess:
    door: TripDoor = request.app.state.trip_door
    return await door.open(trip_id, account)


Access = Annotated[TripAccess, Depends(trip_access)]
