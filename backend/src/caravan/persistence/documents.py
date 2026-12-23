"""What a trip and an expense look like inside MongoDB.

The field names are the same camelCase names the Java version wrote, so a
database filled by the old backend keeps working with this one. Two details
are on purpose:

* Money and shares are written as ``Int64``. PyMongo would store a small
  Python ``int`` as a 32-bit number; forcing 64 bits keeps every amount the
  same BSON type, as ADR-0001 says (``NumberLong`` in the shell).
* A calendar date is stored as midnight UTC, because BSON has no date-only
  type. It is turned back into a plain date when read.
"""

import datetime as dt
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, ClassVar

from bson.int64 import Int64

from caravan.domain.money import Money
from caravan.domain.ordering import sorted_by_id
from caravan.domain.roles import Role
from caravan.domain.split import Equal, Exact, SplitRule, Weighted
from caravan.domain.trips import (
    AgreementTerms,
    CheckInWhen,
    Company,
    Pace,
    Sleep,
    TripKind,
)
from caravan.persistence.items import Bson, TripItem

PAID = "paid"
PLANNED = "planned"


def now() -> datetime:
    """This moment, to the second. MongoDB drops anything below a millisecond, so without
    this the first answer and every later one would differ by a hair."""
    return datetime.now(UTC).replace(microsecond=0)


def date_to_bson(day: dt.date) -> datetime:
    return datetime(day.year, day.month, day.day, tzinfo=UTC)


def date_from_bson(value: datetime) -> dt.date:
    return value.astimezone(UTC).date()


def money_to_bson(money: Money) -> Bson:
    return {"amountMinor": Int64(money.minor_units), "currency": money.currency}


def money_from_bson(doc: Mapping[str, Any]) -> Money:
    return Money(int(doc["amountMinor"]), str(doc["currency"]))


def _longs(values: Mapping[str, int]) -> dict[str, Int64]:
    return {key: Int64(value) for key, value in values.items()}


def _ints(values: Mapping[str, Any]) -> dict[str, int]:
    return sorted_by_id({str(key): int(value) for key, value in values.items()})


def split_to_bson(rule: SplitRule) -> Bson:
    """Only the field for the rule's own mode is written. Mode names match the API and the web app."""
    match rule:
        case Equal(participants=participants):
            return {"mode": "equal", "participants": list(participants)}
        case Weighted(weights=weights):
            return {"mode": "weighted", "weights": _longs(weights)}
        case Exact(amounts_minor=amounts):
            return {"mode": "exact", "amountsMinor": _longs(amounts)}


def split_from_bson(doc: Mapping[str, Any]) -> SplitRule:
    match doc["mode"]:
        case "equal":
            return Equal(tuple(doc["participants"]))
        case "weighted":
            return Weighted(_ints(doc["weights"]))
        case "exact":
            return Exact(_ints(doc["amountsMinor"]))
        case other:
            raise ValueError(f"Unknown split mode in the database: {other}")


@dataclass(frozen=True, slots=True)
class ContactDocument:
    """Someone to email if this traveller goes quiet.

    They must say yes first, with a Caravan account (ADR-0010). ``code`` is in the link the
    traveller sends them. Once they said yes, ``account_id`` and ``account_email`` are theirs,
    and that address, the one we know works, is where alerts go.
    """

    name: str
    email: str
    relation: str = ""
    sees_plan: bool = True
    code: str = ""
    account_id: str | None = None
    account_email: str | None = None

    def to_bson(self) -> Bson:
        doc: Bson = {
            "name": self.name,
            "email": self.email,
            "relation": self.relation,
            "seesPlan": self.sees_plan,
            "code": self.code,
        }
        if self.account_id is not None and self.account_email is not None:
            doc |= {"accountId": self.account_id, "accountEmail": self.account_email}
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "ContactDocument":
        return ContactDocument(
            name=doc["name"],
            email=doc["email"],
            relation=doc["relation"],
            sees_plan=doc["seesPlan"],
            code=doc["code"],
            account_id=doc.get("accountId"),
            account_email=doc.get("accountEmail"),
        )


@dataclass(frozen=True, slots=True)
class StyleDocument:
    pace: Pace
    sleep: Sleep
    company: Company
    daily_budget: int
    """In minor units of the trip's home currency."""


@dataclass(frozen=True, slots=True)
class PersonalDocument:
    """One traveller's private part of a trip: their budget, and who should know they are safe.

    It is only ever shown to the traveller it belongs to. The rest of the crew
    must not see someone's budget, or their mother's email address.
    """

    style: StyleDocument | None = None
    check_in: CheckInWhen | None = None
    contacts: tuple[ContactDocument, ...] = ()

    def to_bson(self) -> Bson:
        doc: Bson = {"contacts": [c.to_bson() for c in self.contacts]}
        if self.style is not None:
            doc["style"] = {
                "pace": self.style.pace,
                "sleep": self.style.sleep,
                "company": self.style.company,
                "dailyBudget": Int64(self.style.daily_budget),
            }
        if self.check_in is not None:
            doc["checkIn"] = self.check_in
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "PersonalDocument":
        style = doc.get("style")
        return PersonalDocument(
            style=StyleDocument(style["pace"], style["sleep"], style["company"], int(style["dailyBudget"]))
            if style
            else None,
            check_in=doc.get("checkIn"),
            contacts=tuple(ContactDocument.from_bson(c) for c in doc["contacts"]),
        )


@dataclass(frozen=True, slots=True)
class MemberDocument:
    """A traveller, embedded in the trip because the list is small and edited with it.

    ``account_id`` links the traveller to the person who signs in. The demo's four
    friends have none. ``removed`` people stay in the list, so old expenses still
    add up (ADR-0020).
    """

    id: str
    name: str
    role: Role = "crew"
    account_id: str | None = None
    removed: bool = False
    personal: PersonalDocument | None = None

    def to_bson(self) -> Bson:
        doc: Bson = {"id": self.id, "name": self.name, "role": self.role, "removed": self.removed}
        if self.account_id is not None:
            doc["accountId"] = self.account_id
        if self.personal is not None:
            doc["personal"] = self.personal.to_bson()
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "MemberDocument":
        return MemberDocument(
            id=doc["id"],
            name=doc["name"],
            role=doc.get("role", "crew"),
            account_id=doc.get("accountId"),
            removed=bool(doc.get("removed", False)),
            personal=PersonalDocument.from_bson(doc["personal"]) if "personal" in doc else None,
        )


@dataclass(frozen=True, slots=True)
class JoinLinkDocument:
    """The one link that lets friends in, like a WhatsApp group's. Making a new one kills the old.

    The code itself is kept, not a fingerprint as for sign-in links, because an
    admin must be able to copy the same link again tomorrow. It opens one trip
    as crew and nothing else, it runs out, and an admin can stop it.
    """

    code: str
    created_by: str
    expires_at: datetime

    def to_bson(self) -> Bson:
        return {"code": self.code, "createdBy": self.created_by, "expiresAt": self.expires_at}

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "JoinLinkDocument":
        return JoinLinkDocument(doc["code"], doc["createdBy"], doc["expiresAt"])


@dataclass(frozen=True, slots=True)
class AgreementDocument:
    """The money agreement and who has said yes to **this** version of it (ADR-0023).

    A change makes the next version, and only the person who made it has agreed.
    """

    terms: AgreementTerms
    version: int
    changed_by: str
    changed_at: datetime
    agreed: Mapping[str, datetime] = field(default_factory=dict)

    def to_bson(self) -> Bson:
        terms = self.terms
        doc: Bson = {
            "splitRule": terms.split_rule,
            "dropoutRule": terms.dropout_rule,
            "version": self.version,
            "changedBy": self.changed_by,
            "changedAt": self.changed_at,
            "agreed": [{"memberId": who, "at": at} for who, at in self.agreed.items()],
        }
        if terms.per_person_estimate is not None:
            doc["perPersonEstimate"] = Int64(terms.per_person_estimate)
        if terms.deposit is not None:
            doc["deposit"] = Int64(terms.deposit)
        if terms.deposit_due is not None:
            doc["depositDue"] = date_to_bson(terms.deposit_due)
        if terms.opt_out_date is not None:
            doc["optOutDate"] = date_to_bson(terms.opt_out_date)
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "AgreementDocument":
        def amount(name: str) -> int | None:
            return int(doc[name]) if name in doc else None

        def day(name: str) -> dt.date | None:
            return date_from_bson(doc[name]) if name in doc else None

        return AgreementDocument(
            terms=AgreementTerms(
                split_rule=doc["splitRule"],
                dropout_rule=doc["dropoutRule"],
                per_person_estimate=amount("perPersonEstimate"),
                deposit=amount("deposit"),
                deposit_due=day("depositDue"),
                opt_out_date=day("optOutDate"),
            ),
            version=int(doc["version"]),
            changed_by=doc["changedBy"],
            changed_at=doc["changedAt"],
            agreed={a["memberId"]: a["at"] for a in doc["agreed"]},
        )


@dataclass(frozen=True, slots=True)
class InviteDocument:
    """Someone an admin asked along who has not joined yet. They have no share in the money."""

    id: str
    name: str
    invited_by: str
    invited_at: datetime

    def to_bson(self) -> Bson:
        return {"id": self.id, "name": self.name, "invitedBy": self.invited_by, "invitedAt": self.invited_at}

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "InviteDocument":
        return InviteDocument(doc["id"], doc["name"], doc["invitedBy"], doc["invitedAt"])


@dataclass(frozen=True, slots=True)
class CreationKey:
    """Which request made this trip, so a retry finds it instead of making a second one (ADR-0003)."""

    account_id: str
    key: str
    request_hash: str


@dataclass(frozen=True, slots=True)
class TripDocument:
    """A trip and its crew. What is planned for it is in ``plan_documents.py``.

    ``version`` goes up by one with every change. A change says which version it
    started from, so two people acting at once cannot undo each other.
    """

    SCHEMA_VERSION = 3

    id: str
    name: str
    home_currency: str
    start_date: dt.date
    end_date: dt.date
    members: tuple[MemberDocument, ...]
    created_by: str
    destination: str | None = None
    invites: tuple[InviteDocument, ...] = ()
    created_from: CreationKey | None = None
    kind: TripKind = "group"
    agreement: AgreementDocument | None = None
    join_link: JoinLinkDocument | None = None
    version: int = 1
    schema_version: int = SCHEMA_VERSION

    def has_member(self, member_id: str) -> bool:
        """Removed people count: an expense from before they left must still save."""
        return any(member.id == member_id for member in self.members)

    def member_for(self, account_id: str) -> MemberDocument | None:
        """The traveller this signed-in person is, unless they were removed."""
        for member in self.members:
            if member.account_id == account_id and not member.removed:
                return member
        return None

    @property
    def roles(self) -> dict[str, Role]:
        return {member.id: member.role for member in self.members}

    @property
    def removed(self) -> frozenset[str]:
        return frozenset(member.id for member in self.members if member.removed)

    def changeable_bson(self) -> Bson:
        """The parts that change after the trip is made. ``TripRepository.save`` writes these."""
        doc: Bson = {
            "kind": self.kind,
            "members": [m.to_bson() for m in self.members],
            "invites": [i.to_bson() for i in self.invites],
        }
        if self.agreement is not None:
            doc["agreement"] = self.agreement.to_bson()
        if self.join_link is not None:
            doc["joinLink"] = self.join_link.to_bson()
        return doc

    def to_bson(self) -> Bson:
        doc: Bson = {
            "_id": self.id,
            "name": self.name,
            "homeCurrency": self.home_currency,
            "startDate": date_to_bson(self.start_date),
            "endDate": date_to_bson(self.end_date),
            "createdBy": self.created_by,
            **self.changeable_bson(),
            "version": self.version,
            "schemaVersion": self.schema_version,
        }
        if self.destination is not None:
            doc["destination"] = self.destination
        if self.created_from is not None:
            doc["createdFrom"] = {
                "accountId": self.created_from.account_id,
                "key": self.created_from.key,
                "requestHash": self.created_from.request_hash,
            }
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "TripDocument":
        made = doc.get("createdFrom")
        return TripDocument(
            id=doc["_id"],
            name=doc["name"],
            home_currency=doc["homeCurrency"],
            start_date=date_from_bson(doc["startDate"]),
            end_date=date_from_bson(doc["endDate"]),
            members=tuple(MemberDocument.from_bson(m) for m in doc["members"]),
            created_by=doc["createdBy"],
            destination=doc.get("destination"),
            invites=tuple(InviteDocument.from_bson(i) for i in doc.get("invites", ())),
            created_from=CreationKey(made["accountId"], made["key"], made["requestHash"]) if made else None,
            kind=doc["kind"],
            agreement=AgreementDocument.from_bson(doc["agreement"]) if "agreement" in doc else None,
            join_link=JoinLinkDocument.from_bson(doc["joinLink"]) if "joinLink" in doc else None,
            version=int(doc["version"]),
            schema_version=int(doc["schemaVersion"]),
        )


@dataclass(frozen=True, slots=True, kw_only=True)
class ExpenseDocument(TripItem):
    """One expense. Expenses get their own collection, not an array inside the trip,
    because they grow without limit and four people add them at once.

    * ``original`` is what was paid, in the currency it was paid in.
    * ``fx_rate`` is the exact rate used to convert it, as a string, or None
      when it was already in the trip's home currency (ADR-0001).
    * ``amount`` is the same expense in the trip's home currency.
    * ``split`` is the rule; ``shares`` is what the domain worked out from it,
      stored beside it for cheap reads (ADR-0002).
    * ``solo_extra`` is the part paid only because you were alone, in the home currency.
    * ``private`` ones are seen only by the person who added them.
    """

    SCHEMA_VERSION: ClassVar[int] = 2

    description: str
    category: str
    date: dt.date
    status: str
    paid_by: str
    original: Money
    fx_rate: str | None
    amount: Money
    split: SplitRule
    shares: Mapping[str, int] = field(hash=False)
    note: str | None = None
    solo_extra: int | None = None
    private: bool = False

    def to_bson(self) -> Bson:
        doc: Bson = {
            **TripItem.to_bson(self),
            "description": self.description,
            "category": self.category,
            "date": date_to_bson(self.date),
            "status": self.status,
            "paidBy": self.paid_by,
            "original": money_to_bson(self.original),
            "amount": money_to_bson(self.amount),
            "split": split_to_bson(self.split),
            "shares": _longs(self.shares),
            "private": self.private,
            "schemaVersion": self.SCHEMA_VERSION,
        }
        if self.fx_rate is not None:
            doc["fxRate"] = self.fx_rate
        if self.note is not None:
            doc["note"] = self.note
        if self.solo_extra is not None:
            doc["soloExtra"] = Int64(self.solo_extra)
        return doc

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "ExpenseDocument":
        return ExpenseDocument(
            **TripItem.label(doc),
            description=doc["description"],
            category=doc["category"],
            date=date_from_bson(doc["date"]),
            status=doc["status"],
            paid_by=doc["paidBy"],
            original=money_from_bson(doc["original"]),
            fx_rate=doc.get("fxRate"),
            amount=money_from_bson(doc["amount"]),
            split=split_from_bson(doc["split"]),
            shares=_ints(doc["shares"]),
            note=doc.get("note"),
            solo_extra=int(doc["soloExtra"]) if "soloExtra" in doc else None,
            private=bool(doc["private"]),
        )


@dataclass(frozen=True, slots=True, kw_only=True)
class SettlementDocument(TripItem):
    """Money one traveller handed another to settle up, always in the home currency."""

    SCHEMA_VERSION: ClassVar[int] = 1

    date: dt.date
    sender: str
    receiver: str
    amount: Money
    note: str | None = None

    def to_bson(self) -> Bson:
        doc: Bson = {
            **TripItem.to_bson(self),
            "date": date_to_bson(self.date),
            "from": self.sender,
            "to": self.receiver,
            "amount": money_to_bson(self.amount),
            "schemaVersion": self.SCHEMA_VERSION,
        }
        if self.note is not None:
            doc["note"] = self.note
        return doc

    @classmethod
    def from_bson(cls, doc: Mapping[str, Any]) -> "SettlementDocument":
        return SettlementDocument(
            **TripItem.label(doc),
            date=date_from_bson(doc["date"]),
            sender=doc["from"],
            receiver=doc["to"],
            amount=money_from_bson(doc["amount"]),
            note=doc.get("note"),
        )
