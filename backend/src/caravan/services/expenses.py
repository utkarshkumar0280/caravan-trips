"""Adding, changing and listing expenses. This applies the trip's rules; the domain does the maths."""

import datetime as dt
import uuid
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any

from caravan.domain.errors import DomainError
from caravan.domain.money import FxRate, Money
from caravan.domain.roles import can_change_expense
from caravan.domain.split import shares
from caravan.persistence.documents import ExpenseDocument, TripDocument
from caravan.persistence.mongo import ExpenseRepository
from caravan.services.access import TripAccess
from caravan.services.errors import NotAllowed
from caravan.services.fingerprint import fingerprint
from caravan.services.items import ItemService, member_of, now_millis
from caravan.services.schemas import ChangeExpenseRequest, CreateExpenseRequest, ExpenseResponse


@dataclass(frozen=True, slots=True)
class Created:
    """What happened to a create request: a new expense, or a safe replay of an earlier one."""

    expense: ExpenseResponse
    replayed: bool


class ExpenseService(ItemService[ExpenseDocument]):
    """Every method takes a ``TripAccess``, the proof that somebody checked who is asking.

    Anyone in the trip may add one. Only whoever added it, or an admin, may change or
    delete it (ADR-0020). Each one shows who added it and who changed it last.
    """

    def __init__(self, expenses: ExpenseRepository, clock: Callable[[], dt.datetime] = now_millis) -> None:
        super().__init__(expenses, ExpenseResponse.of, clock)

    def _may_see(self, access: TripAccess, item: ExpenseDocument) -> bool:
        return not item.private or (item.added_by is not None and item.added_by == access.member_id)

    def _check_may_change(self, access: TripAccess, item: ExpenseDocument, *, deleting: bool) -> None:
        if not can_change_expense(access.trip.roles, member_of(access), item.added_by):
            raise NotAllowed(
                f"Only the person who added this expense, or an admin of the trip, can "
                f"{'delete' if deleting else 'change'} it."
            )

    async def list_for_trip(self, access: TripAccess) -> list[ExpenseResponse]:
        return [ExpenseResponse.of(doc) for doc in await self._list(access)]

    def check(self, access: TripAccess, request: CreateExpenseRequest) -> dict[str, int]:
        """Would this be accepted, and who would pay how much? Saves nothing."""
        shares_: dict[str, int] = _checked(access.trip, request, access.member_id)["shares"]
        return shares_

    async def create(
        self, access: TripAccess, idempotency_key: str, request: CreateExpenseRequest
    ) -> Created:
        request_hash = fingerprint(request)

        def build() -> ExpenseDocument:
            return ExpenseDocument(
                id=str(uuid.uuid4()),
                trip_id=access.trip.id,
                idempotency_key=idempotency_key,
                request_hash=request_hash,
                created_at=self._clock(),
                added_by=access.member_id,
                **_checked(access.trip, request, access.member_id),
            )

        expense, replayed = await self._create(access, idempotency_key, request_hash, build)
        return Created(ExpenseResponse.of(expense), replayed)

    async def change(
        self, access: TripAccess, expense_id: str, key: str, request: ChangeExpenseRequest
    ) -> ExpenseResponse:
        def edit(expense: ExpenseDocument) -> ExpenseDocument:
            # Only whoever added it may hide it from the rest.
            mine = access.member_id if expense.added_by == access.member_id else None
            fields = _checked(access.trip, request, mine)
            return replace(expense, deleted=False, **fields)

        changed = await self._change(access, expense_id, key, request.based_on_version, edit)
        return ExpenseResponse.of(changed)

    async def delete(self, access: TripAccess, expense_id: str, key: str, based_on: int) -> None:
        await self._delete(access, expense_id, key, based_on)


def _checked(trip: TripDocument, request: CreateExpenseRequest, owner: str | None) -> dict[str, Any]:
    """Everything a person can type, checked against the trip's rules, and the shares worked out."""
    original = request.amount.to_money()
    if not original.is_positive():
        raise DomainError("An expense must be more than zero")
    fx_rate = _rate_for(original, trip.home_currency, request.fx_rate)
    amount = fx_rate.convert(original) if fx_rate else original
    if not amount.is_positive():
        raise DomainError(f"That is less than the smallest amount in {trip.home_currency}")
    if request.solo_extra_minor is not None and request.solo_extra_minor > amount.minor_units:
        raise DomainError("The extra for being alone cannot be more than the expense")

    rule = request.split.to_rule()
    require_member(trip, request.paid_by)
    for member_id in rule.member_ids:
        require_member(trip, member_id)
    if request.private and {request.paid_by, *rule.member_ids} != {owner}:
        raise DomainError("Only an expense you paid, for yourself alone, can be private")

    return {
        "description": request.description.strip(),
        "category": request.category,
        "date": request.date,
        "status": request.status,
        "paid_by": request.paid_by,
        "original": original,
        "fx_rate": fx_rate.rate_string() if fx_rate else None,
        "amount": amount,
        "split": rule,
        "shares": {member_id: share.minor_units for member_id, share in shares(amount, rule).items()},
        "note": request.note.strip() if request.note else None,
        "solo_extra": request.solo_extra_minor,
        "private": request.private,
    }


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


def require_member(trip: TripDocument, member_id: str) -> None:
    """Removed people count, so what happened before they left can still be put right."""
    if not trip.has_member(member_id):
        raise DomainError(f"{member_id} is not on this trip")
