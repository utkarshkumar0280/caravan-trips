"""Remembers what a text means as a list of numbers, so that it is worked out only once.

This is a store for things that can be made again, not data of a trip. The key is a
fingerprint of the model and the text, so to find an entry you need the text itself: nobody
can look up a trip here. A changed comment has another fingerprint, so there is nothing to
keep in step. MongoDB throws an entry away 30 days after it was last used.
"""

import datetime as dt
import hashlib
from collections.abc import Mapping, Sequence

from bson.binary import Binary, BinaryVectorDtype
from pymongo import ASCENDING, UpdateOne

from caravan.persistence.mongo import Database

MEANINGS = "meanings"
KEPT_FOR = dt.timedelta(days=30)


async def ensure_meaning_indexes(db: Database) -> None:
    await db[MEANINGS].create_index(
        [("usedAt", ASCENDING)], expireAfterSeconds=int(KEPT_FOR.total_seconds()), name="unused_ttl"
    )


class MeaningRepository:
    def __init__(self, db: Database) -> None:
        self._meanings = db[MEANINGS]

    async def find(self, model: str, texts: Sequence[str]) -> dict[str, list[float]]:
        """The ones we know already, by text."""
        by_id = {_id(model, text): text for text in texts}
        ids = list(by_id)
        found = await self._meanings.find({"_id": {"$in": ids}}).to_list()
        if found:
            now = dt.datetime.now(dt.UTC)
            await self._meanings.update_many({"_id": {"$in": ids}}, {"$set": {"usedAt": now}})
        return {by_id[doc["_id"]]: list(doc["vector"].as_vector().data) for doc in found}

    async def save(self, model: str, vectors: Mapping[str, Sequence[float]]) -> None:
        now = dt.datetime.now(dt.UTC)
        writes = [
            UpdateOne(
                {"_id": _id(model, text)},
                {"$set": {"vector": _packed(vector), "usedAt": now}},
                upsert=True,
            )
            for text, vector in vectors.items()
        ]
        if writes:
            await self._meanings.bulk_write(writes, ordered=False)


def _id(model: str, text: str) -> str:
    return hashlib.sha256(f"{model}\0{text}".encode()).hexdigest()


def _packed(vector: Sequence[float]) -> Binary:
    """Four bytes for each number instead of eight."""
    return Binary.from_vector(list(vector), BinaryVectorDtype.FLOAT32)
