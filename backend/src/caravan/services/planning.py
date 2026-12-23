"""Plans, bookings, checklists and comments: the rules that are special to each (ADR-0026).

What they share, like retries and two people changing one thing, is in ``items.py``.
"""

import datetime as dt
import uuid
from collections.abc import Callable
from dataclasses import replace
from typing import Any

from pydantic import BaseModel

from caravan.domain.errors import DomainError
from caravan.domain.roles import is_admin
from caravan.persistence.items import ItemRepository, TripItem
from caravan.persistence.mongo import (
    BookingRepository,
    ChecklistRepository,
    CommentRepository,
    ExpenseRepository,
    PlanRepository,
)
from caravan.persistence.plan_documents import (
    BookingDocument,
    ChecklistDocument,
    CommentDocument,
    PlanDocument,
)
from caravan.services.access import TripAccess
from caravan.services.errors import ItemNotFound, NotAllowed
from caravan.services.expenses import require_member
from caravan.services.fingerprint import simple_fingerprint
from caravan.services.items import ItemService, member_of, now_millis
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
)

type Clock = Callable[[], dt.datetime]


class PlanningService[T: TripItem, R: BaseModel](ItemService[T]):
    """Adding, listing and deleting, for the four kinds that are nearly the same."""

    def __init__(
        self,
        items: ItemRepository[T],
        make: Callable[..., T],
        show: Callable[[T], R],
        clock: Clock = now_millis,
    ) -> None:
        super().__init__(items, show, clock)
        self._make = make
        self._to_response = show

    async def list_for_trip(self, access: TripAccess) -> list[R]:
        return [self._to_response(item) for item in await self._list(access)]

    async def delete(self, access: TripAccess, item_id: str, key: str, based_on: int) -> None:
        await self._delete(access, item_id, key, based_on)

    async def _add(
        self, access: TripAccess, key: str, request: BaseModel, fields: dict[str, Any]
    ) -> tuple[R, bool]:
        who = member_of(access)
        request_hash = simple_fingerprint(request)

        def build() -> T:
            return self._make(
                id=str(uuid.uuid4()),
                trip_id=access.trip.id,
                idempotency_key=key,
                request_hash=request_hash,
                created_at=self._clock(),
                added_by=who,
                **fields,
            )

        item, replayed = await self._create(access, key, request_hash, build)
        return self._to_response(item), replayed

    async def _put(
        self, access: TripAccess, item_id: str, key: str, based_on: int, fields: dict[str, Any]
    ) -> R:
        changed = await self._change(
            access, item_id, key, based_on, lambda item: replace(item, deleted=False, **fields)
        )
        return self._to_response(changed)

    async def _touch(self, access: TripAccess, item: T, update: dict[str, Any]) -> R:
        touched = await self._items.touch(access.trip.id, item.id, update)
        if touched is None:
            raise ItemNotFound
        return self._to_response(touched)


class PlanService(PlanningService[PlanDocument, PlanResponse]):
    """Anyone in the trip may change any plan. It is everybody's trip."""

    def __init__(self, plans: PlanRepository) -> None:
        super().__init__(plans, PlanDocument, PlanResponse.of)

    async def add(self, access: TripAccess, key: str, request: PlanBody) -> tuple[PlanResponse, bool]:
        return await self._add(access, key, request, _typed(request))

    async def change(
        self, access: TripAccess, item_id: str, key: str, request: ChangePlanRequest
    ) -> PlanResponse:
        return await self._put(access, item_id, key, request.based_on_version, _typed(request))


class BookingService(PlanningService[BookingDocument, BookingResponse]):
    def __init__(self, bookings: BookingRepository) -> None:
        super().__init__(bookings, BookingDocument, BookingResponse.of)

    async def add(self, access: TripAccess, key: str, request: BookingBody) -> tuple[BookingResponse, bool]:
        return await self._add(access, key, request, self._checked(access, request))

    async def change(
        self, access: TripAccess, item_id: str, key: str, request: ChangeBookingRequest
    ) -> BookingResponse:
        return await self._put(access, item_id, key, request.based_on_version, self._checked(access, request))

    @staticmethod
    def _checked(access: TripAccess, request: BookingBody) -> dict[str, Any]:
        for member_id in request.who:
            require_member(access.trip, member_id)
        starts = (request.date, request.time or "00:00")
        ends = (request.end_date or request.date, request.end_time or "23:59")
        if ends < starts:
            raise DomainError("A booking cannot end before it starts")
        return _typed(request) | {"who": tuple(dict.fromkeys(request.who))}


class ChecklistService(PlanningService[ChecklistDocument, ChecklistResponse]):
    def __init__(self, checklist: ChecklistRepository) -> None:
        super().__init__(checklist, ChecklistDocument, ChecklistResponse.of)

    async def add(
        self, access: TripAccess, key: str, request: ChecklistBody
    ) -> tuple[ChecklistResponse, bool]:
        return await self._add(access, key, request, self._checked(access, request))

    async def change(
        self, access: TripAccess, item_id: str, key: str, request: ChangeChecklistRequest
    ) -> ChecklistResponse:
        return await self._put(access, item_id, key, request.based_on_version, self._checked(access, request))

    async def tick(self, access: TripAccess, item_id: str, *, done: bool) -> ChecklistResponse:
        """Tick it, or take the tick away. It names no version: two people ticking at once both
        get what they want, in whichever order they arrive."""
        me = member_of(access)
        item = await self._find(access, item_id)
        if done:
            return await self._touch(access, item, {"$set": {f"ticks.{me}": self._clock()}})
        if item.per_person:
            return await self._touch(access, item, {"$unset": {f"ticks.{me}": ""}})
        return await self._touch(access, item, {"$set": {"ticks": {}}})

    @staticmethod
    def _checked(access: TripAccess, request: ChecklistBody) -> dict[str, Any]:
        if request.assignee is not None:
            require_member(access.trip, request.assignee)
            if request.per_person:
                raise DomainError("Something everybody does themselves is not one person's job")
        return _typed(request)


class CommentService(PlanningService[CommentDocument, CommentResponse]):
    """Only you can edit your words. You and the admins can delete them, like in a WhatsApp group."""

    def __init__(
        self, comments: CommentRepository, bookings: BookingRepository, expenses: ExpenseRepository
    ) -> None:
        super().__init__(comments, CommentDocument, CommentResponse.of)
        self._bookings = bookings
        self._expenses = expenses

    async def list_for_trip(self, access: TripAccess) -> list[CommentResponse]:
        """Without the ones about an expense that somebody keeps to themselves."""
        hidden = {
            e.id
            for e in await self._expenses.find_by_trip(access.trip.id)
            if e.private and e.added_by != access.member_id
        }
        return [
            self._to_response(c)
            for c in await self._list(access)
            if c.about != "expense" or c.about_id not in hidden
        ]

    async def add(self, access: TripAccess, key: str, request: CommentBody) -> tuple[CommentResponse, bool]:
        member_of(access)
        fields = {
            "about": request.about,
            "about_id": await self._what_it_is_about(access, request),
            "text": request.text.strip(),
        }
        return await self._add(access, key, request, fields)

    async def change(
        self, access: TripAccess, item_id: str, key: str, request: ChangeCommentRequest
    ) -> CommentResponse:
        return await self._put(access, item_id, key, request.based_on_version, {"text": request.text.strip()})

    async def react(self, access: TripAccess, item_id: str, request: ReactionRequest) -> CommentResponse:
        me = member_of(access)
        item = await self._find(access, item_id)
        how = "$addToSet" if request.on else "$pull"
        return await self._touch(access, item, {how: {f"reactions.{request.emoji}": me}})

    def _check_may_change(self, access: TripAccess, item: CommentDocument, *, deleting: bool) -> None:
        if item.added_by == access.member_id:
            return
        if not deleting:
            raise NotAllowed("Only the person who wrote a comment can change it.")
        if not is_admin(access.trip.roles, access.member_id):
            raise NotAllowed("Only the person who wrote a comment, or an admin, can delete it.")

    async def _what_it_is_about(self, access: TripAccess, request: CommentBody) -> str | None:
        """The real id. A phone with no signal may still know a new expense by its key only."""
        trip_id, about_id = access.trip.id, request.about_id
        if request.about == "trip":
            return None
        if about_id is None:
            raise DomainError(f"Say which {request.about} the comment is about")
        if request.about == "day":
            try:
                return dt.date.fromisoformat(about_id).isoformat()
            except ValueError:
                raise DomainError(f"{about_id} is not a date") from None
        if request.about == "booking":
            booking = await self._bookings.find(trip_id, about_id)
            if booking is None:
                raise ItemNotFound
            return booking.id
        expense = await self._expenses.find(trip_id, about_id)
        if expense is None or (expense.private and expense.added_by != access.member_id):
            raise ItemNotFound
        return expense.id


def _typed(request: BaseModel) -> dict[str, Any]:
    """What the person typed, without the spaces around it."""
    fields = request.model_dump(exclude={"based_on_version"})
    return {name: value.strip() if isinstance(value, str) else value for name, value in fields.items()}
