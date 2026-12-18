"""Adding and listing expenses.

The router only deals with HTTP. ``ExpenseService`` applies the rules, and
the domain does the maths.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Header, Request
from fastapi.responses import JSONResponse

from caravan.api.errors import IdempotencyKeyReused
from caravan.api.fingerprint import fingerprint
from caravan.api.schemas import CreateExpenseRequest, ExpenseResponse
from caravan.api.trips import require_trip
from caravan.domain.errors import DomainError
from caravan.domain.money import FxRate, Money
from caravan.domain.split import shares
from caravan.persistence.documents import ExpenseDocument, TripDocument
from caravan.persistence.mongo import DuplicateIdempotencyKey, ExpenseRepository, TripRepository

IDEMPOTENCY_KEY = "Idempotency-Key"
REPLAYED = "Idempotent-Replayed"


@dataclass(frozen=True, slots=True)
class Created:
    """What happened to a create request: a new expense, or a safe replay of an earlier one."""

    expense: ExpenseResponse
    replayed: bool


def _now_millis() -> datetime:
    # MongoDB keeps milliseconds. Trim here so the first answer and a replay match exactly.
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


class ExpenseService:
    def __init__(
        self,
        trips: TripRepository,
        expenses: ExpenseRepository,
        clock: Callable[[], datetime] = _now_millis,
    ) -> None:
        self._trips = trips
        self._expenses = expenses
        self._clock = clock

    async def list_for_trip(self, trip_id: str) -> list[ExpenseResponse]:
        await require_trip(self._trips, trip_id)
        return [ExpenseResponse.of(doc) for doc in await self._expenses.find_by_trip(trip_id)]

    async def create(self, trip_id: str, idempotency_key: str, request: CreateExpenseRequest) -> Created:
        trip = await require_trip(self._trips, trip_id)
        request_hash = fingerprint(request)

        # ADR-0003: a phone that lost signal will send the same request again.
        # The same key with the same body returns the first answer, unchanged.
        earlier = await self._expenses.find_by_key(trip_id, idempotency_key)
        if earlier is not None:
            return self._replay(earlier, request_hash)

        expense = self._build(trip, idempotency_key, request_hash, request)
        try:
            return Created(ExpenseResponse.of(await self._expenses.insert(expense)), replayed=False)
        except DuplicateIdempotencyKey:
            # Two copies of the same request arrived at once and the other one won.
            # The unique index stopped the duplicate; answer with the winner.
            winner = await self._expenses.find_by_key(trip_id, idempotency_key)
            if winner is None:
                raise RuntimeError(
                    "The unique index said this key exists, but it cannot be read back"
                ) from None
            return self._replay(winner, request_hash)

    @staticmethod
    def _replay(earlier: ExpenseDocument, request_hash: str) -> Created:
        if earlier.request_hash != request_hash:
            raise IdempotencyKeyReused
        return Created(ExpenseResponse.of(earlier), replayed=True)

    def _build(
        self, trip: TripDocument, idempotency_key: str, request_hash: str, request: CreateExpenseRequest
    ) -> ExpenseDocument:
        original = request.amount.to_money()
        if not original.is_positive():
            raise DomainError("An expense must be more than zero")
        fx_rate = _rate_for(original, trip.home_currency, request.fx_rate)
        amount = fx_rate.convert(original) if fx_rate else original

        rule = request.split.to_rule()
        _require_member(trip, request.paid_by)
        for member_id in rule.member_ids:
            _require_member(trip, member_id)
        split_shares = {member_id: share.minor_units for member_id, share in shares(amount, rule).items()}

        return ExpenseDocument(
            id=str(uuid.uuid4()),
            trip_id=trip.id,
            idempotency_key=idempotency_key,
            request_hash=request_hash,
            description=request.description.strip(),
            category=request.category,
            date=request.date,
            status=request.status,
            paid_by=request.paid_by,
            original=original,
            fx_rate=fx_rate.rate_string() if fx_rate else None,
            amount=amount,
            split=rule,
            shares=split_shares,
            created_at=self._clock(),
        )


def _rate_for(original: Money, home: str, rate: str | None) -> FxRate | None:
    """ADR-0001: a foreign amount needs the rate used at entry; a home amount must not have one."""
    foreign = original.currency != home
    if foreign and rate is None:
        raise DomainError(
            f"An expense in {original.currency} needs the exchange rate to {home} "
            'that was used, such as "2.4512"'
        )
    if not foreign and rate is not None:
        raise DomainError(f"This expense is already in {home}, so it takes no exchange rate")
    return FxRate.of(original.currency, home, rate) if foreign and rate is not None else None


def _require_member(trip: TripDocument, member_id: str) -> None:
    if not trip.has_member(member_id):
        raise DomainError(f"{member_id} is not on this trip")


router = APIRouter(prefix="/api/trips/{trip_id}/expenses", tags=["expenses"])


def _service(request: Request) -> ExpenseService:
    service: ExpenseService = request.app.state.expense_service
    return service


@router.get("", response_model_exclude_none=True)
async def list_expenses(trip_id: str, request: Request) -> list[ExpenseResponse]:
    return await _service(request).list_for_trip(trip_id)


@router.post(
    "",
    status_code=201,
    response_model=ExpenseResponse,
    responses={400: {"description": "Bad shape"}, 422: {"description": "A trip rule is broken"}},
)
async def create_expense(
    trip_id: str,
    body: CreateExpenseRequest,
    request: Request,
    idempotency_key: Annotated[str, Header(alias=IDEMPOTENCY_KEY, min_length=8, max_length=100)],
) -> JSONResponse:
    """Add an expense. Send a fresh UUID as ``Idempotency-Key`` for each new expense,
    and the same key again on a retry."""
    result = await _service(request).create(trip_id, idempotency_key, body)
    return JSONResponse(
        result.expense.model_dump(by_alias=True, exclude_none=True, mode="json"),
        status_code=201,
        headers={
            "Location": f"/api/trips/{trip_id}/expenses/{result.expense.id}",
            REPLAYED: "true" if result.replayed else "false",
        },
    )
