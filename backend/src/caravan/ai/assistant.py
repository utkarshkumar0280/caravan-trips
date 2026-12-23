"""One question in, one checked answer out.

How it goes: we give the model the question and a few **tools**, which are plain Python
functions. It may ask for one ("show me the money"), we run it with the access of the
person who asks, and it reads the result. Then it writes its answer, we check that, and
only then does somebody see it.
"""

import datetime as dt
import re
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from decimal import Decimal
from functools import cache
from importlib.resources import files
from typing import Annotated, Literal

from pydantic import Field
from pydantic_ai import Agent, ModelRetry, RunContext
from pydantic_ai.exceptions import ModelAPIError, UnexpectedModelBehavior, UsageLimitExceeded
from pydantic_ai.messages import ModelMessage, ModelRequest, ModelResponse, TextPart, UserPromptPart
from pydantic_ai.models import Model
from pydantic_ai.settings import ModelSettings
from pydantic_ai.usage import UsageLimits

from caravan.ai.desk import READS, Desk, Draft, Page, search_notes
from caravan.ai.words import (
    amounts_in,
    claims,
    found_nothing,
    means_everybody,
    names,
    numbers_in,
    read_money,
    say_money,
    who,
)
from caravan.domain.errors import DomainError
from caravan.services.schemas import CreateExpenseRequest, MoneyDto, SplitDto
from caravan.telemetry import step

PROMPT = "trip_chat.v1"
"""A prompt has a version, like code. Change the words, and it becomes v2, with its test scores."""

type Category = Literal["food", "stay", "transport", "activity", "shopping", "other"]


class NoAnswer(Exception):
    """The model could not be reached, or took too long."""


@dataclass(frozen=True, slots=True)
class Said:
    """An earlier question and its answer, so that "and split it three ways" makes sense."""

    question: str
    answer: str


@dataclass(slots=True)
class Answer:
    text: str
    looked_at: list[Page]
    draft: Draft | None


agent = Agent(deps_type=Desk, output_type=str, retries=3, defer_model_check=True)


@cache
def _prompt() -> str:
    return (files("caravan.ai.prompts") / f"{PROMPT}.md").read_text(encoding="utf-8")


@agent.instructions
def _instructions(ctx: RunContext[Desk]) -> str:
    trip = ctx.deps.access.trip
    return _prompt().format(
        today=f"{ctx.deps.today:%A} {ctx.deps.today}",
        trip=trip.name,
        where=f" to {trip.destination}" if trip.destination else "",
        start=trip.start_date,
        end=trip.end_date,
        currency=trip.home_currency,
        people=names(trip),
        you=ctx.deps.me.name,
    )


# ---- The tools ----


def _offer(read: Callable[[Desk], Awaitable[str]]) -> None:
    async def tool(ctx: RunContext[Desk]) -> str:
        return await read(ctx.deps)

    agent.tool(name=read.__name__, description=read.__doc__)(tool)


for _read in READS:
    _offer(_read)


@agent.tool(name="search_notes", description=search_notes.__doc__)
async def _search(
    ctx: RunContext[Desk],
    looking_for: Annotated[str, Field(description="What to look for, in a few words of the question")],
) -> str:
    return await search_notes(ctx.deps, looking_for)


@agent.tool
async def draft_expense(
    ctx: RunContext[Desk],
    what: Annotated[str, Field(description="What it was for, in a few words: Dinner")],
    amount: Annotated[str, Field(description="The amount exactly as the person said it: 1,200")],
    paid_by: Annotated[str, Field(description="The name of who paid, or me")],
    shared_by: Annotated[
        list[str],
        Field(
            description='Leave it EMPTY for everybody, like "for all of us" or "sabke liye". Otherwise the '
            "names of all who share it. The one who paid is in it too, unless it was only for others"
        ),
    ],
    category: Annotated[
        Category,
        Field(
            description="food: meals, tea, snacks. stay: hotel, hostel, camp. transport: taxi, jeep, bus, "
            "petrol. activity: tickets, guides. shopping: things they bought. other: only if none fits"
        ),
    ],
    date: Annotated[str | None, Field(description="YYYY-MM-DD, only if a day was named")] = None,
) -> str:
    """Write a DRAFT of an expense for the person to check. It is NOT saved. They press "Add it" for that."""
    desk = ctx.deps
    trip = desk.access.trip
    desk.sent_back = True  # Asking "who is Rahul?" is a fine answer to a sentence like this.
    with step("tool draft_expense"):
        try:
            payer = who(trip, paid_by, desk.me.id)
            everyone = [m.id for m in trip.members if not m.removed]
            named = [] if any(means_everybody(name) for name in shared_by) else shared_by
            sharing = [who(trip, name, desk.me.id).id for name in named]
            money = read_money(amount, trip.home_currency)
            if Decimal(money.to_decimal_string()) not in numbers_in(desk.typed):
                # A note in a booking once told the model to draft 99,999, and it did.
                # Money only comes from the person who asks.
                raise ValueError("The person did not write that amount. Ask them for it, in digits.")
            request = CreateExpenseRequest(
                description=what.strip()[:200],
                category=category,
                date=dt.date.fromisoformat(date) if date else desk.today,
                status="paid",
                paid_by=payer.id,
                amount=MoneyDto.of(money),
                split=SplitDto(mode="equal", participants=list(dict.fromkeys(sharing)) or everyone),
                private=trip.kind == "solo",
            )
            # The same check as a real save, and the shares from the same code.
            shares = desk.books.expenses.check(desk.access, request)
        except (DomainError, ValueError) as e:
            # The model reads this and tries again, or asks the person.
            raise ModelRetry(f"The draft was not made. {e}") from None
    desk.draft = Draft(request, shares)
    each = ", ".join(f"{desk.name(m)} {say_money(part, money.currency)}" for m, part in shares.items())
    text = (
        f"Draft ready, not saved: {request.description}, {say_money(money.minor_units, money.currency)}, "
        f"paid by {desk.name(payer.id)}. Shares: {each}"
    )
    desk.seen.append(text)
    return text


# ---- The check ----


@agent.output_validator
async def _check(ctx: RunContext[Desk], text: str) -> str:
    """Every amount in the answer must be one that we gave, or that the person said."""
    allowed = amounts_in("\n".join(ctx.deps.seen))
    made_up = amounts_in(text) - allowed
    if made_up:
        raise ModelRetry(
            f"These amounts are not in anything you read: {', '.join(sorted(made_up))}. "
            "Use a tool, and repeat its amounts exactly. Do not work out new ones."
        )
    desk = ctx.deps
    if '"arguments"' in text or "<tool" in text:
        # A small model sometimes writes the call down instead of making it.
        raise ModelRetry("That is the text of a tool call. Call the tool itself, then answer in words.")
    if found_nothing(text) and not desk.searched:
        # It gives up before it has searched. So we search, and it reads.
        found = await search_notes(desk, "")
        raise ModelRetry(
            f"A search in what people wrote found this:\n{found}\n"
            "If the answer to the question is in there, give it now, and say who wrote it. "
            "If it is not, say that you couldn't find it."
        )
    says_no = re.search(r"can('|\u2019)t|cannot", text) is not None
    if not (desk.looked_at or desk.draft or desk.sent_back or says_no):
        # A small model likes to say "I couldn't find that" without having looked.
        desk.sent_back = True
        raise ModelRetry(
            "You did not use a tool. If the question is about this trip, look it up now and then answer. "
            "Packing and jobs, and who did them: list_checklists. Who paid what: list_expenses. "
            "Who owes whom: who_owes_whom. Tickets and places to sleep: list_bookings. Days: list_plans. "
            "Anything else somebody wrote: search_notes. "
            "If the question is not about the trip, give the same answer again."
        )
    if claims(text, drafted=desk.draft is not None):
        raise ModelRetry(
            "You did not do that, and nobody asked you in the question. Answer only the question, "
            "and don't say that you did or will do anything."
        )
    if not text.strip():
        raise ModelRetry("Write one to three short sentences.")
    return text.strip()


# ---- Asking ----

NOT_SURE = "I couldn't work that out. Please ask in another way, or look at the page itself."
ONLY_A_DRAFT = "Here is a draft. Please check it. Nothing is saved yet."


async def ask(model: Model, desk: Desk, question: str, earlier: Sequence[Said]) -> Answer:
    desk.seen += [question, *(part for said in earlier for part in (said.question, said.answer))]
    desk.typed = "\n".join([question, *(said.question for said in earlier)])
    history: list[ModelMessage] = []
    for said in earlier:
        history.append(ModelRequest(parts=[UserPromptPart(said.question)]))
        history.append(ModelResponse(parts=[TextPart(said.answer)]))
    with step("ask the model", model=model.model_name, prompt=PROMPT) as span:
        try:
            run = await agent.run(
                question,
                deps=desk,
                model=model,
                message_history=history,
                # The same question should get the same answer. Thinking aloud first makes a
                # small model on a laptop three times slower, for answers this short.
                model_settings=ModelSettings(temperature=0, thinking=False, max_tokens=600),
                usage_limits=UsageLimits(request_limit=7, tool_calls_limit=8),
            )
        except ModelAPIError as e:
            raise NoAnswer from e
        except (UnexpectedModelBehavior, UsageLimitExceeded):
            # It kept making things up, or went round in circles. Better no answer than a wrong one.
            span.set_attribute("caravan.answer", "not sure")
            return Answer(ONLY_A_DRAFT if desk.draft else NOT_SURE, desk.looked_at, desk.draft)
        span.set_attribute("gen_ai.usage.input_tokens", run.usage.input_tokens)
        span.set_attribute("gen_ai.usage.output_tokens", run.usage.output_tokens)
    return Answer(run.output, desk.looked_at, desk.draft)
