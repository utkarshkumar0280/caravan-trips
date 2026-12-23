"""Joining a trip with a link, over HTTP (ADR-0024).

The code travels in the body, never in the address, so it does not end up in
server logs.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request

from caravan.api.access import Access
from caravan.api.auth import SignedInAccount, current_account
from caravan.persistence.accounts import Account
from caravan.services.joining import JoinService
from caravan.services.schemas import InvitePreview, JoinRequest, LookAtInviteRequest, TripResponse

router = APIRouter(tags=["joining"])

ADMIN_ONLY: dict[int | str, dict[str, Any]] = {403: {"description": "Only an admin can do this"}}
GONE: dict[int | str, dict[str, Any]] = {410: {"description": "The link is wrong, old or stopped"}}


def _service(request: Request) -> JoinService:
    service: JoinService = request.app.state.join_service
    return service


@router.post("/api/trips/{trip_id}/join-link", response_model_exclude_none=True, responses=ADMIN_ONLY)
async def new_join_link(access: Access, request: Request) -> TripResponse:
    """Make a new link to share. The old one stops working."""
    return await _service(request).new_link(access)


@router.delete("/api/trips/{trip_id}/join-link", response_model_exclude_none=True, responses=ADMIN_ONLY)
async def stop_join_link(access: Access, request: Request) -> TripResponse:
    return await _service(request).stop_link(access)


@router.post("/api/join/look", response_model_exclude_none=True, responses=GONE)
async def look_at_invite(
    body: LookAtInviteRequest,
    request: Request,
    account: Annotated[Account | None, Depends(current_account)],
) -> InvitePreview:
    """Which trip a link is for. Works before signing in, and changes nothing."""
    return await _service(request).look(body.code, account)


@router.post("/api/join", response_model_exclude_none=True, responses=GONE)
async def join_trip(account: SignedInAccount, body: JoinRequest, request: Request) -> TripResponse:
    """Join as crew. Safe to send twice."""
    return await _service(request).join(account, body.code, body.invite_id)
