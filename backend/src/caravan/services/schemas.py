"""The shapes on the wire. The web app's ``src/sync/apiClient.ts`` sends these.

Pydantic checks the shape and size of every field before any code runs, the
job Jakarta Validation did in the Java version. Money and split rules are
checked later by the domain, the one place that knows them.

``strict=True`` means a number must be a JSON number: ``"3340000"`` in quotes
is refused instead of being quietly converted.
"""

import datetime as dt
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_serializer
from pydantic.alias_generators import to_camel

from caravan.domain.errors import DomainError
from caravan.domain.money import INT64_MAX, INT64_MIN, Money
from caravan.domain.roles import Role
from caravan.domain.split import Equal, Exact, SplitRule, Weighted
from caravan.persistence.documents import ExpenseDocument, TripDocument

Long = Annotated[int, Field(ge=INT64_MIN, le=INT64_MAX)]
NotBlank = Annotated[str, StringConstraints(pattern=r"\S")]
# FastAPI hands Pydantic already-parsed JSON, where a date is still text, so
# dates are the one field allowed to be converted: "2026-12-21" -> date.
IsoDate = Annotated[dt.date, Field(strict=False)]


class Wire(BaseModel):
    """Base for every JSON shape: camelCase names outside, snake_case inside."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, strict=True)


class MoneyDto(Wire):
    """Money on the wire: ``{"amountMinor": 3340000, "currency": "INR"}`` (ADR-0001).
    JavaScript reads integers exactly up to 2^53, far above any trip."""

    amount_minor: Long
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]

    @staticmethod
    def of(money: Money) -> "MoneyDto":
        return MoneyDto(amount_minor=money.minor_units, currency=money.currency)

    def to_money(self) -> Money:
        return Money(self.amount_minor, self.currency)


class SplitDto(Wire):
    """A split rule on the wire. ``mode`` says which other field is used."""

    mode: Literal["equal", "weighted", "exact"]
    participants: list[str] | None = None
    weights: dict[str, Long] | None = None
    amounts_minor: dict[str, Long] | None = None

    @staticmethod
    def of(rule: SplitRule) -> "SplitDto":
        match rule:
            case Equal(participants=participants):
                return SplitDto(mode="equal", participants=list(participants))
            case Weighted(weights=weights):
                return SplitDto(mode="weighted", weights=dict(weights))
            case Exact(amounts_minor=amounts):
                return SplitDto(mode="exact", amounts_minor=dict(amounts))

    def to_rule(self) -> SplitRule:
        match self.mode:
            case "equal":
                return Equal(tuple(self._required(self.participants, "participants")))
            case "weighted":
                return Weighted(self._required(self.weights, "weights"))
            case "exact":
                return Exact(self._required(self.amounts_minor, "amountsMinor"))

    def _required[T](self, value: T | None, field: str) -> T:
        if value is None:
            raise DomainError(f"A {self.mode} split needs {field}")
        return value


class CreateExpenseRequest(Wire):
    """The body of ``POST /api/trips/{tripId}/expenses``. Field order matters: see ``fingerprint``."""

    description: Annotated[str, StringConstraints(min_length=1, max_length=200, pattern=r"\S")]
    category: Annotated[str, StringConstraints(min_length=1, max_length=40, pattern=r"\S")]
    date: IsoDate
    status: Literal["paid", "planned"]
    paid_by: NotBlank
    amount: MoneyDto
    fx_rate: Annotated[str, StringConstraints(pattern=r"^\d+(\.\d+)?$")] | None = None
    split: SplitDto


class ExpenseResponse(Wire):
    """An expense as the API returns it, including the shares the server worked out."""

    id: str
    trip_id: str
    description: str
    category: str
    date: dt.date
    status: str
    paid_by: str
    original: MoneyDto
    fx_rate: str | None = None
    amount: MoneyDto
    split: SplitDto
    shares_minor: dict[str, int]
    added_by: str | None = None
    created_at: dt.datetime

    @field_serializer("created_at")
    def _iso_instant(self, value: dt.datetime) -> str:
        """``2026-12-18T04:27:21.123Z``: UTC, milliseconds only when there are some."""
        utc = value.astimezone(dt.UTC)
        text = utc.strftime("%Y-%m-%dT%H:%M:%S")
        millis = utc.microsecond // 1000
        return f"{text}.{millis:03d}Z" if millis else f"{text}Z"

    @staticmethod
    def of(doc: ExpenseDocument) -> "ExpenseResponse":
        return ExpenseResponse(
            id=doc.id,
            trip_id=doc.trip_id,
            description=doc.description,
            category=doc.category,
            date=doc.date,
            status=doc.status,
            paid_by=doc.paid_by,
            original=MoneyDto.of(doc.original),
            fx_rate=doc.fx_rate,
            amount=MoneyDto.of(doc.amount),
            split=SplitDto.of(doc.split),
            shares_minor=dict(doc.shares),
            added_by=doc.added_by,
            created_at=doc.created_at,
        )


class CreateTripRequest(Wire):
    """The body of ``POST /api/trips``. Whoever sends it becomes the trip's first admin."""

    name: Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"\S")]
    destination: Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"\S")] | None = None
    start_date: IsoDate
    end_date: IsoDate
    home_currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] = "INR"


class InviteRequest(Wire):
    name: Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"\S")]


class Member(Wire):
    id: str
    name: str
    role: Role
    removed: bool


class Invite(Wire):
    id: str
    name: str
    invited_by: str


class TripResponse(Wire):
    id: str
    name: str
    destination: str | None = None
    home_currency: str
    start_date: dt.date
    end_date: dt.date
    created_by: str
    members: list[Member]
    invites: list[Invite]
    you: str | None = Field(
        default=None, description="Which member is asking. Missing for a visitor to the demo"
    )

    @staticmethod
    def of(trip: TripDocument, you: str | None) -> "TripResponse":
        """Emails and account ids are left out on purpose: the crew never needs them."""
        return TripResponse(
            id=trip.id,
            name=trip.name,
            destination=trip.destination,
            home_currency=trip.home_currency,
            start_date=trip.start_date,
            end_date=trip.end_date,
            created_by=trip.created_by,
            members=[Member(id=m.id, name=m.name, role=m.role, removed=m.removed) for m in trip.members],
            invites=[Invite(id=i.id, name=i.name, invited_by=i.invited_by) for i in trip.invites],
            you=you,
        )


class TransferDto(Wire):
    # "from" is a Python keyword, so the field is named sender and sent as "from".
    sender: str = Field(alias="from")
    receiver: str = Field(alias="to")
    amount_minor: int


class BalancesResponse(Wire):
    """Who owes whom, in minor units of the home currency.

    In ``netMinor``, positive means the group owes that member money."""

    currency: str
    net_minor: dict[str, int]
    transfers: list[TransferDto]
