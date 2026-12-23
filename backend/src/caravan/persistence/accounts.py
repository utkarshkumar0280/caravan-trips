"""Accounts, sign-in links, sessions and the counters that slow abuse down (ADR-0022).

Four small collections. MongoDB clears three of them by itself through TTL
indexes ("delete this document once its date has passed"). It only sweeps
about once a minute, so every query checks the date as well.
"""

import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from pymongo import ASCENDING, ReturnDocument
from pymongo.errors import DuplicateKeyError

from caravan.domain.trips import TripKind
from caravan.persistence.mongo import Database

ACCOUNTS = "accounts"
SIGN_IN_LINKS = "signInLinks"
SESSIONS = "sessions"
THROTTLES = "throttles"

KEEP_OLD_LINKS = timedelta(days=1)
"""Kept a little longer, so an old link can say "expired" instead of "never heard of it"."""


@dataclass(frozen=True, slots=True)
class Account:
    id: str
    email: str
    name: str

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "Account":
        return Account(id=doc["_id"], email=doc["email"], name=doc["name"])


@dataclass(frozen=True, slots=True)
class SignInLink:
    """An emailed link. ``id`` is the fingerprint of its secret, never the secret."""

    id: str
    email: str
    name: str | None
    kind: TripKind | None
    expires_at: datetime
    used_at: datetime | None = None

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "SignInLink":
        return SignInLink(
            id=doc["_id"],
            email=doc["email"],
            name=doc.get("name"),
            kind=doc.get("kind"),
            expires_at=doc["expiresAt"],
            used_at=doc.get("usedAt"),
        )


async def ensure_account_indexes(db: Database) -> None:
    await db[ACCOUNTS].create_index([("email", ASCENDING)], unique=True, name="email_unique")
    await db[SIGN_IN_LINKS].create_index(
        [("expiresAt", ASCENDING)],
        expireAfterSeconds=int(KEEP_OLD_LINKS.total_seconds()),
        name="remove_old_links",
    )
    await db[SESSIONS].create_index(
        [("expiresAt", ASCENDING)], expireAfterSeconds=0, name="remove_old_sessions"
    )
    await db[THROTTLES].create_index(
        [("expiresAt", ASCENDING)], expireAfterSeconds=0, name="remove_old_throttles"
    )


class AccountRepository:
    def __init__(self, db: Database) -> None:
        self._accounts = db[ACCOUNTS]

    async def find(self, account_id: str) -> Account | None:
        doc = await self._accounts.find_one({"_id": account_id})
        return Account.from_bson(doc) if doc else None

    async def find_or_create(self, email: str, name: str, now: datetime) -> tuple[Account, bool]:
        """The account for this email, and whether it was made just now.

        One write does both, so two links clicked at once cannot make two accounts.
        """
        new = {"_id": str(uuid.uuid4()), "name": name, "createdAt": now, "schemaVersion": 1}
        try:
            result = await self._accounts.update_one({"email": email}, {"$setOnInsert": new}, upsert=True)
            created = result.upserted_id is not None
        except DuplicateKeyError:
            created = False  # the other click won the race; read what it saved
        doc = await self._accounts.find_one({"email": email})
        if doc is None:
            raise RuntimeError("The account was just saved, but it cannot be read back")
        return Account.from_bson(doc), created


class SignInLinkRepository:
    def __init__(self, db: Database) -> None:
        self._links = db[SIGN_IN_LINKS]

    async def insert(self, link: SignInLink, now: datetime) -> None:
        doc = {
            "_id": link.id,
            "email": link.email,
            "name": link.name,
            "kind": link.kind,
            "createdAt": now,
            "expiresAt": link.expires_at,
            "usedAt": None,
        }
        await self._links.insert_one(doc)

    async def find(self, link_id: str) -> SignInLink | None:
        doc = await self._links.find_one({"_id": link_id})
        return SignInLink.from_bson(doc) if doc else None

    async def use(self, link_id: str, now: datetime) -> SignInLink | None:
        """Mark the link used and return it, or ``None`` if it is used, too old or unknown.

        Checking and marking are one database write. Two clicks at the same
        instant cannot both pass the check before either is marked.
        """
        doc = await self._links.find_one_and_update(
            {"_id": link_id, "usedAt": None, "expiresAt": {"$gt": now}},
            {"$set": {"usedAt": now}},
            return_document=ReturnDocument.AFTER,
        )
        return SignInLink.from_bson(doc) if doc else None


class SessionRepository:
    def __init__(self, db: Database) -> None:
        self._sessions = db[SESSIONS]

    async def insert(self, session_id: str, account_id: str, now: datetime, expires_at: datetime) -> None:
        await self._sessions.insert_one(
            {"_id": session_id, "accountId": account_id, "createdAt": now, "expiresAt": expires_at}
        )

    async def account_id(self, session_id: str, now: datetime) -> str | None:
        doc = await self._sessions.find_one({"_id": session_id, "expiresAt": {"$gt": now}}, {"accountId": 1})
        return str(doc["accountId"]) if doc else None

    async def extend(self, session_id: str, now: datetime, expires_at: datetime) -> None:
        # The date check matters: a session that just ended must not come back to life.
        await self._sessions.update_one(
            {"_id": session_id, "expiresAt": {"$gt": now}}, {"$set": {"expiresAt": expires_at}}
        )

    async def delete(self, session_id: str) -> None:
        await self._sessions.delete_one({"_id": session_id})


class ThrottleRepository:
    """Counters shared by every copy of the API, because they live in the database."""

    def __init__(self, db: Database) -> None:
        self._throttles = db[THROTTLES]

    async def claim(self, key: str, now: datetime, wait: timedelta) -> datetime | None:
        """Take the next turn for this key, or say when the next turn is.

        ``None`` means "go ahead". Of two requests at once, only one gets it.
        """
        try:
            await self._throttles.update_one(
                {"_id": key, "expiresAt": {"$lte": now}}, {"$set": {"expiresAt": now + wait}}, upsert=True
            )
        except DuplicateKeyError:
            # The key exists and its date is still ahead, so the insert was refused.
            doc = await self._throttles.find_one({"_id": key})
            return doc["expiresAt"] if doc else now + wait
        return None

    async def count(self, key: str, now: datetime, window: timedelta) -> tuple[int, datetime]:
        """Count one more hit in the current window. Returns the count and when the window ends."""
        seconds = int(window.total_seconds())
        bucket = int(now.timestamp()) // seconds
        ends = datetime.fromtimestamp((bucket + 1) * seconds, tz=now.tzinfo)
        doc = await self._throttles.find_one_and_update(
            {"_id": f"{key}:{bucket}"},
            {"$inc": {"hits": 1}, "$setOnInsert": {"expiresAt": ends}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return int(doc["hits"]) if doc else 1, ends
