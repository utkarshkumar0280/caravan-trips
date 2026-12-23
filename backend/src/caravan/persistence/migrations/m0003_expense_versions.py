"""Expenses can be changed and deleted, so each one gains a version (ADR-0025)."""

from caravan.persistence.mongo import EXPENSES, Database


async def run(db: Database) -> None:
    await db[EXPENSES].update_many(
        {"version": {"$exists": False}},
        {
            "$set": {"version": 1, "deleted": False, "private": False, "schemaVersion": 2},
            "$unset": {"_class": ""},
        },
    )
