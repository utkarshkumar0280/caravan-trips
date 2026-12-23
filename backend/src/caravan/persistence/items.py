"""What everything inside a trip has in common: expenses, payments, plans, bookings, comments.

Each one carries the same small label, like a library card in the back of a book:
who added it, who changed it last, and how many times it has changed. The last
part (``version``) is what stops two people from overwriting each other.
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Self

from pymongo import ASCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.asynchronous.cursor import AsyncCursor
from pymongo.errors import DuplicateKeyError

type Bson = dict[str, Any]

REMEMBERED_KEYS = 10
"""How many recent changes an item remembers, so a late retry of one is not taken for a new change."""


class DuplicateIdempotencyKey(Exception):
    """Another request with the same key was saved first (the unique index said no)."""


@dataclass(frozen=True, slots=True, kw_only=True)
class TripItem:
    """One thing that belongs to a trip.

    * ``idempotency_key`` and ``request_hash`` make a retried request safe:
      the same key never creates a second one (ADR-0003).
    * ``version`` starts at 1 and goes up by one with every change (ADR-0025).
    * ``deleted`` ones stay in the database, hidden. If they were really gone,
      a slow retry of the request that made one would bring it back to life.
    """

    id: str
    trip_id: str
    idempotency_key: str
    request_hash: str
    created_at: datetime
    added_by: str | None = None
    """The member who typed it in. ``None`` for a visitor to the demo and for older expenses."""
    version: int = 1
    changed_by: str | None = None
    changed_at: datetime | None = None
    change_keys: tuple[str, ...] = ()
    """The keys of the last few changes, newest last."""
    deleted: bool = False

    def to_bson(self) -> Bson:
        doc: Bson = {
            "_id": self.id,
            "tripId": self.trip_id,
            "idempotencyKey": self.idempotency_key,
            "requestHash": self.request_hash,
            "createdAt": self.created_at,
            "version": self.version,
            "deleted": self.deleted,
        }
        if self.added_by is not None:
            doc["addedBy"] = self.added_by
        if self.changed_by is not None:
            doc["changedBy"] = self.changed_by
        if self.changed_at is not None:
            doc["changedAt"] = self.changed_at
        if self.change_keys:
            doc["changeKeys"] = list(self.change_keys)
        return doc

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> Self:
        raise NotImplementedError

    @staticmethod
    def label(doc: Mapping[str, Any]) -> dict[str, Any]:
        """The shared fields, ready to hand to a constructor."""
        changed_at = doc.get("changedAt")
        return {
            "id": doc["_id"],
            "trip_id": doc["tripId"],
            "idempotency_key": doc["idempotencyKey"],
            "request_hash": doc["requestHash"],
            "created_at": doc["createdAt"].astimezone(UTC),
            "added_by": doc.get("addedBy"),
            "version": int(doc["version"]),
            "changed_by": doc.get("changedBy"),
            "changed_at": changed_at.astimezone(UTC) if changed_at else None,
            "change_keys": tuple(doc.get("changeKeys", ())),
            "deleted": bool(doc["deleted"]),
        }


class TripCollection:
    """One trip's part of a collection, and the only way to reach it (ADR-0017).

    PostgreSQL can hide other people's rows by itself. MongoDB cannot, so this
    does it: whatever the caller asks for, the trip is added to the question.
    """

    def __init__(self, collection: AsyncCollection[dict[str, Any]], trip_id: str) -> None:
        self._collection = collection
        self._trip_id = trip_id

    def _only_this_trip(self, query: Mapping[str, Any]) -> dict[str, Any]:
        # Written last, so a caller cannot replace it with another trip.
        return {**query, "tripId": self._trip_id}

    def find(self, query: Mapping[str, Any]) -> AsyncCursor[dict[str, Any]]:
        return self._collection.find(self._only_this_trip(query))

    async def find_one(self, query: Mapping[str, Any]) -> dict[str, Any] | None:
        return await self._collection.find_one(self._only_this_trip(query))

    async def insert_one(self, doc: Mapping[str, Any]) -> None:
        await self._collection.insert_one(self._only_this_trip(doc))

    async def replace_one(self, query: Mapping[str, Any], doc: Mapping[str, Any]) -> bool:
        result = await self._collection.replace_one(self._only_this_trip(query), self._only_this_trip(doc))
        return result.modified_count == 1

    async def replace_one_but_keep(
        self, query: Mapping[str, Any], doc: Mapping[str, Any], keep: tuple[str, ...]
    ) -> bool:
        """Replace it, except for these fields, which stay as they are at that very moment."""
        # "$literal", or MongoDB would read a note that starts with "$" as an instruction.
        parts: list[Bson] = [
            {"$literal": self._only_this_trip(doc)},
            {name: f"${name}" for name in keep},
        ]
        result = await self._collection.update_one(
            self._only_this_trip(query), [{"$replaceWith": {"$mergeObjects": parts}}]
        )
        return result.modified_count == 1

    async def update_and_get(
        self, query: Mapping[str, Any], update: Mapping[str, Any]
    ) -> dict[str, Any] | None:
        return await self._collection.find_one_and_update(
            self._only_this_trip(query), update, return_document=ReturnDocument.AFTER
        )


class ItemRepository[T: TripItem]:
    """Reads and writes one kind of thing inside a trip."""

    live_fields: tuple[str, ...] = ()
    """Fields that many people touch at once and that never clash, like ticks (ADR-0026).
    Saving the rest of the item leaves them alone."""

    def __init__(
        self, collection: AsyncCollection[dict[str, Any]], read: Callable[[Mapping[str, Any]], T]
    ) -> None:
        self._collection = collection
        self._read = read

    def _of(self, trip_id: str) -> TripCollection:
        return TripCollection(self._collection, trip_id)

    async def find_by_trip(self, trip_id: str) -> list[T]:
        """In date order. Deleted ones are left out."""
        cursor = (
            self._of(trip_id).find({"deleted": False}).sort([("date", ASCENDING), ("createdAt", ASCENDING)])
        )
        return [self._read(doc) async for doc in cursor]

    async def find(self, trip_id: str, item_id: str) -> T | None:
        """By its id, or by the key it was made with. A phone with no signal only knows
        the key, and must still be able to change what it just added. Finds deleted ones too."""
        doc = await self._of(trip_id).find_one({"_id": item_id})
        return self._read(doc) if doc else await self.find_by_key(trip_id, item_id)

    async def find_by_key(self, trip_id: str, idempotency_key: str) -> T | None:
        doc = await self._of(trip_id).find_one({"idempotencyKey": idempotency_key})
        return self._read(doc) if doc else None

    async def insert(self, item: T) -> T:
        try:
            await self._of(item.trip_id).insert_one(item.to_bson())
        except DuplicateKeyError as e:
            raise DuplicateIdempotencyKey from e
        return item

    async def save(self, item: T) -> bool:
        """Save a change, but only if nobody changed it since ``item.version`` was read."""
        after = {**item.to_bson(), "version": item.version + 1}
        as_we_read_it = {"_id": item.id, "version": item.version}
        trip = self._of(item.trip_id)
        if self.live_fields:
            return await trip.replace_one_but_keep(as_we_read_it, after, self.live_fields)
        return await trip.replace_one(as_we_read_it, after)

    async def touch(self, trip_id: str, item_id: str, update: Mapping[str, Any]) -> T | None:
        """Change a live field on the spot. The version stays, because nothing can be overwritten."""
        doc = await self._of(trip_id).update_and_get({"_id": item_id, "deleted": False}, update)
        return self._read(doc) if doc else None
