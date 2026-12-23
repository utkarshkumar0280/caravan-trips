"""Changes to data that is already saved, run once each, in order (ADR-0007).

When the code starts expecting a new field, old documents do not have it. A
migration walks over them and adds it. The API runs any new ones when it
starts, and writes each one down in the ``migrations`` collection.

To add one: write ``mNNNN_what_it_does.py`` with an async ``run(db)``, and add it
to ``ALL``. Never change one that has been merged; add another.

Every migration must be **safe to run twice**. Two copies of the API may start at
the same moment, or one may stop halfway. So each looks only for documents that
still need the change.
"""

import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime

from caravan.persistence.migrations import (
    m0001_trip_roles,
    m0002_trip_kind,
    m0003_expense_versions,
    m0004_contact_codes,
)
from caravan.persistence.mongo import Database

MIGRATIONS = "migrations"

log = logging.getLogger(__name__)

ALL: tuple[tuple[int, str, Callable[[Database], Awaitable[None]]], ...] = (
    (1, "trip_roles", m0001_trip_roles.run),
    (2, "trip_kind", m0002_trip_kind.run),
    (3, "expense_versions", m0003_expense_versions.run),
    (4, "contact_codes", m0004_contact_codes.run),
)


async def migrate(db: Database) -> list[str]:
    """Run what has not run yet. Returns the names of the ones that ran."""
    done = {doc["_id"] async for doc in db[MIGRATIONS].find({}, {"_id": 1})}
    ran = []
    for number, name, run in ALL:
        if number in done:
            continue
        await run(db)
        # Written down only after it worked, so a failed one is tried again next time.
        await db[MIGRATIONS].update_one(
            {"_id": number}, {"$setOnInsert": {"name": name, "ranAt": datetime.now(UTC)}}, upsert=True
        )
        log.info("Ran migration %04d %s", number, name)
        ran.append(name)
    return ran
