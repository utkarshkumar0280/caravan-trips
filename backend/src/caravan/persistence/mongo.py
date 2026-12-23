"""Connecting to MongoDB, the indexes the app relies on, and the repositories.

Everything that belongs to a trip is read and written through ``TripCollection``
(in ``items.py``), which adds the trip to every query, so one trip's data never leaks into
another's (ADR-0017).
PyMongo's own async client (``AsyncMongoClient``) is used; Motor, the older
async driver, is deprecated in its favour.
"""

from typing import Any

from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from caravan.persistence.documents import ExpenseDocument, SettlementDocument, TripDocument
from caravan.persistence.items import DuplicateIdempotencyKey, ItemRepository
from caravan.persistence.plan_documents import (
    BookingDocument,
    ChecklistDocument,
    CommentDocument,
    PlanDocument,
)
from caravan.telemetry import WatchMongo

type Database = AsyncDatabase[dict[str, Any]]

DEFAULT_DATABASE = "caravan"
TRIPS = "trips"
EXPENSES = "expenses"
SETTLEMENTS = "settlements"
PLANS = "plans"
BOOKINGS = "bookings"
CHECKLIST = "checklist"
COMMENTS = "comments"
CHECK_INS = "checkIns"
JOBS = "jobs"
IN_A_TRIP = (EXPENSES, SETTLEMENTS, PLANS, BOOKINGS, CHECKLIST, COMMENTS, CHECK_INS)
"""Everything that has a ``tripId``."""


def connect(uri: str) -> AsyncMongoClient[dict[str, Any]]:
    # tz_aware: dates come back with their time zone (UTC), never as naive datetimes.
    return AsyncMongoClient(uri, tz_aware=True, event_listeners=[WatchMongo()])


def database_of(client: AsyncMongoClient[dict[str, Any]]) -> Database:
    """The database named in the connection string, or ``caravan`` if it names none."""
    return client.get_default_database(default=DEFAULT_DATABASE)


async def ensure_indexes(db: Database) -> None:
    """Create the indexes the app relies on. Safe to run on every start: an existing index is a no-op."""
    trips = db[TRIPS]
    # "My trips": every trip this person is in.
    await trips.create_index([("members.accountId", ASCENDING)], name="member_account")
    # The same "create trip" request sent twice makes one trip.
    await trips.create_index(
        [("createdFrom.accountId", ASCENDING), ("createdFrom.key", ASCENDING)],
        unique=True,
        partialFilterExpression={"createdFrom.key": {"$exists": True}},
        name="creation_key_unique",
    )
    # Opening a join link. Unique, so a code can only ever mean one trip.
    await trips.create_index(
        [("joinLink.code", ASCENDING)],
        unique=True,
        partialFilterExpression={"joinLink.code": {"$exists": True}},
        name="join_code_unique",
    )
    # A safety contact opens their link, or looks up whom they look out for (ADR-0010).
    await trips.create_index([("members.personal.contacts.code", ASCENDING)], name="contact_code")
    await trips.create_index([("members.personal.contacts.accountId", ASCENDING)], name="contact_account")
    for name in IN_A_TRIP:
        # The guard against duplicates: one idempotency key, one item, per trip.
        await db[name].create_index(
            [("tripId", ASCENDING), ("idempotencyKey", ASCENDING)],
            unique=True,
            name="trip_idempotency_key_unique",
        )
        # Listing them in date order. Every index here starts with tripId.
        await db[name].create_index(
            [("tripId", ASCENDING), ("date", ASCENDING), ("createdAt", ASCENDING)],
            name="trip_date",
        )


class TripRepository:
    def __init__(self, db: Database) -> None:
        self._trips = db[TRIPS]

    async def find_by_id(self, trip_id: str) -> TripDocument | None:
        doc = await self._trips.find_one({"_id": trip_id})
        return TripDocument.from_bson(doc) if doc else None

    async def find_by_account(self, account_id: str) -> list[TripDocument]:
        """Trips this person is in today. Ones they were removed from are left out."""
        still_in = {"$elemMatch": {"accountId": account_id, "removed": False}}
        cursor = self._trips.find({"members": still_in}).sort([("startDate", ASCENDING), ("_id", ASCENDING)])
        return [TripDocument.from_bson(doc) async for doc in cursor]

    async def find_by_creation_key(self, account_id: str, key: str) -> TripDocument | None:
        doc = await self._trips.find_one({"createdFrom.accountId": account_id, "createdFrom.key": key})
        return TripDocument.from_bson(doc) if doc else None

    async def exists(self, trip_id: str) -> bool:
        return await self._trips.count_documents({"_id": trip_id}, limit=1) > 0

    async def insert(self, trip: TripDocument) -> None:
        try:
            await self._trips.insert_one(trip.to_bson())
        except DuplicateKeyError as e:
            raise DuplicateIdempotencyKey from e

    async def find_by_join_code(self, code: str) -> TripDocument | None:
        doc = await self._trips.find_one({"joinLink.code": code})
        return TripDocument.from_bson(doc) if doc else None

    async def find_by_contact_code(self, code: str) -> TripDocument | None:
        doc = await self._trips.find_one({"members.personal.contacts.code": code})
        return TripDocument.from_bson(doc) if doc else None

    async def find_by_contact(self, account_id: str) -> list[TripDocument]:
        """Trips where someone chose this person as their safety contact, and they said yes."""
        cursor = self._trips.find({"members.personal.contacts.accountId": account_id})
        return [TripDocument.from_bson(doc) async for doc in cursor.sort([("startDate", ASCENDING)])]

    async def save(self, trip: TripDocument) -> bool:
        """Save the parts that can change, but only if nobody changed the trip since it was read.

        Returns ``False`` when somebody did. The caller then reads it again and
        checks the rules again, so two admins can never demote each other.
        """
        changed = trip.changeable_bson()
        gone = {name: "" for name in ("agreement", "joinLink") if name not in changed}
        result = await self._trips.update_one(
            {"_id": trip.id, "version": trip.version},
            {"$set": changed, "$inc": {"version": 1}, **({"$unset": gone} if gone else {})},
        )
        return result.modified_count == 1


class ExpenseRepository(ItemRepository[ExpenseDocument]):
    def __init__(self, db: Database) -> None:
        super().__init__(db[EXPENSES], ExpenseDocument.from_bson)


class SettlementRepository(ItemRepository[SettlementDocument]):
    def __init__(self, db: Database) -> None:
        super().__init__(db[SETTLEMENTS], SettlementDocument.from_bson)


class PlanRepository(ItemRepository[PlanDocument]):
    def __init__(self, db: Database) -> None:
        super().__init__(db[PLANS], PlanDocument.from_bson)


class BookingRepository(ItemRepository[BookingDocument]):
    def __init__(self, db: Database) -> None:
        super().__init__(db[BOOKINGS], BookingDocument.from_bson)


class ChecklistRepository(ItemRepository[ChecklistDocument]):
    live_fields = ("ticks",)

    def __init__(self, db: Database) -> None:
        super().__init__(db[CHECKLIST], ChecklistDocument.from_bson)


class CommentRepository(ItemRepository[CommentDocument]):
    live_fields = ("reactions",)

    def __init__(self, db: Database) -> None:
        super().__init__(db[COMMENTS], CommentDocument.from_bson)
