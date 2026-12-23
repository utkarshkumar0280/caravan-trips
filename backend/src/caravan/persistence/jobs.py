"""Emails that still have to go out, in a collection of their own (ADR-0010).

An email can fail: the mail server is busy, or our own server restarts at the wrong
moment. So nothing is sent on the spot. It is written down first, and the clock sends
it, again and again until it worked.
"""

import datetime as dt
from collections.abc import Mapping
from contextlib import suppress
from dataclasses import dataclass
from typing import Any

from pymongo import ASCENDING, ReturnDocument
from pymongo.errors import DuplicateKeyError

from caravan.persistence.mongo import JOBS, Database
from caravan.telemetry import where_we_are

KEPT_FOR = dt.timedelta(days=7)
"""A finished job stays this long, so that "who was told?" has an answer. Then MongoDB deletes it."""


@dataclass(frozen=True, slots=True)
class EmailJob:
    """``id`` says what it is, like "check-in 7, step 2, to Mum". So writing the same email down
    twice makes one. ``about`` finds every email of one check-in."""

    id: str
    about: str
    to: str
    subject: str
    body: str
    run_at: dt.datetime
    give_up_at: dt.datetime
    """A reminder for a check-in is worth nothing an hour later. An alarm still is."""
    attempts: int = 0
    trace: str | None = None
    """The trace that wrote it down, so that sending it shows up there too."""

    @staticmethod
    def from_bson(doc: Mapping[str, Any]) -> "EmailJob":
        return EmailJob(
            id=doc["_id"],
            about=doc["about"],
            to=doc["to"],
            subject=doc["subject"],
            body=doc["body"],
            run_at=doc["runAt"],
            give_up_at=doc["giveUpAt"],
            attempts=int(doc["attempts"]),
            trace=doc.get("trace"),
        )


async def ensure_job_indexes(db: Database) -> None:
    await db[JOBS].create_index([("state", ASCENDING), ("runAt", ASCENDING)], name="state_run_at")
    await db[JOBS].create_index([("about", ASCENDING)], name="about")
    # MongoDB deletes them by itself, this long after they ended.
    await db[JOBS].create_index(
        [("endedAt", ASCENDING)], expireAfterSeconds=int(KEPT_FOR.total_seconds()), name="ended_ttl"
    )


class JobRepository:
    def __init__(self, db: Database) -> None:
        self._jobs = db[JOBS]

    async def write_down(self, job: EmailJob) -> None:
        """Doing it twice is harmless: the second time finds it there."""
        doc = {
            "about": job.about,
            "to": job.to,
            "subject": job.subject,
            "body": job.body,
            "state": "waiting",
            "runAt": job.run_at,
            "giveUpAt": job.give_up_at,
            "attempts": 0,
            **({"trace": here} if (here := where_we_are()) else {}),
        }
        with suppress(DuplicateKeyError):  # another copy of the API wrote it down at the same instant
            await self._jobs.update_one({"_id": job.id}, {"$setOnInsert": doc}, upsert=True)

    async def take(self, now: dt.datetime, lease: dt.timedelta) -> EmailJob | None:
        """Take one that is ready. If we crash while sending it, it is ready again after the lease."""
        doc = await self._jobs.find_one_and_update(
            {"state": "waiting", "runAt": {"$lte": now}},
            {"$set": {"runAt": now + lease}, "$inc": {"attempts": 1}},
            sort=[("runAt", ASCENDING)],
            return_document=ReturnDocument.AFTER,
        )
        return EmailJob.from_bson(doc) if doc else None

    async def end(self, job_id: str, state: str, now: dt.datetime) -> None:
        """``sent`` or ``given-up``. The words of the email are private, so they go at once."""
        await self._jobs.update_one(
            {"_id": job_id}, {"$set": {"state": state, "endedAt": now}, "$unset": {"body": "", "subject": ""}}
        )

    async def try_again(self, job_id: str, at: dt.datetime) -> None:
        await self._jobs.update_one({"_id": job_id, "state": "waiting"}, {"$set": {"runAt": at}})

    async def call_off(self, about: str, now: dt.datetime) -> None:
        """You are fine, so what was not sent yet need not go."""
        await self._jobs.update_many(
            {"about": about, "state": "waiting"},
            {"$set": {"state": "called-off", "endedAt": now}, "$unset": {"body": "", "subject": ""}},
        )

    async def may_have_reached(self, about: str, prefix: str) -> list[str]:
        """Addresses that got such an email, or may have: a try that failed halfway can still arrive."""
        cursor = self._jobs.find({"about": about, "attempts": {"$gt": 0}}, {"to": 1})
        return sorted({doc["to"] async for doc in cursor if doc["_id"].startswith(prefix)})
