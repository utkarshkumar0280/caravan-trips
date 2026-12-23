"""The shapes on the wire. The web app's ``src/sync/apiClient.ts`` sends these.

Pydantic checks the shape and size of every field before any code runs, the
job Jakarta Validation did in the Java version. Money and split rules are
checked later by the domain, the one place that knows them.

``strict=True`` means a number must be a JSON number: ``"3340000"`` in quotes
is refused instead of being quietly converted.
"""

import datetime as dt
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints
from pydantic.alias_generators import to_camel

from caravan.domain.auth import MAX_EMAIL, normalise_email
from caravan.domain.errors import DomainError
from caravan.domain.money import INT64_MAX, INT64_MIN, Money
from caravan.domain.roles import Role
from caravan.domain.split import Equal, Exact, SplitRule, Weighted
from caravan.domain.trips import (
    AgreedSplit,
    AgreementTerms,
    CheckInWhen,
    Company,
    DropoutRule,
    Pace,
    Sleep,
    TripKind,
    new_join_code,
)
from caravan.persistence.documents import (
    AgreementDocument,
    ContactDocument,
    ExpenseDocument,
    PersonalDocument,
    SettlementDocument,
    StyleDocument,
    TripDocument,
)

Long = Annotated[int, Field(ge=INT64_MIN, le=INT64_MAX)]
NotBlank = Annotated[str, StringConstraints(pattern=r"\S")]
# FastAPI hands Pydantic already-parsed JSON, where a date is still text, so
# dates are the one field allowed to be converted: "2026-12-21" -> date.
IsoDate = Annotated[dt.date, Field(strict=False)]


def _iso_instant(value: dt.datetime) -> str:
    """``2026-12-18T04:27:21.123Z``: UTC, milliseconds only when there are some."""
    utc = value.astimezone(dt.UTC)
    text = utc.strftime("%Y-%m-%dT%H:%M:%S")
    millis = utc.microsecond // 1000
    return f"{text}.{millis:03d}Z" if millis else f"{text}Z"


Instant = Annotated[dt.datetime, PlainSerializer(_iso_instant, return_type=str, when_used="json")]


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


Note = Annotated[str, StringConstraints(max_length=500, pattern=r"\S")]
Version = Annotated[int, Field(ge=1, description="The version you were looking at")]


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
    note: Note | None = None
    solo_extra_minor: Annotated[int, Field(gt=0, le=INT64_MAX)] | None = Field(
        default=None, description="The part paid only because you were alone, in the home currency"
    )
    private: bool = Field(default=False, description="Only you see it. It must be paid by you, for you alone")


class ChangeExpenseRequest(CreateExpenseRequest):
    """The whole expense as it should be now, and the version you were looking at."""

    based_on_version: Version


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
    note: str | None = None
    solo_extra_minor: int | None = None
    private: bool
    added_by: str | None = None
    created_at: Instant
    version: int
    changed_by: str | None = None
    changed_at: Instant | None = None
    deleted: bool = Field(description="Only ever true in the ``current`` of a 409")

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
            note=doc.note,
            solo_extra_minor=doc.solo_extra,
            private=doc.private,
            added_by=doc.added_by,
            created_at=doc.created_at,
            version=doc.version,
            changed_by=doc.changed_by,
            changed_at=doc.changed_at,
            deleted=doc.deleted,
        )


class CreateSettlementRequest(Wire):
    """Money one traveller gave another to settle up, in minor units of the home currency."""

    # "from" is a Python keyword, so the field is named sender and sent as "from".
    sender: NotBlank = Field(alias="from")
    receiver: NotBlank = Field(alias="to")
    amount_minor: Annotated[int, Field(gt=0, le=INT64_MAX)]
    date: IsoDate
    note: Note | None = None


class SettlementResponse(Wire):
    id: str
    sender: str = Field(alias="from")
    receiver: str = Field(alias="to")
    amount_minor: int
    date: dt.date
    note: str | None = None
    added_by: str | None = None
    created_at: Instant
    version: int
    deleted: bool = Field(description="Only ever true in the ``current`` of a 409")

    @staticmethod
    def of(doc: SettlementDocument) -> "SettlementResponse":
        return SettlementResponse(
            id=doc.id,
            sender=doc.sender,
            receiver=doc.receiver,
            amount_minor=doc.amount.minor_units,
            date=doc.date,
            note=doc.note,
            added_by=doc.added_by,
            created_at=doc.created_at,
            version=doc.version,
            deleted=doc.deleted,
        )


PersonName = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"\S")]


class AgreementTermsDto(Wire):
    """The money agreement. Amounts are per person, in minor units of the home currency."""

    split_rule: AgreedSplit
    dropout_rule: DropoutRule
    per_person_estimate_minor: Long | None = None
    deposit_minor: Long | None = None
    deposit_due: IsoDate | None = None
    opt_out_date: IsoDate | None = Field(
        default=None, description="The last day to leave without paying your share"
    )

    def to_terms(self) -> AgreementTerms:
        return AgreementTerms(
            split_rule=self.split_rule,
            dropout_rule=self.dropout_rule,
            per_person_estimate=self.per_person_estimate_minor,
            deposit=self.deposit_minor,
            deposit_due=self.deposit_due,
            opt_out_date=self.opt_out_date,
        )


class SetAgreementRequest(Wire):
    terms: AgreementTermsDto
    based_on_version: int = Field(ge=0, description="The version you were looking at, or 0 for none")


class AgreeRequest(Wire):
    version: int = Field(ge=1, description="The version you read. If it has changed since, the answer is 409")


class AgreedBy(Wire):
    member_id: str
    at: dt.datetime


class AgreementResponse(Wire):
    terms: AgreementTermsDto
    version: int
    changed_by: str
    changed_at: dt.datetime
    agreed: list[AgreedBy]

    @staticmethod
    def of(doc: AgreementDocument) -> "AgreementResponse":
        return AgreementResponse(
            terms=AgreementTermsDto(
                split_rule=doc.terms.split_rule,
                dropout_rule=doc.terms.dropout_rule,
                per_person_estimate_minor=doc.terms.per_person_estimate,
                deposit_minor=doc.terms.deposit,
                deposit_due=doc.terms.deposit_due,
                opt_out_date=doc.terms.opt_out_date,
            ),
            version=doc.version,
            changed_by=doc.changed_by,
            changed_at=doc.changed_at,
            agreed=[AgreedBy(member_id=who, at=at) for who, at in doc.agreed.items()],
        )


class StyleDto(Wire):
    pace: Pace
    sleep: Sleep
    company: Company
    daily_budget_minor: Annotated[int, Field(gt=0, le=INT64_MAX)]


class ContactDto(Wire):
    name: PersonName
    email: Annotated[str, StringConstraints(min_length=3, max_length=MAX_EMAIL)]
    relation: Annotated[str, StringConstraints(max_length=40)] = ""
    sees_plan: bool = True
    code: str | None = Field(
        default=None, description="For the link that you send them, so they can say yes. Ignored in a request"
    )
    alerts_go_to: str | None = Field(
        default=None, description="Their account's address, once they said yes. Ignored in a request"
    )


class PersonalDto(Wire):
    """Your own part of the trip. Nobody else in the crew ever sees it."""

    style: StyleDto | None = None
    check_in: CheckInWhen | None = None
    contacts: Annotated[list[ContactDto], Field(max_length=10)] = []

    @staticmethod
    def of(doc: PersonalDocument) -> "PersonalDto":
        style = doc.style
        return PersonalDto(
            style=StyleDto(
                pace=style.pace,
                sleep=style.sleep,
                company=style.company,
                daily_budget_minor=style.daily_budget,
            )
            if style
            else None,
            check_in=doc.check_in,
            contacts=[
                ContactDto(
                    name=c.name,
                    email=c.email,
                    relation=c.relation,
                    sees_plan=c.sees_plan,
                    code=c.code,
                    alerts_go_to=c.account_email,
                )
                for c in doc.contacts
            ],
        )

    def to_document(self, own_email: str) -> PersonalDocument:
        contacts: dict[str, ContactDocument] = {}
        for c in self.contacts:
            email = normalise_email(c.email)
            if email == own_email:
                raise DomainError("You cannot be your own safety contact. Pick someone else.")
            if email in contacts:
                raise DomainError(f"{email} is on your list twice.")
            contacts[email] = ContactDocument(
                c.name.strip(), email, c.relation.strip(), c.sees_plan, code=new_join_code()
            )
        style = self.style
        return PersonalDocument(
            style=StyleDocument(style.pace, style.sleep, style.company, style.daily_budget_minor)
            if style
            else None,
            check_in=self.check_in,
            contacts=tuple(contacts.values()),
        )


class CreateTripRequest(Wire):
    """The body of ``POST /api/trips``. Whoever sends it becomes the trip's first admin."""

    name: PersonName
    destination: Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"\S")] | None = None
    start_date: IsoDate
    end_date: IsoDate
    home_currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] = "INR"
    kind: TripKind = "group"
    invites: Annotated[list[PersonName], Field(max_length=30)] = []
    agreement: AgreementTermsDto | None = None
    your_setup: PersonalDto | None = None


class InviteRequest(Wire):
    name: PersonName


class Member(Wire):
    id: str
    name: str
    role: Role
    removed: bool


class Invite(Wire):
    id: str
    name: str
    invited_by: str


class JoinLink(Wire):
    code: str
    expires_at: dt.datetime


class TripResponse(Wire):
    id: str
    kind: TripKind
    name: str
    destination: str | None = None
    home_currency: str
    start_date: dt.date
    end_date: dt.date
    created_by: str
    members: list[Member]
    invites: list[Invite]
    agreement: AgreementResponse | None = None
    you: str | None = Field(
        default=None, description="Which member is asking. Missing for a visitor to the demo"
    )
    your_setup: PersonalDto | None = Field(default=None, description="Only ever your own")
    join_link: JoinLink | None = Field(default=None, description="Only admins get this")

    @staticmethod
    def of(trip: TripDocument, you: str | None) -> "TripResponse":
        """Emails and account ids are left out on purpose: the crew never needs them."""
        me = next((m for m in trip.members if m.id == you), None)
        link = trip.join_link if me is not None and me.role == "admin" else None
        return TripResponse(
            id=trip.id,
            kind=trip.kind,
            name=trip.name,
            destination=trip.destination,
            home_currency=trip.home_currency,
            start_date=trip.start_date,
            end_date=trip.end_date,
            created_by=trip.created_by,
            members=[Member(id=m.id, name=m.name, role=m.role, removed=m.removed) for m in trip.members],
            invites=[Invite(id=i.id, name=i.name, invited_by=i.invited_by) for i in trip.invites],
            agreement=AgreementResponse.of(trip.agreement) if trip.agreement else None,
            you=you,
            your_setup=PersonalDto.of(me.personal) if me and me.personal else None,
            join_link=JoinLink(code=link.code, expires_at=link.expires_at) if link else None,
        )


JoinCode = Annotated[str, StringConstraints(min_length=1, max_length=100)]


class LookAtInviteRequest(Wire):
    code: JoinCode


class JoinRequest(Wire):
    code: JoinCode
    invite_id: Annotated[str, StringConstraints(max_length=100)] | None = Field(
        default=None, description="Which waiting name is you, so the trip does not wait for you twice"
    )


class InvitePreview(Wire):
    """What someone holding a join link may see before they join: enough to know it is the right trip."""

    trip_name: str
    destination: str | None = None
    start_date: dt.date
    end_date: dt.date
    invited_by: str
    people: int
    waiting_for: list[Invite] = Field(description="Names an admin added. Empty until you sign in")
    already_in: str | None = Field(default=None, description="The trip's id, when you are in it already")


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
