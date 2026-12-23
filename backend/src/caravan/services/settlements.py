"""Writing down that someone paid someone back. No money moves here: this is only the note of it."""

import datetime as dt
import hashlib
import uuid
from collections.abc import Callable
from dataclasses import dataclass

from caravan.domain.errors import DomainError
from caravan.domain.money import Money
from caravan.persistence.documents import SettlementDocument
from caravan.persistence.mongo import SettlementRepository
from caravan.services.access import TripAccess
from caravan.services.expenses import require_member
from caravan.services.items import ItemService, member_of, now_millis
from caravan.services.schemas import CreateSettlementRequest, SettlementResponse


@dataclass(frozen=True, slots=True)
class Recorded:
    settlement: SettlementResponse
    replayed: bool


class SettlementService(ItemService[SettlementDocument]):
    """Anyone in the trip may record a payment, not only the two people in it. A payment is
    never edited: delete the wrong one and record the right one."""

    def __init__(
        self, settlements: SettlementRepository, clock: Callable[[], dt.datetime] = now_millis
    ) -> None:
        super().__init__(settlements, SettlementResponse.of, clock)

    async def list_for_trip(self, access: TripAccess) -> list[SettlementResponse]:
        return [SettlementResponse.of(doc) for doc in await self._list(access)]

    async def record(self, access: TripAccess, key: str, request: CreateSettlementRequest) -> Recorded:
        trip = access.trip
        who = member_of(access)
        request_hash = hashlib.sha256(request.model_dump_json(by_alias=True).encode("utf-8")).hexdigest()

        def build() -> SettlementDocument:
            require_member(trip, request.sender)
            require_member(trip, request.receiver)
            if request.sender == request.receiver:
                raise DomainError("Someone cannot pay themselves back")
            return SettlementDocument(
                id=str(uuid.uuid4()),
                trip_id=trip.id,
                idempotency_key=key,
                request_hash=request_hash,
                created_at=self._clock(),
                added_by=who,
                date=request.date,
                sender=request.sender,
                receiver=request.receiver,
                amount=Money(request.amount_minor, trip.home_currency),
                note=request.note.strip() if request.note else None,
            )

        settlement, replayed = await self._create(access, key, request_hash, build)
        return Recorded(SettlementResponse.of(settlement), replayed)

    async def delete(self, access: TripAccess, settlement_id: str, key: str, based_on: int) -> None:
        await self._delete(access, settlement_id, key, based_on)
