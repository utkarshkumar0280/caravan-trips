"""Check-ins and safety contacts over HTTP (ADR-0010).

A contact's code travels in the body, never in the address, so it stays out of server logs.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse

from caravan.api.access import Access
from caravan.api.auth import SignedInAccount, current_account
from caravan.api.expenses import CHANGED, RULES, BasedOn, ItemId, Key, created
from caravan.api.joining import GONE
from caravan.persistence.accounts import Account
from caravan.services.safety import CheckInService, ContactService
from caravan.services.safety_schemas import CheckInBody, CheckInResponse, LookingOutFor, SafetyPreview
from caravan.services.schemas import LookAtInviteRequest

router = APIRouter(tags=["safety"])
IN_TRIP = "/api/trips/{trip_id}/check-ins"


def _check_ins(request: Request) -> CheckInService:
    service: CheckInService = request.app.state.check_in_service
    return service


def _contacts(request: Request) -> ContactService:
    service: ContactService = request.app.state.contact_service
    return service


@router.get(IN_TRIP, response_model_exclude_none=True)
async def list_check_ins(access: Access, request: Request) -> list[CheckInResponse]:
    """Only your own."""
    return await _check_ins(request).list_for_trip(access)


@router.post(IN_TRIP, status_code=201, response_model=CheckInResponse, responses=RULES)
async def add_check_in(
    access: Access, body: CheckInBody, request: Request, idempotency_key: Key
) -> JSONResponse:
    check_in, replayed = await _check_ins(request).add(access, idempotency_key, body)
    return created(check_in, f"/api/trips/{access.trip.id}/check-ins/{check_in.id}", replayed=replayed)


@router.delete(IN_TRIP + "/{item_id}", status_code=204, responses=CHANGED)
async def delete_check_in(
    access: Access, item_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    await _check_ins(request).delete(access, item_id, idempotency_key, based_on_version)
    return Response(status_code=204)


@router.put(IN_TRIP + "/{item_id}/ok", response_model_exclude_none=True)
async def say_ok(access: Access, item_id: ItemId, request: Request) -> CheckInResponse:
    """ "I'm OK". Safe to send again. People who were told that you are missing hear that you are fine."""
    return await _check_ins(request).say_ok(access, item_id)


@router.post("/api/safety/look", response_model_exclude_none=True, responses=GONE)
async def look_at_safety_link(
    body: LookAtInviteRequest,
    request: Request,
    account: Annotated[Account | None, Depends(current_account)],
) -> SafetyPreview:
    """Who asks you to look out for them. Works before signing in, and changes nothing."""
    return await _contacts(request).look(body.code, account)


@router.post("/api/safety/yes", response_model_exclude_none=True, responses=GONE)
async def say_yes(body: LookAtInviteRequest, account: SignedInAccount, request: Request) -> SafetyPreview:
    """Agree to get an email when they miss a check-in. Safe to send twice."""
    return await _contacts(request).say_yes(body.code, account)


@router.post("/api/safety/stop", status_code=204)
async def stop(body: LookAtInviteRequest, account: SignedInAccount, request: Request) -> Response:
    """No more alerts about this person. They are told."""
    await _contacts(request).stop(body.code, account)
    return Response(status_code=204)


@router.get("/api/safety", response_model_exclude_none=True)
async def looking_out_for(account: SignedInAccount, request: Request) -> list[LookingOutFor]:
    """Everyone you said yes to, while their trip lasts."""
    return await _contacts(request).mine(account)
