"""Adding, changing and deleting things inside a trip, safely (ADR-0003, ADR-0025).

Two different accidents are handled here, and it helps to keep them apart:

1. **The same request twice.** A phone sends "add dinner", loses signal before the
   answer, and sends it again. The key tells us it is the same request.
2. **Two people, one expense.** You both open the dinner at version 3. Ankit
   saves, so it becomes version 4. Your save says "I was looking at 3", and we
   answer 409 with Ankit's version. Nothing is overwritten in silence.
"""

from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, datetime

from pydantic import BaseModel

from caravan.persistence.items import (
    REMEMBERED_KEYS,
    DuplicateIdempotencyKey,
    ItemRepository,
    TripItem,
)
from caravan.services.access import TripAccess
from caravan.services.errors import IdempotencyKeyReused, ItemChanged, ItemNotFound, NotAllowed


def now_millis() -> datetime:
    # MongoDB keeps milliseconds. Trim here so the first answer and a replay match exactly.
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


class ItemService[T: TripItem]:
    """The part that is the same for every kind of item. ``show`` turns one into its JSON shape."""

    def __init__(
        self, items: ItemRepository[T], show: Callable[[T], BaseModel], clock: Callable[[], datetime]
    ) -> None:
        self._items = items
        self._show = show
        self._clock = clock

    def _may_see(self, access: TripAccess, item: T) -> bool:
        """An item someone may not see is treated exactly like one that does not exist."""
        return True

    def _check_may_change(self, access: TripAccess, item: T, *, deleting: bool) -> None:
        """Raise ``NotAllowed`` here when not everyone in the trip may change every item."""

    async def _list(self, access: TripAccess) -> list[T]:
        return [i for i in await self._items.find_by_trip(access.trip.id) if self._may_see(access, i)]

    async def _create(
        self, access: TripAccess, key: str, request_hash: str, build: Callable[[], T]
    ) -> tuple[T, bool]:
        """The new item, or the earlier one and ``True`` when this request came in before."""
        # A phone that lost signal will send the same request again.
        earlier = await self._items.find_by_key(access.trip.id, key)
        if earlier is None:
            try:
                return await self._items.insert(build()), False
            except DuplicateIdempotencyKey:
                # Two copies of the same request arrived at once and the other one won.
                # The unique index stopped the duplicate; answer with the winner.
                earlier = await self._items.find_by_key(access.trip.id, key)
                if earlier is None:
                    raise
        if earlier.request_hash != request_hash or not self._may_see(access, earlier):
            raise IdempotencyKeyReused
        return earlier, True

    async def _change(
        self,
        access: TripAccess,
        item_id: str,
        key: str,
        based_on: int,
        edit: Callable[[T], T],
        *,
        deleting: bool = False,
    ) -> T:
        """Save ``edit``, if ``based_on`` is still the newest version.

        Changing a deleted item brings it back. That can only be done on purpose:
        the caller has to name the version that deleted it, and only the 409 tells them.
        """
        actor = member_of(access)
        item = await self._find(access, item_id)
        if key in item.change_keys:
            return item  # a retry of a change we already have
        # Before the version: "keep mine or theirs?" is no question for someone who may do neither.
        self._check_may_change(access, item, deleting=deleting)
        if item.version != based_on:
            raise self._changed(item)
        after = replace(
            edit(item),
            changed_by=actor,
            changed_at=self._clock(),
            change_keys=(*item.change_keys, key)[-REMEMBERED_KEYS:],
        )
        if await self._items.save(after):
            return replace(after, version=after.version + 1)
        # Someone saved in the instant between our reading and our writing.
        latest = await self._find(access, item_id)
        if key in latest.change_keys:
            return latest
        raise self._changed(latest)

    async def _delete(self, access: TripAccess, item_id: str, key: str, based_on: int) -> None:
        """Hide it. Deleting twice is fine: it is gone either way."""
        item = await self._find(access, item_id)
        if item.deleted:
            member_of(access)
            return
        await self._change(access, item_id, key, based_on, lambda i: replace(i, deleted=True), deleting=True)

    async def _find(self, access: TripAccess, item_id: str) -> T:
        item = await self._items.find(access.trip.id, item_id)
        if item is None or not self._may_see(access, item):
            raise ItemNotFound
        return item

    def _changed(self, item: T) -> ItemChanged:
        return ItemChanged(self._show(item), deleted=item.deleted)


def member_of(access: TripAccess) -> str:
    if access.member_id is None:
        raise NotAllowed("The demo trip is only for looking around.")
    return access.member_id
