"""Expenses, and the payments that settle them, over HTTP."""

from typing import Annotated

from fastapi import APIRouter, Header, Path, Query, Request, Response
from fastapi.responses import JSONResponse

from caravan.api.access import Access
from caravan.services.expenses import ExpenseService
from caravan.services.schemas import (
    ChangeExpenseRequest,
    CreateExpenseRequest,
    CreateSettlementRequest,
    ExpenseResponse,
    SettlementResponse,
    Wire,
)
from caravan.services.settlements import SettlementService

IDEMPOTENCY_KEY = "Idempotency-Key"
REPLAYED = "Idempotent-Replayed"

Key = Annotated[str, Header(alias=IDEMPOTENCY_KEY, min_length=8, max_length=100)]
ItemId = Annotated[
    str, Path(max_length=100, description="Its id, or the Idempotency-Key it was created with")
]
BasedOn = Annotated[int, Query(alias="basedOnVersion", ge=1, description="The version you were looking at")]

RULES: dict[int | str, dict[str, str]] = {
    400: {"description": "Bad shape"},
    422: {"description": "A trip rule is broken"},
}
CHANGED: dict[int | str, dict[str, str]] = {
    409: {"description": "Someone else changed it first. ``current`` is how it looks now"}
}

NOT_YOURS: dict[int | str, dict[str, str]] = {
    403: {"description": "Only whoever added it, or an admin, can do this"}
}

router = APIRouter(prefix="/api/trips/{trip_id}", tags=["money"])


def _expenses(request: Request) -> ExpenseService:
    service: ExpenseService = request.app.state.expense_service
    return service


def _settlements(request: Request) -> SettlementService:
    service: SettlementService = request.app.state.settlement_service
    return service


def _created(item: Wire, location: str, *, replayed: bool) -> JSONResponse:
    return JSONResponse(
        item.model_dump(by_alias=True, exclude_none=True, mode="json"),
        status_code=201,
        headers={"Location": location, REPLAYED: "true" if replayed else "false"},
    )


@router.get("/expenses", response_model_exclude_none=True)
async def list_expenses(access: Access, request: Request) -> list[ExpenseResponse]:
    """Every shared expense, and your own private ones."""
    return await _expenses(request).list_for_trip(access)


@router.post("/expenses", status_code=201, response_model=ExpenseResponse, responses=RULES)
async def create_expense(
    access: Access, body: CreateExpenseRequest, request: Request, idempotency_key: Key
) -> JSONResponse:
    """Add an expense. Send a fresh UUID as ``Idempotency-Key`` for each new expense,
    and the same key again on a retry."""
    result = await _expenses(request).create(access, idempotency_key, body)
    location = f"/api/trips/{access.trip.id}/expenses/{result.expense.id}"
    return _created(result.expense, location, replayed=result.replayed)


@router.put("/expenses/{expense_id}", response_model_exclude_none=True, responses=RULES | CHANGED | NOT_YOURS)
async def change_expense(
    access: Access, expense_id: ItemId, body: ChangeExpenseRequest, request: Request, idempotency_key: Key
) -> ExpenseResponse:
    """Only for whoever added it, or an admin. Save the whole expense as it should be now.
    A new key for each change, the same one on a retry."""
    return await _expenses(request).change(access, expense_id, idempotency_key, body)


@router.delete("/expenses/{expense_id}", status_code=204, responses=CHANGED | NOT_YOURS)
async def delete_expense(
    access: Access, expense_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    await _expenses(request).delete(access, expense_id, idempotency_key, based_on_version)
    return Response(status_code=204)


@router.get("/settlements", response_model_exclude_none=True)
async def list_settlements(access: Access, request: Request) -> list[SettlementResponse]:
    return await _settlements(request).list_for_trip(access)


@router.post("/settlements", status_code=201, response_model=SettlementResponse, responses=RULES)
async def record_settlement(
    access: Access, body: CreateSettlementRequest, request: Request, idempotency_key: Key
) -> JSONResponse:
    """Note that one traveller paid another back. This app never moves money itself."""
    result = await _settlements(request).record(access, idempotency_key, body)
    location = f"/api/trips/{access.trip.id}/settlements/{result.settlement.id}"
    return _created(result.settlement, location, replayed=result.replayed)


@router.delete("/settlements/{settlement_id}", status_code=204, responses=CHANGED)
async def delete_settlement(
    access: Access, settlement_id: ItemId, request: Request, idempotency_key: Key, based_on_version: BasedOn
) -> Response:
    await _settlements(request).delete(access, settlement_id, idempotency_key, based_on_version)
    return Response(status_code=204)
