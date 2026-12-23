"""Ask Caravan over HTTP. It can answer and draft, and never save (ADR-0019)."""

import asyncio
import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Request
from pydantic import Field, StringConstraints

from caravan.ai.assistant import Answer, Books, Desk, NoAnswer, Said, ask
from caravan.ai.settings import AiSettings
from caravan.api.access import Access
from caravan.api.auth import SignedInAccount
from caravan.persistence.accounts import ThrottleRepository
from caravan.services.errors import NotAllowed
from caravan.services.items import member_of
from caravan.services.schemas import CreateExpenseRequest, IsoDate, Wire

router = APIRouter(tags=["ask"])


class AiState(Wire):
    on: bool
    leaves: Literal["google"] | None = Field(
        default=None, description="Who else reads the questions, and the parts of the trip they are about"
    )


class Turn(Wire):
    question: Annotated[str, StringConstraints(max_length=1000)]
    answer: Annotated[str, StringConstraints(max_length=2000)]


class AskRequest(Wire):
    question: Annotated[str, StringConstraints(min_length=1, max_length=1000, pattern=r"\S")]
    earlier: list[Turn] = Field(default=[], max_length=6)
    today: IsoDate = Field(description="The day where the person is. The server may still be in yesterday")
    may_leave: bool = Field(default=False, description="They read who else gets this, and said it is fine")


class DraftResponse(Wire):
    """Send ``request`` to ``POST /expenses`` to save it. Until then it is only a suggestion."""

    request: CreateExpenseRequest
    shares_minor: dict[str, int]


class AskResponse(Wire):
    text: str
    looked_at: list[Literal["expenses", "plan", "bookings", "checklists", "crew"]]
    draft: DraftResponse | None = None
    left_today: int

    @staticmethod
    def of(answer: Answer, left: int) -> "AskResponse":
        draft = answer.draft
        return AskResponse(
            text=answer.text,
            looked_at=answer.looked_at,
            draft=DraftResponse(request=draft.request, shares_minor=draft.shares) if draft else None,
            left_today=left,
        )


class AskedEnough(Exception):
    def __init__(self) -> None:
        super().__init__("That was the last question for today. Tomorrow you can ask again.")


@router.get("/api/ask", response_model_exclude_none=True)
async def ai_state(_: SignedInAccount, request: Request) -> AiState:
    """Whether there is anyone to ask. The web app shows nothing when there is not."""
    settings: AiSettings = request.app.state.ai_settings
    on = request.app.state.ai_model is not None
    return AiState(on=on, leaves="google" if on and settings.leaves_this_computer else None)


@router.post(
    "/api/trips/{trip_id}/ask",
    response_model_exclude_none=True,
    responses={429: {"description": "No more questions today"}, 503: {"description": "Nobody answers"}},
)
async def ask_caravan(
    access: Access, account: SignedInAccount, body: AskRequest, request: Request
) -> AskResponse:
    state = request.app.state
    settings: AiSettings = state.ai_settings
    member = member_of(access)
    if state.ai_model is None:
        raise NoAnswer
    if settings.leaves_this_computer and not body.may_leave:
        raise NotAllowed("Your question would go to Google. Please say first that this is fine.")

    throttles: ThrottleRepository = state.throttles
    now = dt.datetime.now(dt.UTC)
    count, _ = await throttles.count(f"ask:{account.id}", now, dt.timedelta(days=1))
    if count > settings.questions_a_day:
        raise AskedEnough

    books = Books(
        state.trip_service,
        state.expense_service,
        state.plan_service,
        state.booking_service,
        state.checklist_service,
        state.comment_service,
        state.ai_meanings,
    )
    me = next(m for m in access.trip.members if m.id == member)
    desk = Desk(books, access, me, body.today)
    earlier = [Said(t.question, t.answer) for t in body.earlier]
    try:
        async with asyncio.timeout(settings.longest_seconds):
            answer = await ask(state.ai_model, desk, body.question, earlier)
    except TimeoutError as e:
        raise NoAnswer from e
    return AskResponse.of(answer, settings.questions_a_day - count)
