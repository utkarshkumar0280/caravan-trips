"""Trips gain a kind (ADR-0021). Every trip made before solo trips existed was a group trip."""

from caravan.persistence.mongo import TRIPS, Database


async def run(db: Database) -> None:
    await db[TRIPS].update_many(
        {"schemaVersion": 2, "kind": {"$exists": False}}, {"$set": {"kind": "group", "schemaVersion": 3}}
    )
