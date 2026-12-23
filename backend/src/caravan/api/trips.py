"""Creating and reading trips, and who owes whom, over HTTP."""

from typing import Annotated

from fastapi import APIRouter, Header, Request, Response

from caravan.api.access import Access
from caravan.api.auth import SignedInAccount
from caravan.services.schemas import BalancesResponse, CreateTripRequest, TripResponse
from caravan.services.trips import TripService

router = APIRouter(prefix="/api/trips", tags=["trips"])


def trip_service(request: Request) -> TripService:
    service: TripService = request.app.state.trip_service
    return service


@router.get("", response_model_exclude_none=True)
async def my_trips(account: SignedInAccount, request: Request) -> list[TripResponse]:
    """Every trip you are in, the soonest first."""
    return await trip_service(request).mine(account)


@router.post("", status_code=201, response_model_exclude_none=True)
async def create_trip(
    account: SignedInAccount,
    body: CreateTripRequest,
    request: Request,
    response: Response,
    idempotency_key: Annotated[str, Header(alias="Idempotency-Key", min_length=8, max_length=100)],
) -> TripResponse:
    """Start a trip. You become its first admin. Send the same ``Idempotency-Key`` on a retry."""
    result = await trip_service(request).create(account, idempotency_key, body)
    response.headers["Location"] = f"/api/trips/{result.trip.id}"
    response.headers["Idempotent-Replayed"] = "true" if result.replayed else "false"
    return result.trip


@router.get("/{trip_id}", response_model_exclude_none=True)
async def get_trip(access: Access, request: Request) -> TripResponse:
    return trip_service(request).get(access)


@router.get("/{trip_id}/balances")
async def get_balances(access: Access, request: Request) -> BalancesResponse:
    return await trip_service(request).balances(access)
