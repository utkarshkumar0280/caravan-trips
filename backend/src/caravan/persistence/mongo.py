"""Connecting to MongoDB, the indexes the app relies on, and the two repositories.

Every query names the trip, so one trip's data never leaks into another's.
PyMongo's own async client (``AsyncMongoClient``) is used; Motor, the older
async driver, is deprecated in its favour.
"""

from typing import Any

from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from caravan.persistence.documents import ExpenseDocument, TripDocument

type Database = AsyncDatabase[dict[str, Any]]

DEFAULT_DATABASE = "caravan"
TRIPS = "trips"
EXPENSES = "expenses"


class DuplicateIdempotencyKey(Exception):
    """Another request with the same trip and key was saved first (the unique index said no)."""


def connect(uri: str) -> AsyncMongoClient[dict[str, Any]]:
    # tz_aware: dates come back with their time zone (UTC), never as naive datetimes.
    return AsyncMongoClient(uri, tz_aware=True)


def database_of(client: AsyncMongoClient[dict[str, Any]]) -> Database:
    """The database named in the connection string, or ``caravan`` if it names none."""
    return client.get_default_database(default=DEFAULT_DATABASE)


async def ensure_indexes(db: Database) -> None:
    """Create the indexes the app relies on. Safe to run on every start: an existing index is a no-op."""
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


class TripRepository:
    def __init__(self, db: Database) -> None:
        self._trips = db[TRIPS]

    async def find_by_id(self, trip_id: str) -> TripDocument | None:
        doc = await self._trips.find_one({"_id": trip_id})
        return TripDocument.from_bson(doc) if doc else None

    async def exists(self, trip_id: str) -> bool:
        return await self._trips.count_documents({"_id": trip_id}, limit=1) > 0

    async def insert(self, trip: TripDocument) -> None:
        await self._trips.insert_one(trip.to_bson())


class ExpenseRepository:
    def __init__(self, db: Database) -> None:
        self._expenses = db[EXPENSES]

    async def find_by_trip(self, trip_id: str) -> list[ExpenseDocument]:
        cursor = self._expenses.find({"tripId": trip_id}).sort(
            [("date", ASCENDING), ("createdAt", ASCENDING)]
        )
        return [ExpenseDocument.from_bson(doc) async for doc in cursor]

    async def find_by_key(self, trip_id: str, idempotency_key: str) -> ExpenseDocument | None:
        doc = await self._expenses.find_one({"tripId": trip_id, "idempotencyKey": idempotency_key})
        return ExpenseDocument.from_bson(doc) if doc else None

    async def insert(self, expense: ExpenseDocument) -> ExpenseDocument:
        try:
            await self._expenses.insert_one(expense.to_bson())
        except DuplicateKeyError as e:
            raise DuplicateIdempotencyKey from e
        return expense
