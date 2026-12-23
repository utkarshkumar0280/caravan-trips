"""The shapes on the wire for plans, bookings, checklists and comments."""

import datetime as dt
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from caravan.persistence.plan_documents import (
    BookingDocument,
    ChecklistDocument,
    CommentDocument,
    PlanDocument,
)
from caravan.services.schemas import Instant, IsoDate, NotBlank, Note, Version, Wire

Title = Annotated[str, StringConstraints(min_length=1, max_length=200, pattern=r"\S")]
Clock = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
LongNote = Annotated[str, StringConstraints(max_length=2000, pattern=r"\S")]

PlanKind = Literal["activity", "food", "travel", "rest"]
BookingType = Literal["flight", "train", "bus", "taxi", "stay", "activity"]
ChecklistGroup = Literal["before", "packing", "documents", "on-the-trip"]
About = Literal["trip", "day", "booking", "expense"]
Reaction = Literal["👍", "🔥", "❄️", "😂", "👀"]


class ItemResponse(Wire):
    """What every thing in a trip says about itself."""

    id: str
    added_by: str | None = None
    created_at: Instant
    version: int
    changed_by: str | None = None
    changed_at: Instant | None = None
    deleted: bool = Field(description="Only ever true in the ``current`` of a 409")


class PlanBody(Wire):
    date: IsoDate
    time: Clock | None = Field(default=None, description="Local time where the trip is")
    kind: PlanKind
    title: Title
    place: Note | None = None
    note: LongNote | None = None


class ChangePlanRequest(PlanBody):
    based_on_version: Version


class PlanResponse(ItemResponse):
    date: dt.date
    time: str | None = None
    kind: str
    title: str
    place: str | None = None
    note: str | None = None

    @staticmethod
    def of(doc: PlanDocument) -> "PlanResponse":
        return PlanResponse.model_validate(doc, from_attributes=True)


class BookingBody(Wire):
    type: BookingType
    title: Title
    booked: bool = Field(description="``false`` while it is still to book")
    date: IsoDate
    time: Clock | None = None
    end_date: IsoDate | None = None
    end_time: Clock | None = None
    book_by: IsoDate | None = Field(default=None, description="The day it should be booked by")
    who: Annotated[list[NotBlank], Field(min_length=1, max_length=100)]
    provider: Note | None = None
    address: Note | None = None
    note: LongNote | None = None


class ChangeBookingRequest(BookingBody):
    based_on_version: Version


class BookingResponse(ItemResponse):
    type: str
    title: str
    booked: bool
    date: dt.date
    time: str | None = None
    end_date: dt.date | None = None
    end_time: str | None = None
    book_by: dt.date | None = None
    who: list[str]
    provider: str | None = None
    address: str | None = None
    note: str | None = None

    @staticmethod
    def of(doc: BookingDocument) -> "BookingResponse":
        return BookingResponse.model_validate(doc, from_attributes=True, strict=False)


class ChecklistBody(Wire):
    group: ChecklistGroup
    text: Title
    detail: Note | None = None
    per_person: bool = Field(description="Everybody ticks their own")
    assignee: NotBlank | None = None
    due: IsoDate | None = None


class ChangeChecklistRequest(ChecklistBody):
    based_on_version: Version


class TickRequest(Wire):
    done: bool


class ChecklistResponse(ItemResponse):
    group: str
    text: str
    detail: str | None = None
    per_person: bool
    assignee: str | None = None
    due: dt.date | None = None
    ticks: dict[str, Instant] = Field(description="Member id to when they ticked it")

    @staticmethod
    def of(doc: ChecklistDocument) -> "ChecklistResponse":
        return ChecklistResponse.model_validate(doc, from_attributes=True)


class CommentBody(Wire):
    about: About
    about_id: NotBlank | None = Field(
        default=None, description="A date for a day, an id for a booking or an expense, nothing for the trip"
    )
    text: LongNote


class ChangeCommentRequest(Wire):
    text: LongNote
    based_on_version: Version


class ReactionRequest(Wire):
    emoji: Reaction
    on: bool


class CommentResponse(ItemResponse):
    about: str
    about_id: str | None = None
    text: str
    reactions: dict[str, list[str]] = Field(description="Emoji to the members who reacted with it")

    @staticmethod
    def of(doc: CommentDocument) -> "CommentResponse":
        return CommentResponse.model_validate(doc, from_attributes=True, strict=False)
