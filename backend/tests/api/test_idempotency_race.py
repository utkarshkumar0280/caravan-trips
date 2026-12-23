"""Two copies of the same request at the same moment still save one expense.

This calls the service directly with real concurrency (asyncio.gather), so
both copies pass the "have I seen this key?" check before either is saved.
The unique index in MongoDB is what stops the second one.
"""

import asyncio
import uuid
from typing import Any

from pymongo.database import Database

from caravan.persistence.mongo import ExpenseRepository, TripRepository, connect, database_of, ensure_indexes
from caravan.services.access import TripDoor
from caravan.services.expenses import ExpenseService
from caravan.services.schemas import CreateExpenseRequest

REQUEST = CreateExpenseRequest.model_validate_json(
    """{"description": "Taxi", "category": "travel", "date": "2026-12-22", "status": "paid",
        "paidBy": "ankit", "amount": {"amountMinor": 90000, "currency": "INR"},
        "split": {"mode": "equal", "participants": ["ankit", "pranay"]}}"""
)


def test_ten_copies_at_once_save_one_expense(
    mongodb_uri: str, db: Database[dict[str, Any]], client: Any
) -> None:
    # The client fixture has already created the indexes and the demo trip.
    key = str(uuid.uuid4())

    async def race() -> list[bool]:
        mongo = connect(mongodb_uri)
        database = database_of(mongo)
        await ensure_indexes(database)
        service = ExpenseService(ExpenseRepository(database))
        visitor = await TripDoor(TripRepository(database), "himalayan-2026").open("himalayan-2026", None)
        try:
            results = await asyncio.gather(*(service.create(visitor, key, REQUEST) for _ in range(10)))
        finally:
            await mongo.close()
        assert len({r.expense.id for r in results}) == 1
        return [r.replayed for r in results]

    replayed = asyncio.run(race())

    assert replayed.count(False) == 1
    assert db["expenses"].count_documents({"idempotencyKey": key}) == 1
