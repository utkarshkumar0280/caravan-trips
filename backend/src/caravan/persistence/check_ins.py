"""Check-ins in the database, and how the clock picks up the ones whose time has come (ADR-0010)."""

import datetime as dt
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, ClassVar

from pymongo import ASCENDING, ReturnDocument

from caravan.persistence.documents import date_from_bson, date_to_bson
from caravan.persistence.items import Bson, ItemRepository, TripItem
from caravan.persistence.mongo import CHECK_INS, Database


@dataclass(frozen=True, slots=True, kw_only=True)
class CheckInDocument(TripItem):
    """One promise to say "I'm OK". Only the traveller who made it ever sees it.

    ``next_at`` is the moment the clock must look at it again. Without it there is
    nothing left to do: you are fine, or everyone has been told.
    """

    SCHEMA_VERSION: ClassVar[int] = 1

    date: dt.date
    time: str
    zone: str
    due: dt.datetime
    title: str
    """What it is for, like "Night" or "Back from the trek"."""
    done_steps: int = 0
    next_at: dt.datetime | None = None
    done_at: dt.datetime | None = None
    told_at: dt.datetime | None = None
    told: int = 0
    """How many people were emailed that you missed it."""

    def to_bson(self) -> Bson:
        doc: Bson = {
            **TripItem.to_bson(self),
            "date": date_to_bson(self.date),
            "time": self.time,
            "zone": self.zone,
            "due": self.due,
            "label": self.title,
            "doneSteps": self.done_steps,
            "told": self.told,
            "schemaVersion": self.SCHEMA_VERSION,
        }
        for name, at in (("nextAt", self.next_at), ("doneAt", self.done_at), ("toldAt", self.told_at)):
            if at is not None:
                doc[name] = at
        return doc

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "CheckInDocument":
        def when(name: str) -> dt.datetime | None:
            return doc[name].astimezone(dt.UTC) if doc.get(name) else None

        return CheckInDocument(
            **TripItem.label(doc),
            date=date_from_bson(doc["date"]),
            time=doc["time"],
            zone=doc["zone"],
            due=doc["due"].astimezone(dt.UTC),
            title=doc["label"],
            done_steps=int(doc["doneSteps"]),
            next_at=when("nextAt"),
            done_at=when("doneAt"),
            told_at=when("toldAt"),
            told=int(doc["told"]),
        )


async def ensure_check_in_indexes(db: Database) -> None:
    # The clock's question, many times a minute: "is anything due?" Only open ones are in this index.
    await db[CHECK_INS].create_index(
        [("nextAt", ASCENDING)],
        partialFilterExpression={"nextAt": {"$exists": True}},
        name="next_at",
    )


class CheckInRepository(ItemRepository[CheckInDocument]):
    def __init__(self, db: Database) -> None:
        super().__init__(db[CHECK_INS], CheckInDocument.from_bson)

    async def say_ok(self, trip_id: str, check_in_id: str, at: dt.datetime) -> bool:
        """``False`` when it was already done."""
        result = await self._collection.update_one(
            {"_id": check_in_id, "tripId": trip_id, "doneAt": {"$exists": False}},
            {"$set": {"doneAt": at}, "$unset": {"nextAt": ""}},
        )
        return result.modified_count == 1

    # Below here is only for the clock, which works for every trip at once.

    async def take_due(self, now: dt.datetime, lease: dt.timedelta) -> CheckInDocument | None:
        """Take one whose time has come, so that no other copy of the API takes it too.

        Taking it moves ``nextAt`` a little into the future. If we crash before we are
        finished, it comes up again by itself. That is called a lease.
        """
        doc = await self._collection.find_one_and_update(
            {"nextAt": {"$lte": now}, "deleted": False},
            {"$set": {"nextAt": now + lease}},
            sort=[("nextAt", ASCENDING)],
            return_document=ReturnDocument.AFTER,
        )
        return CheckInDocument.from_bson(doc) if doc else None

    async def step_done(self, taken: CheckInDocument, changes: Mapping[str, Any]) -> bool:
        """Write down what was done. ``False`` when you said "I'm OK" or deleted it in between."""
        gone = {name: "" for name, value in changes.items() if value is None}
        result = await self._collection.update_one(
            {"_id": taken.id, "deleted": False, "doneAt": {"$exists": False}},
            {
                "$set": {name: value for name, value in changes.items() if value is not None},
                **({"$unset": gone} if gone else {}),
            },
        )
        return result.matched_count == 1
