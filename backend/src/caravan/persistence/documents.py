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
from typing import Any

from bson.int64 import Int64

from caravan.domain.money import Money
from caravan.domain.ordering import sorted_by_id
from caravan.domain.roles import Role
from caravan.domain.split import Equal, Exact, SplitRule, Weighted

PAID = "paid"
PLANNED = "planned"

type Bson = dict[str, Any]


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

    def to_bson(self) -> Bson:
        doc: Bson = {"id": self.id, "name": self.name, "role": self.role, "removed": self.removed}
        if self.account_id is not None:
            doc["accountId"] = self.account_id
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "MemberDocument":
        return MemberDocument(
            id=doc["id"],
            name=doc["name"],
            role=doc.get("role", "crew"),
            account_id=doc.get("accountId"),
            removed=bool(doc.get("removed", False)),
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
    """A trip and its crew. Step 7 of the build plan adds days, bookings and checklists.

    ``version`` goes up by one with every change to the crew. A change says which
    version it started from, so two admins acting at once cannot undo each other.
    """

    SCHEMA_VERSION = 2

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

    def to_bson(self) -> Bson:
        doc: Bson = {
            "_id": self.id,
            "name": self.name,
            "homeCurrency": self.home_currency,
            "startDate": date_to_bson(self.start_date),
            "endDate": date_to_bson(self.end_date),
            "createdBy": self.created_by,
            "members": [m.to_bson() for m in self.members],
            "invites": [i.to_bson() for i in self.invites],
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
            version=int(doc["version"]),
            schema_version=int(doc["schemaVersion"]),
        )


@dataclass(frozen=True, slots=True)
class ExpenseDocument:
    """One expense. Expenses get their own collection, not an array inside the trip,
    because they grow without limit and four people add them at once.

    * ``original`` is what was paid, in the currency it was paid in.
    * ``fx_rate`` is the exact rate used to convert it, as a string, or None
      when it was already in the trip's home currency (ADR-0001).
    * ``amount`` is the same expense in the trip's home currency.
    * ``split`` is the rule; ``shares`` is what the domain worked out from it,
      stored beside it for cheap reads (ADR-0002).
    * ``idempotency_key`` and ``request_hash`` make a retried request safe:
      the same key never creates a second expense (ADR-0003).
    """

    SCHEMA_VERSION = 1

    id: str
    trip_id: str
    idempotency_key: str
    request_hash: str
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
    created_at: datetime
    added_by: str | None = None
    """The member who typed it in. ``None`` for a visitor to the demo and for older expenses."""
    schema_version: int = SCHEMA_VERSION

    def to_bson(self) -> Bson:
        doc: Bson = {
            "_id": self.id,
            "tripId": self.trip_id,
            "idempotencyKey": self.idempotency_key,
            "requestHash": self.request_hash,
            "description": self.description,
            "category": self.category,
            "date": date_to_bson(self.date),
            "status": self.status,
            "paidBy": self.paid_by,
            "original": money_to_bson(self.original),
            "amount": money_to_bson(self.amount),
            "split": split_to_bson(self.split),
            "shares": _longs(self.shares),
            "createdAt": self.created_at,
            "schemaVersion": self.schema_version,
        }
        if self.fx_rate is not None:
            doc["fxRate"] = self.fx_rate
        if self.added_by is not None:
            doc["addedBy"] = self.added_by
        return doc

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "ExpenseDocument":
        return ExpenseDocument(
            id=doc["_id"],
            trip_id=doc["tripId"],
            idempotency_key=doc["idempotencyKey"],
            request_hash=doc["requestHash"],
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
            created_at=doc["createdAt"].astimezone(UTC),
            added_by=doc.get("addedBy"),
            schema_version=int(doc.get("schemaVersion", 1)),
        )
