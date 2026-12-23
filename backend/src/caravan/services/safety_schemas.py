"""The shapes on the wire for check-ins and safety contacts."""

import datetime as dt
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from caravan.persistence.check_ins import CheckInDocument
from caravan.services.plan_schemas import Clock, ItemResponse
from caravan.services.schemas import Instant, IsoDate, Wire

Zone = Annotated[str, StringConstraints(min_length=2, max_length=60, pattern=r"^[A-Za-z0-9_+\-/]+$")]
Label = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"\S")]


class CheckInBody(Wire):
    date: IsoDate
    time: Clock
    zone: Zone = Field(description="Where that time is, such as Asia/Kolkata")
    label: Label


class CheckInResponse(ItemResponse):
    date: dt.date
    time: str
    zone: str
    label: str
    due: Instant
    done_at: Instant | None = None
    told_at: Instant | None = Field(default=None, description="When your people were told that you missed it")
    told: int = Field(description="How many people were told")

    @staticmethod
    def of(doc: CheckInDocument) -> "CheckInResponse":
        return CheckInResponse(
            id=doc.id,
            added_by=doc.added_by,
            created_at=doc.created_at,
            version=doc.version,
            deleted=doc.deleted,
            date=doc.date,
            time=doc.time,
            zone=doc.zone,
            label=doc.title,
            due=doc.due,
            done_at=doc.done_at,
            told_at=doc.told_at,
            told=doc.told,
        )


class SafetyPreview(Wire):
    """What someone sees who opens a safety contact's link: enough to know who asks, and for what."""

    traveller: str
    destination: str | None = None
    start_date: dt.date
    end_date: dt.date
    sees_plan: bool
    state: Literal["open", "yours", "own"] = Field(
        description="``yours`` when you said yes already, ``own`` when it is your own trip"
    )


class LookingOutFor(Wire):
    """Someone you said yes to."""

    code: str
    traveller: str
    destination: str | None = None
    start_date: dt.date
    end_date: dt.date
