"""One question in, one checked answer out.

How it goes: we give the model the question and a few **tools**, which are plain Python
functions. It may ask for one ("show me the money"), we run it with the access of the
person who asks, and it reads the result. Then it writes its answer, we check that, and
only then does somebody see it.
"""

import datetime as dt
import re
from collections.abc import Sequence
from dataclasses import dataclass, field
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

from caravan.ai.search import Meanings, find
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
from caravan.persistence.documents import MemberDocument
from caravan.services.access import TripAccess
from caravan.services.expenses import ExpenseService
from caravan.services.planning import BookingService, ChecklistService, CommentService, PlanService
from caravan.services.schemas import CreateExpenseRequest, MoneyDto, SplitDto
from caravan.services.trips import TripService
from caravan.telemetry import step

PROMPT = "trip_chat.v1"
"""A prompt has a version, like code. Change the words, and it becomes v2, with its test scores."""

MOST_LINES = 80
"""A small model loses its way in a long text, and a free key counts every word."""

type Page = Literal["expenses", "plan", "bookings", "checklists", "crew"]
type Category = Literal["food", "stay", "transport", "activity", "shopping", "other"]


class NoAnswer(Exception):
    """The model could not be reached, or took too long."""


@dataclass(frozen=True, slots=True)
class Said:
    """An earlier question and its answer, so that "and split it three ways" makes sense."""

    question: str
    answer: str


@dataclass(frozen=True, slots=True)
class Draft:
    """An expense that nobody saved yet."""

    request: CreateExpenseRequest
    shares: dict[str, int]


@dataclass(slots=True)
class Answer:
    text: str
    looked_at: list[Page]
    draft: Draft | None


@dataclass(frozen=True, slots=True)
class Books:
    """Where the tools look. The normal services, with their normal rules."""

    trips: TripService
    expenses: ExpenseService
    plans: PlanService
    bookings: BookingService
    checklist: ChecklistService
    comments: CommentService
    meanings: Meanings | None


@dataclass(slots=True)
class Desk:
    """What the tools have in front of them for one question. The model never sees or changes it:
    whose trip it is was decided by the address and the session, before the model woke up."""

    books: Books
    access: TripAccess
    me: MemberDocument
    today: dt.date
    typed: str = ""
    """What the person wrote, in this question and the ones before."""
    seen: list[str] = field(default_factory=list)
    looked_at: list[Page] = field(default_factory=list)
    draft: Draft | None = None
    sent_back: bool = False
    searched: bool = False

    def show(self, page: Page, lines: Sequence[str], nothing: str) -> str:
        """Hand the model a page to read, and remember what was on it."""
        shown = list(lines[:MOST_LINES])
        if len(lines) > MOST_LINES:
            shown.append(f"(and {len(lines) - MOST_LINES} more, not shown)")
        text = "\n".join(shown) or nothing
        self.seen.append(text)
        if page not in self.looked_at:
            self.looked_at.append(page)
        return text

    def name(self, member_id: str) -> str:
        """The person asking is "you", so that the model can read our lines out as they are."""
        if member_id == self.me.id:
            return "you"
        return next((m.name for m in self.access.trip.members if m.id == member_id), "someone who left")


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


@agent.tool
async def who_owes_whom(ctx: RunContext[Desk]) -> str:
    """Who has to pay whom, and how much, to be even. Exact and up to date."""
    desk = ctx.deps
    with step("tool who_owes_whom"):
        now = await desk.books.trips.balances(desk.access)
    yours, others = [], []
    for t in now.transfers:
        sender, receiver = desk.name(t.sender), desk.name(t.receiver)
        amount = say_money(t.amount_minor, now.currency)
        if sender == "you":
            yours.append(f"You owe {receiver} {amount}")
        elif receiver == "you":
            yours.append(f"{sender} owes you {amount}")
        else:
            others.append(f"{sender} owes {receiver} {amount} (nothing to do with you)")
    lines = [*(yours or ["You owe nothing, and nobody owes you"]), *others] if now.transfers else []
    return desk.show("expenses", lines, "Everybody is even. Nobody owes anybody anything.")


@agent.tool
async def list_expenses(ctx: RunContext[Desk]) -> str:
    """Everything about money that was spent: who paid for what (the hostel, a taxi, dinner), when, how
    much, who shares it, and the total. Newest first."""
    desk = ctx.deps
    with step("tool list_expenses"):
        found = await desk.books.expenses.list_for_trip(desk.access)
    lines = []
    for e in sorted(found, key=lambda e: (e.date, e.created_at), reverse=True):
        planned = " (planned, not paid yet)" if e.status == "planned" else ""
        shared = ", ".join(desk.name(m) for m in e.shares_minor)
        amount = say_money(e.amount.amount_minor, e.amount.currency)
        lines.append(
            f"{e.date} {e.description}: {amount} paid by {desk.name(e.paid_by)} for {shared}{planned}"
        )
    total = sum(e.amount.amount_minor for e in found if e.status == "paid")
    if lines:
        lines.insert(0, f"Total spent so far: {say_money(total, desk.access.trip.home_currency)}")
    return desk.show("expenses", lines, "There are no expenses yet.")


@agent.tool
async def list_plans(ctx: RunContext[Desk]) -> str:
    """What happens on each day, in order: plans, and the buses, trains and hotels of that day."""
    desk = ctx.deps
    with step("tool list_plans"):
        plans = await desk.books.plans.list_for_trip(desk.access)
        bookings = await desk.books.bookings.list_for_trip(desk.access)
    # Like the Plan page, which shows bookings on their day. With the plans alone, the model
    # was asked when the bus leaves, and gave the time of something else.
    days = [(p.date, p.time, f"{p.title}{_if(', at ', p.place)}{_if('. Note: ', p.note)}") for p in plans]
    days += [
        (b.date, b.time, f"{b.type} {b.title}{'' if b.booked else ', NOT booked yet'}") for b in bookings
    ]
    lines = [f"{date:%A} {date}{_at(time)}: {what}" for date, time, what in sorted(days, key=_by_time)]
    return desk.show("plan", lines, "Nothing is planned yet.")


@agent.tool
async def list_bookings(ctx: RunContext[Desk]) -> str:
    """Places to stay, trains, buses, flights and tickets: when, for whom, and whether it is booked.
    Not who paid for them: that is in list_expenses."""
    desk = ctx.deps
    with step("tool list_bookings"):
        found = await desk.books.bookings.list_for_trip(desk.access)
    lines = []
    for b in sorted(found, key=lambda b: (b.date, b.time or "99")):
        until = f" until {b.end_date}{_at(b.end_time)}" if b.end_date else ""
        state = "booked" if b.booked else f"NOT booked yet{_if(', book by ', b.book_by)}"
        people = ", ".join(desk.name(m) for m in b.who)
        where = _if(", with ", b.provider) + _if(", at ", b.address)
        lines.append(
            f"{b.type} {b.title}: {b.date:%A} {b.date}{_at(b.time)}{until}, {state}{where}, for {people}"
            f"{_if('. Note: ', b.note)}"
        )
    return desk.show("bookings", lines, "There are no bookings yet.")


@agent.tool
async def list_checklists(ctx: RunContext[Desk]) -> str:
    """Packing, documents and jobs: each thing, and who has packed or done it and who has not."""
    desk = ctx.deps
    with step("tool list_checklists"):
        found = await desk.books.checklist.list_for_trip(desk.access)
    here = [m.id for m in desk.access.trip.members if not m.removed]
    lines = []
    for c in found:
        if c.per_person:
            missing = [desk.name(m) for m in here if m not in c.ticks]
            state = f"still to do for {', '.join(missing)}" if missing else "everybody has it"
        else:
            state = "done" if c.ticks else f"to do{_if(', by ', c.assignee and desk.name(c.assignee))}"
        lines.append(f"{c.group}: {c.text}, {state}{_if(', before ', c.due)}")
    return desk.show("checklists", lines, "The checklists are empty.")


@dataclass(frozen=True, slots=True)
class Written:
    """Something a person wrote, and the page it is on."""

    page: Page
    line: str


COMMENTS_ON: dict[str, Page] = {"trip": "crew", "day": "plan", "booking": "bookings", "expense": "expenses"}


async def _all_written(desk: Desk) -> list[Written]:
    """Everything people wrote that this person may read. The services leave the rest out."""
    books, access = desk.books, desk.access
    bookings = await books.bookings.list_for_trip(access)
    expenses = await books.expenses.list_for_trip(access)
    plans = await books.plans.list_for_trip(access)
    checklist = await books.checklist.list_for_trip(access)
    called = {b.id: b.title for b in bookings} | {e.id: e.description for e in expenses}
    written = []
    for c in await books.comments.list_for_trip(access):
        about = c.about_id if c.about == "day" else called.get(c.about_id or "")
        by = desk.name(c.added_by) if c.added_by else "someone"
        written.append(Written(COMMENTS_ON[c.about], f"{by} wrote{_if(' about ', about)}: {c.text}"))
    written += [Written("plan", f"Note on {p.title}, {p.date}: {p.note}") for p in plans if p.note]
    written += [Written("bookings", f"Note on {b.title}: {b.note}") for b in bookings if b.note]
    written += [Written("expenses", f"Note on {e.description}: {e.note}") for e in expenses if e.note]
    written += [Written("checklists", f"Detail of {c.text}: {c.detail}") for c in checklist if c.detail]
    return written


@agent.tool
async def search_notes(
    ctx: RunContext[Desk],
    looking_for: Annotated[str, Field(description="What to look for, in a few words of the question")],
) -> str:
    """Search what people WROTE: comments, and the notes on plans, bookings, expenses and lists. For
    everything else than amounts and times: decisions, opinions, codes, addresses, who said what."""
    return await _search(ctx.deps, looking_for)


async def _search(desk: Desk, looking_for: str) -> str:
    desk.searched = True
    with step("tool search_notes"):
        written = await _all_written(desk)
        # The model leaves things out when it repeats a question, so we search for both.
        question = f"{looking_for} {desk.typed.splitlines()[0]}"
        best = await find(question, [w.line for w in written], desk.books.meanings)
    if not best:
        return desk.show("crew", [], "Nobody wrote anything about that.")
    for page in dict.fromkeys(written[i].page for i in best):
        desk.show(page, [], "")
    return desk.show(written[best[0]].page, [written[i].line for i in best], "")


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
        found = await _search(desk, "")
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


def _by_time(day: tuple[dt.date, str | None, str]) -> tuple[dt.date, str]:
    return day[0], day[1] or "99"


def _at(time: str | None) -> str:
    return f" at {time}" if time else ""


def _if(before: str, value: object) -> str:
    return f"{before}{value}" if value else ""
