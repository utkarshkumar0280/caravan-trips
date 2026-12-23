"""What a trip looks like to a machine that may read it.

Ask Caravan's model and outside assistants (``caravan.mcp``) read a trip through these
functions and nothing else. They use the normal services with the access of one person, so
a machine sees what that person sees. **None of them changes anything.**
"""

import datetime as dt
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Literal

from caravan.ai.search import Meanings, find
from caravan.ai.words import say_money
from caravan.persistence.documents import MemberDocument
from caravan.services.access import TripAccess
from caravan.services.expenses import ExpenseService
from caravan.services.planning import BookingService, ChecklistService, CommentService, PlanService
from caravan.services.schemas import CreateExpenseRequest
from caravan.services.trips import TripService
from caravan.telemetry import step

MOST_LINES = 80
"""A small model loses its way in a long text, and a free key counts every word."""

type Page = Literal["expenses", "plan", "bookings", "checklists", "crew"]


@dataclass(frozen=True, slots=True)
class Draft:
    """An expense that nobody saved yet."""

    request: CreateExpenseRequest
    shares: dict[str, int]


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


async def who_owes_whom(desk: Desk) -> str:
    """Who has to pay whom, and how much, to be even. Exact and up to date."""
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


async def list_expenses(desk: Desk) -> str:
    """Everything about money that was spent: who paid for what (the hostel, a taxi, dinner), when, how
    much, who shares it, and the total. Newest first."""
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


async def list_plans(desk: Desk) -> str:
    """What happens on each day, in order: plans, and the buses, trains and hotels of that day."""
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


async def list_bookings(desk: Desk) -> str:
    """Places to stay, trains, buses, flights and tickets: when, for whom, and whether it is booked.
    Not who paid for them: that is in list_expenses."""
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


async def list_checklists(desk: Desk) -> str:
    """Packing, documents and jobs: each thing, and who has packed or done it and who has not."""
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


async def search_notes(desk: Desk, looking_for: str) -> str:
    """Search what people WROTE: comments, and the notes on plans, bookings, expenses and lists. For
    everything else than amounts and times: decisions, opinions, codes, addresses, who said what."""
    desk.searched = True
    with step("tool search_notes"):
        written = await _all_written(desk)
        # The model leaves things out when it repeats a question, so we search for both.
        question = f"{looking_for} {(desk.typed.splitlines() or [''])[0]}"
        best = await find(question, [w.line for w in written], desk.books.meanings)
    if not best:
        return desk.show("crew", [], "Nobody wrote anything about that.")
    for page in dict.fromkeys(written[i].page for i in best):
        desk.show(page, [], "")
    return desk.show(written[best[0]].page, [written[i].line for i in best], "")


READS = (who_owes_whom, list_expenses, list_plans, list_bookings, list_checklists)
"""Every page that can be read whole. ``search_notes`` needs words to look for."""


def _by_time(day: tuple[dt.date, str | None, str]) -> tuple[dt.date, str]:
    return day[0], day[1] or "99"


def _at(time: str | None) -> str:
    return f" at {time}" if time else ""


def _if(before: str, value: object) -> str:
    return f"{before}{value}" if value else ""
