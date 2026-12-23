"""Joining a trip with a link (ADR-0024).

An admin shares one link per trip. Whoever opens it sees which trip it is,
signs in, and joins as crew. Knowing the code is the invitation, so it is long
and random, it runs out, and an admin can replace or stop it.
"""

import uuid
from dataclasses import replace
from datetime import datetime

from caravan.domain.errors import DomainError
from caravan.domain.trips import JOIN_LINK_LIFETIME, new_join_code
from caravan.persistence.accounts import Account
from caravan.persistence.documents import JoinLinkDocument, MemberDocument, TripDocument, now
from caravan.persistence.mongo import TripRepository
from caravan.services.access import TripAccess
from caravan.services.changes import MAX_PEOPLE, TripChanges, admin_names, people_in
from caravan.services.errors import JoinLinkNotValid, NotAllowed
from caravan.services.schemas import Invite, InvitePreview, TripResponse


def new_join_link(created_by: str, at: datetime) -> JoinLinkDocument:
    return JoinLinkDocument(new_join_code(), created_by, at + JOIN_LINK_LIFETIME)


class JoinService:
    def __init__(self, trips: TripRepository) -> None:
        self._trips = trips
        self._changes = TripChanges(trips)

    async def new_link(self, access: TripAccess) -> TripResponse:
        """Make a fresh link. The old one stops working at that moment."""

        def change(trip: TripDocument, actor: str) -> TripDocument:
            return replace(trip, join_link=new_join_link(actor, now()))

        return await self._changes.as_admin(access, change)

    async def stop_link(self, access: TripAccess) -> TripResponse:
        def change(trip: TripDocument, actor: str) -> TripDocument:
            return replace(trip, join_link=None) if trip.join_link else trip

        return await self._changes.as_admin(access, change)

    async def look(self, code: str, account: Account | None) -> InvitePreview:
        """Which trip is this? Looking never joins: chat apps open links by themselves to draw a preview."""
        trip = await self._trip_for(code)
        member = trip.member_for(account.id) if account else None
        inviter = next((m.name for m in trip.members if m.id == _link(trip, code).created_by), "An admin")
        return InvitePreview(
            trip_name=trip.name,
            destination=trip.destination,
            start_date=trip.start_date,
            end_date=trip.end_date,
            invited_by=inviter,
            people=sum(not m.removed for m in trip.members),
            waiting_for=[Invite(id=i.id, name=i.name, invited_by=i.invited_by) for i in trip.invites]
            if account
            else [],
            already_in=trip.id if member else None,
        )

    async def join(self, account: Account, code: str, invite_id: str | None) -> TripResponse:
        """Come in as crew. Pressing twice is harmless: the second time finds you already in."""
        me = MemberDocument(id=str(uuid.uuid4()), name=account.name, account_id=account.id)

        def change(trip: TripDocument) -> TripDocument:
            if trip.member_for(account.id):
                return trip
            _link(trip, code)  # an admin may have stopped it a moment ago
            if any(m.account_id == account.id for m in trip.members):
                raise NotAllowed(f"You were removed from this trip. Ask {admin_names(trip)} to add you back.")
            invites = tuple(i for i in trip.invites if i.id != invite_id)
            if people_in(replace(trip, invites=invites)) >= MAX_PEOPLE:
                raise DomainError(f"This trip is full. It can have at most {MAX_PEOPLE} people.")
            # A solo trip is a group of one. With you in it, it is a group.
            return replace(trip, kind="group", members=(*trip.members, me), invites=invites)

        trip = await self._changes.save(await self._trip_for(code), change)
        member = trip.member_for(account.id)
        assert member is not None
        return TripResponse.of(trip, member.id)

    async def _trip_for(self, code: str) -> TripDocument:
        trip = await self._trips.find_by_join_code(code)
        if trip is None:
            raise JoinLinkNotValid
        _link(trip, code)
        return trip


def _link(trip: TripDocument, code: str) -> JoinLinkDocument:
    link = trip.join_link
    if link is None or link.code != code or link.expires_at <= now():
        raise JoinLinkNotValid
    return link
