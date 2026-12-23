"""MongoDB tells us about every change, as it happens (a "change stream", ADR-0011).

One stream for the whole server, however many people are watching: a free database
allows few connections. It works on a replica set only, which both Atlas and our
Docker Compose have.
"""

from collections.abc import AsyncIterator, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from caravan.persistence.mongo import CHECK_INS, EXPENSES, TRIPS, Database


@dataclass(frozen=True, slots=True)
class Change:
    """Something in a trip is different now. Not what: that is asked for through the front door."""

    trip_id: str
    collection: str
    only_for: str | None = None
    """The one member who may hear it, for what nobody else could see anyway."""


class ChangeFeed:
    def __init__(self, db: Database, collections: Sequence[str]) -> None:
        self._db = db
        self._collections = list(collections)

    async def follow(self) -> AsyncIterator[Change | None]:
        """First ``None``, once MongoDB is telling us everything from now on. Then each change.

        Ends with an error when the connection is lost for good. Whoever follows
        must then start again, and assume that something was missed.
        """
        only: list[Mapping[str, Any]] = [
            {
                "$match": {
                    "ns.coll": {"$in": self._collections},
                    "operationType": {"$in": ["insert", "update", "replace"]},
                }
            },
            # Names and amounts stay in the database. We only need to know where to look.
            {
                "$project": {
                    "ns.coll": 1,
                    "operationType": 1,
                    "fullDocument._id": 1,
                    "fullDocument.tripId": 1,
                    "fullDocument.private": 1,
                    "fullDocument.addedBy": 1,
                }
            },
        ]
        async with await self._db.watch(only, full_document="updateLookup") as stream:
            yield None
            async for event in stream:
                change = _change(event)
                if change:
                    yield change


def _change(event: Mapping[str, Any]) -> Change | None:
    doc, collection = event.get("fullDocument"), event["ns"]["coll"]
    if not doc:  # it was cleaned up before MongoDB could look at it
        return None
    if collection == TRIPS:
        return Change(doc["_id"], collection)
    # A check-in is always yours alone, and so is a new private expense. When a private one
    # changes, everybody hears "expenses": it may have been shared until a moment ago, and
    # then it has to disappear from their screens.
    new_and_private = event["operationType"] == "insert" and doc.get("private", False)
    private = collection == CHECK_INS or (collection == EXPENSES and new_and_private)
    return Change(doc["tripId"], collection, doc.get("addedBy") if private else None)
