"""Trips gain a creator, roles and a version number (ADR-0020).

Old trips never stored who created them, so the first member becomes the
creator and the only admin. Everyone else becomes crew.

It also repairs trips written by the old Java backend, which called a member's
id ``_id``. Those made every request fail with ``KeyError: 'id'``.
"""

from typing import Any

from caravan.persistence.mongo import TRIPS, Database


async def run(db: Database) -> None:
    async for trip in db[TRIPS].find({"schemaVersion": {"$not": {"$gte": 2}}}):
        members = [_member(m, first=i == 0) for i, m in enumerate(trip.get("members", []))]
        await db[TRIPS].update_one(
            {"_id": trip["_id"], "schemaVersion": trip.get("schemaVersion")},
            {
                "$set": {
                    "members": members,
                    "createdBy": members[0]["id"] if members else "",
                    "invites": [],
                    "version": 1,
                    "schemaVersion": 2,
                },
                "$unset": {"_class": ""},
            },
        )


def _member(old: dict[str, Any], *, first: bool) -> dict[str, Any]:
    return {
        "id": old.get("id", old.get("_id")),
        "name": old["name"],
        "role": "admin" if first else "crew",
        "removed": False,
    }
