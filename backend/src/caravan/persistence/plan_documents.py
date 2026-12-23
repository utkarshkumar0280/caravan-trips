"""The plan of a trip inside MongoDB: what you do, what you booked, what to tick off, what you say.

Each kind has its own collection, and not a list inside the trip. A trip can
grow hundreds of comments, and four people add to it at the same moment. If it
were one big document, each of them would wait for the others (ADR-0026).

There is no "day" here. A trip has a first and a last day, so the days are already
known, and a plan just says which date it is on.
"""

import datetime as dt
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, ClassVar

from caravan.persistence.documents import date_from_bson, date_to_bson
from caravan.persistence.items import Bson, TripItem


def _filled(values: Mapping[str, Any]) -> Bson:
    """Leaves out what is empty. Dates become the midnight that BSON can keep."""
    return {k: date_to_bson(v) if type(v) is dt.date else v for k, v in values.items() if v is not None}


def _day(doc: Mapping[str, Any], name: str) -> dt.date | None:
    return date_from_bson(doc[name]) if name in doc else None


@dataclass(frozen=True, slots=True, kw_only=True)
class PlanDocument(TripItem):
    """Something you mean to do on one day of the trip."""

    SCHEMA_VERSION: ClassVar[int] = 1

    date: dt.date
    kind: str
    title: str
    time: str | None = None
    """``HH:MM`` where the trip is. A train at 7:05 is at 7:05 for everybody, so no time zone."""
    place: str | None = None
    note: str | None = None

    def to_bson(self) -> Bson:
        return {
            **TripItem.to_bson(self),
            "date": date_to_bson(self.date),
            "kind": self.kind,
            "title": self.title,
            **_filled({"time": self.time, "place": self.place, "note": self.note}),
            "schemaVersion": self.SCHEMA_VERSION,
        }

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "PlanDocument":
        return PlanDocument(
            **TripItem.label(doc),
            date=date_from_bson(doc["date"]),
            kind=doc["kind"],
            title=doc["title"],
            time=doc.get("time"),
            place=doc.get("place"),
            note=doc.get("note"),
        )


@dataclass(frozen=True, slots=True, kw_only=True)
class BookingDocument(TripItem):
    """A ticket or a bed, booked or still to book. What it costs belongs in the expenses."""

    SCHEMA_VERSION: ClassVar[int] = 1

    type: str
    title: str
    booked: bool
    date: dt.date
    who: tuple[str, ...]
    time: str | None = None
    end_date: dt.date | None = None
    end_time: str | None = None
    book_by: dt.date | None = None
    provider: str | None = None
    address: str | None = None
    note: str | None = None

    def to_bson(self) -> Bson:
        return {
            **TripItem.to_bson(self),
            "type": self.type,
            "title": self.title,
            "booked": self.booked,
            "date": date_to_bson(self.date),
            "who": list(self.who),
            **_filled(
                {
                    "time": self.time,
                    "endDate": self.end_date,
                    "endTime": self.end_time,
                    "bookBy": self.book_by,
                    "provider": self.provider,
                    "address": self.address,
                    "note": self.note,
                }
            ),
            "schemaVersion": self.SCHEMA_VERSION,
        }

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "BookingDocument":
        return BookingDocument(
            **TripItem.label(doc),
            type=doc["type"],
            title=doc["title"],
            booked=doc["booked"],
            date=date_from_bson(doc["date"]),
            who=tuple(doc["who"]),
            time=doc.get("time"),
            end_date=_day(doc, "endDate"),
            end_time=doc.get("endTime"),
            book_by=_day(doc, "bookBy"),
            provider=doc.get("provider"),
            address=doc.get("address"),
            note=doc.get("note"),
        )


@dataclass(frozen=True, slots=True, kw_only=True)
class ChecklistDocument(TripItem):
    """One line of a checklist.

    ``ticks`` says who ticked it and when. A shared job is done when anyone ticked it.
    With ``per_person`` everybody ticks their own, and nobody can pack your boots for you.
    """

    SCHEMA_VERSION: ClassVar[int] = 1

    group: str
    text: str
    per_person: bool
    detail: str | None = None
    assignee: str | None = None
    due: dt.date | None = None
    ticks: Mapping[str, dt.datetime] = field(default_factory=dict, hash=False)

    def to_bson(self) -> Bson:
        return {
            **TripItem.to_bson(self),
            "group": self.group,
            "text": self.text,
            "perPerson": self.per_person,
            **_filled({"detail": self.detail, "assignee": self.assignee, "due": self.due}),
            "ticks": dict(self.ticks),
            "schemaVersion": self.SCHEMA_VERSION,
        }

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "ChecklistDocument":
        return ChecklistDocument(
            **TripItem.label(doc),
            group=doc["group"],
            text=doc["text"],
            per_person=doc["perPerson"],
            detail=doc.get("detail"),
            assignee=doc.get("assignee"),
            due=_day(doc, "due"),
            ticks={who: at.astimezone(dt.UTC) for who, at in doc["ticks"].items()},
        )


@dataclass(frozen=True, slots=True, kw_only=True)
class CommentDocument(TripItem):
    """Something said about the trip, a day, a booking or an expense."""

    SCHEMA_VERSION: ClassVar[int] = 1

    about: str
    about_id: str | None
    """A date for a day, an id for a booking or an expense, nothing for the trip itself."""
    text: str
    reactions: Mapping[str, tuple[str, ...]] = field(default_factory=dict, hash=False)
    """Emoji to the members who reacted with it."""

    def to_bson(self) -> Bson:
        return {
            **TripItem.to_bson(self),
            "about": self.about,
            **_filled({"aboutId": self.about_id}),
            "text": self.text,
            "reactions": {emoji: list(who) for emoji, who in self.reactions.items()},
            "schemaVersion": self.SCHEMA_VERSION,
        }

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "CommentDocument":
        return CommentDocument(
            **TripItem.label(doc),
            about=doc["about"],
            about_id=doc.get("aboutId"),
            text=doc["text"],
            # The last person to take a reaction back leaves an empty list behind.
            reactions={emoji: tuple(who) for emoji, who in doc["reactions"].items() if who},
        )
