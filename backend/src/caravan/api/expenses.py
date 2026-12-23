"""Adding and listing expenses over HTTP."""

from typing import Annotated

from fastapi import APIRouter, Header, Request
from fastapi.responses import JSONResponse

from caravan.api.access import Access
from caravan.services.expenses import ExpenseService
from caravan.services.schemas import CreateExpenseRequest, ExpenseResponse

IDEMPOTENCY_KEY = "Idempotency-Key"
REPLAYED = "Idempotent-Replayed"

router = APIRouter(prefix="/api/trips/{trip_id}/expenses", tags=["expenses"])


def _service(request: Request) -> ExpenseService:
    service: ExpenseService = request.app.state.expense_service
    return service


@router.get("", response_model_exclude_none=True)
async def list_expenses(access: Access, request: Request) -> list[ExpenseResponse]:
    return await _service(request).list_for_trip(access)


@router.post(
    "",
    status_code=201,
    response_model=ExpenseResponse,
    responses={400: {"description": "Bad shape"}, 422: {"description": "A trip rule is broken"}},
)
async def create_expense(
    access: Access,
    body: CreateExpenseRequest,
    request: Request,
    idempotency_key: Annotated[str, Header(alias=IDEMPOTENCY_KEY, min_length=8, max_length=100)],
) -> JSONResponse:
    """Add an expense. Send a fresh UUID as ``Idempotency-Key`` for each new expense,
    and the same key again on a retry."""
    result = await _service(request).create(access, idempotency_key, body)
    return JSONResponse(
        result.expense.model_dump(by_alias=True, exclude_none=True, mode="json"),
        status_code=201,
        headers={
            "Location": f"/api/trips/{access.trip.id}/expenses/{result.expense.id}",
            REPLAYED: "true" if result.replayed else "false",
        },
    )
