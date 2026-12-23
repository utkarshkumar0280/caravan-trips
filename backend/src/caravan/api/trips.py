"""Creating and reading trips, and who owes whom, over HTTP."""

from typing import Annotated

from fastapi import APIRouter, Header, Request, Response

from caravan.api.access import Access
from caravan.api.auth import SignedInAccount
from caravan.services.schemas import (
    AgreeRequest,
    BalancesResponse,
    CreateTripRequest,
    PersonalDto,
    SetAgreementRequest,
    TripResponse,
)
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


@router.put(
    "/{trip_id}/agreement",
    response_model_exclude_none=True,
    responses={
        403: {"description": "Only an admin can do this"},
        409: {"description": "It changed"},
    },
)
async def set_agreement(access: Access, body: SetAgreementRequest, request: Request) -> TripResponse:
    """Write or change the money agreement. Everyone else is asked to agree again."""
    return await trip_service(request).set_agreement(access, body.terms, body.based_on_version)


@router.post(
    "/{trip_id}/agreement/agree",
    response_model_exclude_none=True,
    responses={409: {"description": "It changed since you read it"}},
)
async def agree(access: Access, body: AgreeRequest, request: Request) -> TripResponse:
    """Tick "I agree", for yourself only."""
    return await trip_service(request).agree(access, body.version)


@router.put("/{trip_id}/my-setup", response_model_exclude_none=True)
async def save_my_setup(
    access: Access, account: SignedInAccount, body: PersonalDto, request: Request
) -> TripResponse:
    """Your style, daily budget, check-in time and safety contacts. Only you can see them."""
    return await trip_service(request).save_setup(access, account, body)
