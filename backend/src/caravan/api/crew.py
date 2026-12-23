"""Who is in the trip, over HTTP (ADR-0020). Every change here needs an admin; anyone else gets 403."""

from typing import Annotated

from fastapi import APIRouter, Path, Request

from caravan.api.access import Access
from caravan.api.trips import trip_service
from caravan.services.schemas import InviteRequest, TripResponse

router = APIRouter(
    prefix="/api/trips/{trip_id}",
    tags=["crew"],
    responses={
        403: {"description": "Only an admin can do this"},
        422: {"description": "A crew rule is broken"},
    },
)

MemberId = Annotated[str, Path(max_length=100)]


@router.post("/invites", status_code=201, response_model_exclude_none=True)
async def invite(access: Access, body: InviteRequest, request: Request) -> TripResponse:
    """Ask someone along. They always join as crew."""
    return await trip_service(request).invite(access, body.name)


@router.delete("/invites/{invite_id}", response_model_exclude_none=True)
async def cancel_invite(access: Access, invite_id: MemberId, request: Request) -> TripResponse:
    return await trip_service(request).cancel_invite(access, invite_id)


@router.put("/members/{member_id}/admin", response_model_exclude_none=True)
async def make_admin(access: Access, member_id: MemberId, request: Request) -> TripResponse:
    return await trip_service(request).make_admin(access, member_id)


@router.delete("/members/{member_id}/admin", response_model_exclude_none=True)
async def remove_admin(access: Access, member_id: MemberId, request: Request) -> TripResponse:
    """Take admin away from someone, or step down yourself. The last admin cannot."""
    return await trip_service(request).remove_admin(access, member_id)


@router.delete("/members/{member_id}", response_model_exclude_none=True)
async def remove_member(access: Access, member_id: MemberId, request: Request) -> TripResponse:
    return await trip_service(request).remove_member(access, member_id)


@router.post("/members/{member_id}/add-back", response_model_exclude_none=True)
async def add_back(access: Access, member_id: MemberId, request: Request) -> TripResponse:
    """Bring a removed person back, as crew."""
    return await trip_service(request).add_back(access, member_id)
