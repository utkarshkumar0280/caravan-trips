"""Connecting to MongoDB, the indexes the app relies on, and the two repositories.

Everything that belongs to a trip is read and written through ``TripCollection``,
which adds the trip to every query, so one trip's data never leaks into
another's (ADR-0017).
PyMongo's own async client (``AsyncMongoClient``) is used; Motor, the older
async driver, is deprecated in its favour.
"""

from collections.abc import Mapping
from typing import Any

from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.asynchronous.cursor import AsyncCursor
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from caravan.persistence.documents import ExpenseDocument, TripDocument

type Database = AsyncDatabase[dict[str, Any]]

DEFAULT_DATABASE = "caravan"
TRIPS = "trips"
EXPENSES = "expenses"


class DuplicateIdempotencyKey(Exception):
    """Another request with the same key was saved first (the unique index said no)."""


def connect(uri: str) -> AsyncMongoClient[dict[str, Any]]:
    # tz_aware: dates come back with their time zone (UTC), never as naive datetimes.
    return AsyncMongoClient(uri, tz_aware=True)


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
    expenses = db[EXPENSES]
    # The guard against duplicates: one idempotency key, one expense, per trip.
    await expenses.create_index(
        [("tripId", ASCENDING), ("idempotencyKey", ASCENDING)],
        unique=True,
        name="trip_idempotency_key_unique",
    )
    # Listing a trip's expenses in date order. Every trip index starts with tripId.
    await expenses.create_index(
        [("tripId", ASCENDING), ("date", ASCENDING), ("createdAt", ASCENDING)],
        name="trip_date",
    )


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


class ExpenseRepository:
    def __init__(self, db: Database) -> None:
        self._expenses = db[EXPENSES]

    def _of(self, trip_id: str) -> TripCollection:
        return TripCollection(self._expenses, trip_id)

    async def find_by_trip(self, trip_id: str) -> list[ExpenseDocument]:
        cursor = self._of(trip_id).find({}).sort([("date", ASCENDING), ("createdAt", ASCENDING)])
        return [ExpenseDocument.from_bson(doc) async for doc in cursor]

    async def find_by_key(self, trip_id: str, idempotency_key: str) -> ExpenseDocument | None:
        doc = await self._of(trip_id).find_one({"idempotencyKey": idempotency_key})
        return ExpenseDocument.from_bson(doc) if doc else None

    async def insert(self, expense: ExpenseDocument) -> ExpenseDocument:
        try:
            await self._of(expense.trip_id).insert_one(expense.to_bson())
        except DuplicateKeyError as e:
            raise DuplicateIdempotencyKey from e
        return expense
