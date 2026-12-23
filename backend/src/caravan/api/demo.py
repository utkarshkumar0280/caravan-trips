"""The Himachal trip every visitor sees as the demo.

The member ids match the web app's seed data (``frontend/apps/web/src/data/trip.json``),
so expenses the web app syncs line up with this trip.
"""

import logging
from datetime import date

from caravan.persistence.documents import MemberDocument, TripDocument
from caravan.persistence.mongo import TripRepository

DEMO_TRIP_ID = "himalayan-2026"

log = logging.getLogger(__name__)

DEMO_TRIP = TripDocument(
    id=DEMO_TRIP_ID,
    name="The Himalayan",
    home_currency="INR",
    start_date=date(2026, 12, 21),
    end_date=date(2026, 12, 28),
    created_by="utkarsh",
    members=(
        MemberDocument("utkarsh", "Utkarsh Kumar", role="admin"),
        MemberDocument("ankit", "Ankit Kumar"),
        MemberDocument("aiiyan", "Aiiyan"),
        MemberDocument("pranay", "Pranay Verma"),
    ),
)


async def seed_if_missing(trips: TripRepository, enabled: bool) -> None:
    if not enabled or await trips.exists(DEMO_TRIP_ID):
        return
    await trips.insert(DEMO_TRIP)
    log.info("Created the demo trip %s", DEMO_TRIP_ID)
