"""Data saved by older versions of the app still works (ADR-0007)."""

import asyncio
from datetime import UTC, datetime
from typing import Any

from fastapi.testclient import TestClient
from pymongo.database import Database

from caravan.api.app import create_app
from caravan.api.settings import Settings
from caravan.persistence.migrations import ALL, migrate
from caravan.persistence.mongo import connect, database_of

type Db = Database[dict[str, Any]]


def old_trip(trip_id: str, id_field: str) -> dict[str, Any]:
    day = datetime(2026, 12, 21, tzinfo=UTC)
    return {
        "_id": trip_id,
        "name": "The Himalayan",
        "homeCurrency": "INR",
        "startDate": day,
        "endDate": day,
        "members": [{id_field: "utkarsh", "name": "Utkarsh"}, {id_field: "ankit", "name": "Ankit"}],
        "schemaVersion": 1,
    }


def test_an_old_demo_trip_gains_roles_and_the_java_one_works_again(mongodb_uri: str, db: Db) -> None:
    db["migrations"].delete_many({})
    db["trips"].delete_many({})
    java = {**old_trip("himalayan-2026", "_id"), "_class": "com.caravantrips.persistence.trip.TripDocument"}
    db["trips"].insert_one(java)
    try:
        with TestClient(create_app(Settings(mongodb_uri=mongodb_uri))) as client:
            trip = client.get("/api/trips/himalayan-2026")
        assert trip.status_code == 200
        assert trip.json()["createdBy"] == "utkarsh"
        assert [(m["id"], m["role"]) for m in trip.json()["members"]] == [
            ("utkarsh", "admin"),
            ("ankit", "crew"),
        ]
        saved = db["trips"].find_one({"_id": "himalayan-2026"})
        assert saved is not None
        assert "_class" not in saved
    finally:
        db["trips"].delete_many({})  # the next test seeds a fresh demo


def test_each_migration_runs_once_and_is_safe_to_run_twice(mongodb_uri: str, db: Db) -> None:
    db["migrations"].delete_many({})
    db["trips"].insert_one(old_trip("old", "id"))

    async def go() -> tuple[list[str], list[str], list[list[str]]]:
        mongo = connect(mongodb_uri)
        database = database_of(mongo)
        try:
            first, second = await migrate(database), await migrate(database)
            db["trips"].update_one({"_id": "old"}, {"$set": {"members.1.role": "admin"}})
            db["migrations"].delete_many({})
            # Two copies of the API start together after a crash wiped the record.
            again = await asyncio.gather(migrate(database), migrate(database))
        finally:
            await mongo.close()
        return first, second, list(again)

    first, second, _ = asyncio.run(go())
    assert first == [name for _, name, _ in ALL]
    assert second == []
    assert db["migrations"].count_documents({}) == len(ALL)
    trip = db["trips"].find_one({"_id": "old"})
    assert trip is not None
    # Running again did not undo a promotion made in between.
    assert trip["members"][1]["role"] == "admin"
    db["trips"].delete_one({"_id": "old"})


def test_every_index_on_trip_data_starts_with_the_trip(client: TestClient, db: Db) -> None:
    for name, index in db["expenses"].index_information().items():
        if name != "_id_":
            assert index["key"][0][0] == "tripId", name
