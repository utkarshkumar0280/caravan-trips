"""Plans, bookings, checklists and comments over HTTP. All four work the same way as expenses:
a key makes a retry safe, and a change names the version it was based on (ADR-0025)."""

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

from caravan.api.access import Access
from caravan.api.expenses import CHANGED, RULES, BasedOn, ItemId, Key, created
from caravan.services.plan_schemas import (
    BookingBody,
    BookingResponse,
    ChangeBookingRequest,
    ChangeChecklistRequest,
    ChangeCommentRequest,
    ChangePlanRequest,
    ChecklistBody,
    ChecklistResponse,
    CommentBody,
    CommentResponse,
    PlanBody,
    PlanResponse,
    ReactionRequest,
    TickRequest,
)
from caravan.services.planning import BookingService, ChecklistService, CommentService, PlanService

router = APIRouter(prefix="/api/trips/{trip_id}", tags=["plan"])


def _plans(request: Request) -> PlanService:
    service: PlanService = request.app.state.plan_service
    return service


def _bookings(request: Request) -> BookingService:
    service: BookingService = request.app.state.booking_service
    return service


def _checklist(request: Request) -> ChecklistService:
    service: ChecklistService = request.app.state.checklist_service
    return service


def _comments(request: Request) -> CommentService:
    service: CommentService = request.app.state.comment_service
    return service


@router.get("/plans", response_model_exclude_none=True)
async def list_plans(access: Access, request: Request) -> list[PlanResponse]:
    return await _plans(request).list_for_trip(access)


@router.post("/plans", status_code=201, response_model=PlanResponse, responses=RULES)
async def add_plan(access: Access, body: PlanBody, request: Request, idempotency_key: Key) -> JSONResponse:
    plan, replayed = await _plans(request).add(access, idempotency_key, body)
    return created(plan, f"/api/trips/{access.trip.id}/plans/{plan.id}", replayed=replayed)


@router.put("/plans/{item_id}", response_model_exclude_none=True, responses=RULES | CHANGED)
async def change_plan(
    access: Access, item_id: ItemId, body: ChangePlanRequest, request: Request, idempotency_key: Key
) -> PlanResponse:
    return await _plans(request).change(access, item_id, idempotency_key, body)


@router.delete("/plans/{item_id}", status_code=204, responses=CHANGED)
async def delete_plan(
    access: Access, item_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    await _plans(request).delete(access, item_id, idempotency_key, based_on_version)
    return Response(status_code=204)


@router.get("/bookings", response_model_exclude_none=True)
async def list_bookings(access: Access, request: Request) -> list[BookingResponse]:
    return await _bookings(request).list_for_trip(access)


@router.post("/bookings", status_code=201, response_model=BookingResponse, responses=RULES)
async def add_booking(
    access: Access, body: BookingBody, request: Request, idempotency_key: Key
) -> JSONResponse:
    booking, replayed = await _bookings(request).add(access, idempotency_key, body)
    return created(booking, f"/api/trips/{access.trip.id}/bookings/{booking.id}", replayed=replayed)


@router.put("/bookings/{item_id}", response_model_exclude_none=True, responses=RULES | CHANGED)
async def change_booking(
    access: Access, item_id: ItemId, body: ChangeBookingRequest, request: Request, idempotency_key: Key
) -> BookingResponse:
    return await _bookings(request).change(access, item_id, idempotency_key, body)


@router.delete("/bookings/{item_id}", status_code=204, responses=CHANGED)
async def delete_booking(
    access: Access, item_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    await _bookings(request).delete(access, item_id, idempotency_key, based_on_version)
    return Response(status_code=204)


@router.get("/checklist", response_model_exclude_none=True)
async def list_checklist(access: Access, request: Request) -> list[ChecklistResponse]:
    return await _checklist(request).list_for_trip(access)


@router.post("/checklist", status_code=201, response_model=ChecklistResponse, responses=RULES)
async def add_checklist_item(
    access: Access, body: ChecklistBody, request: Request, idempotency_key: Key
) -> JSONResponse:
    item, replayed = await _checklist(request).add(access, idempotency_key, body)
    return created(item, f"/api/trips/{access.trip.id}/checklist/{item.id}", replayed=replayed)


@router.put("/checklist/{item_id}", response_model_exclude_none=True, responses=RULES | CHANGED)
async def change_checklist_item(
    access: Access, item_id: ItemId, body: ChangeChecklistRequest, request: Request, idempotency_key: Key
) -> ChecklistResponse:
    return await _checklist(request).change(access, item_id, idempotency_key, body)


@router.delete("/checklist/{item_id}", status_code=204, responses=CHANGED)
async def delete_checklist_item(
    access: Access, item_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    await _checklist(request).delete(access, item_id, idempotency_key, based_on_version)
    return Response(status_code=204)


@router.put("/checklist/{item_id}/tick", response_model_exclude_none=True)
async def tick(access: Access, item_id: ItemId, body: TickRequest, request: Request) -> ChecklistResponse:
    """Always your own tick. Safe to send again, and it never clashes, so it needs no key or version."""
    return await _checklist(request).tick(access, item_id, done=body.done)


@router.get("/comments", response_model_exclude_none=True)
async def list_comments(access: Access, request: Request) -> list[CommentResponse]:
    return await _comments(request).list_for_trip(access)


@router.post("/comments", status_code=201, response_model=CommentResponse, responses=RULES)
async def add_comment(
    access: Access, body: CommentBody, request: Request, idempotency_key: Key
) -> JSONResponse:
    comment, replayed = await _comments(request).add(access, idempotency_key, body)
    return created(comment, f"/api/trips/{access.trip.id}/comments/{comment.id}", replayed=replayed)


@router.put("/comments/{item_id}", response_model_exclude_none=True, responses=RULES | CHANGED)
async def change_comment(
    access: Access, item_id: ItemId, body: ChangeCommentRequest, request: Request, idempotency_key: Key
) -> CommentResponse:
    """Only the person who wrote it."""
    return await _comments(request).change(access, item_id, idempotency_key, body)


@router.delete("/comments/{item_id}", status_code=204, responses=CHANGED)
async def delete_comment(
    access: Access, item_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    """The person who wrote it, or an admin."""
    await _comments(request).delete(access, item_id, idempotency_key, based_on_version)
    return Response(status_code=204)


@router.put("/comments/{item_id}/reaction", response_model_exclude_none=True)
async def react(access: Access, item_id: ItemId, body: ReactionRequest, request: Request) -> CommentResponse:
    """Add or take back your own reaction. Safe to send again."""
    return await _comments(request).react(access, item_id, body)
