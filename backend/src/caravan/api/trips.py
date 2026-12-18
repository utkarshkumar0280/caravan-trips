"""Reading a trip, and working out who owes whom."""

from fastapi import APIRouter, Request

from caravan.api.errors import TripNotFound
from caravan.api.schemas import BalancesResponse, TransferDto, TripResponse
from caravan.domain.ledger import Charge, net_balances, settle_up
from caravan.domain.money import Money
from caravan.persistence.documents import PAID, ExpenseDocument, TripDocument
from caravan.persistence.mongo import ExpenseRepository, TripRepository


async def require_trip(trips: TripRepository, trip_id: str) -> TripDocument:
    """Find a trip or answer 404, so no caller has to repeat that check."""
    trip = await trips.find_by_id(trip_id)
    if trip is None:
        raise TripNotFound(trip_id)
    return trip


class TripService:
    def __init__(self, trips: TripRepository, expenses: ExpenseRepository) -> None:
        self._trips = trips
        self._expenses = expenses

    async def get(self, trip_id: str) -> TripResponse:
        return TripResponse.of(await require_trip(self._trips, trip_id))

    async def balances(self, trip_id: str) -> BalancesResponse:
        """The server's answer is the one that counts. Planned expenses are left out:
        nobody should owe money for an estimate."""
        trip = await require_trip(self._trips, trip_id)
        currency = trip.home_currency
        charges = [
            _to_charge(expense, currency)
            for expense in await self._expenses.find_by_trip(trip_id)
            if expense.status == PAID
        ]
        # Settlements arrive with the data model in step 2, so there are no payments yet.
        net = net_balances(currency, [m.id for m in trip.members], charges)
        return BalancesResponse(
            currency=currency,
            net_minor={member_id: money.minor_units for member_id, money in net.items()},
            transfers=[
                TransferDto(sender=t.sender, receiver=t.receiver, amount_minor=t.amount.minor_units)
                for t in settle_up(net)
            ],
        )


def _to_charge(expense: ExpenseDocument, currency: str) -> Charge:
    shares = {member_id: Money(minor, currency) for member_id, minor in expense.shares.items()}
    return Charge(expense.paid_by, Money(expense.amount.minor_units, currency), shares)


router = APIRouter(prefix="/api/trips/{trip_id}", tags=["trips"])


def _service(request: Request) -> TripService:
    service: TripService = request.app.state.trip_service
    return service


@router.get("")
async def get_trip(trip_id: str, request: Request) -> TripResponse:
    return await _service(request).get(trip_id)


@router.get("/balances")
async def get_balances(trip_id: str, request: Request) -> BalancesResponse:
    return await _service(request).balances(trip_id)
