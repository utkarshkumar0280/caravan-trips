"""Every safety contact gets a link of their own, to say yes with (ADR-0010)."""

from caravan.domain.trips import new_join_code
from caravan.persistence.mongo import TRIPS, Database


async def run(db: Database) -> None:
    without_one = {"members.personal.contacts": {"$elemMatch": {"code": {"$exists": False}}}}
    async for trip in db[TRIPS].find(without_one):
        for member in trip["members"]:
            for contact in member.get("personal", {}).get("contacts", []):
                contact.setdefault("code", new_join_code())
        # Only if nobody changed the trip meanwhile. If someone did, the next start tries again.
        saved = await db[TRIPS].update_one(
            {"_id": trip["_id"], "version": trip["version"]},
            {"$set": {"members": trip["members"]}, "$inc": {"version": 1}},
        )
        if saved.modified_count == 0:
            raise RuntimeError("A trip changed while its contacts got their links. Start again.")
