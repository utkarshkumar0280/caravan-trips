"""Keys that let an outside assistant read trips (ADR-0014). We keep only a fingerprint."""

import datetime as dt
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from pymongo import ASCENDING

from caravan.persistence.mongo import Database

ASSISTANT_KEYS = "assistantKeys"


@dataclass(frozen=True, slots=True)
class AssistantKey:
    id: str
    """What the page calls it by. It opens nothing."""
    account_id: str
    name: str
    created_at: dt.datetime
    expires_at: dt.datetime
    last_used_at: dt.datetime | None = None

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "AssistantKey":
        return AssistantKey(
            id=doc["keyId"],
            account_id=doc["accountId"],
            name=doc["name"],
            created_at=doc["createdAt"],
            expires_at=doc["expiresAt"],
            last_used_at=doc.get("lastUsedAt"),
        )


async def ensure_key_indexes(db: Database) -> None:
    await db[ASSISTANT_KEYS].create_index([("accountId", ASCENDING)], name="account_id")
    await db[ASSISTANT_KEYS].create_index(
        [("expiresAt", ASCENDING)], expireAfterSeconds=0, name="remove_old_keys"
    )


class AssistantKeyRepository:
    def __init__(self, db: Database) -> None:
        self._keys = db[ASSISTANT_KEYS]

    async def insert(self, fingerprint: str, key: AssistantKey) -> None:
        await self._keys.insert_one(
            {
                "_id": fingerprint,
                "keyId": key.id,
                "accountId": key.account_id,
                "name": key.name,
                "createdAt": key.created_at,
                "expiresAt": key.expires_at,
            }
        )

    async def of_account(self, account_id: str, now: dt.datetime) -> list[AssistantKey]:
        mine = {"accountId": account_id, "expiresAt": {"$gt": now}}
        found = await self._keys.find(mine).sort("createdAt", ASCENDING).to_list()
        return [AssistantKey.from_bson(doc) for doc in found]

    async def use(self, fingerprint: str, now: dt.datetime) -> AssistantKey | None:
        """Find a key that still works, and write down that it was used."""
        doc = await self._keys.find_one_and_update(
            {"_id": fingerprint, "expiresAt": {"$gt": now}}, {"$set": {"lastUsedAt": now}}
        )
        return AssistantKey.from_bson(doc) if doc else None

    async def delete(self, account_id: str, key_id: str) -> None:
        await self._keys.delete_one({"accountId": account_id, "keyId": key_id})
