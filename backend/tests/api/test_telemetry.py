"""Following a request, and never writing down anything private (ADR-0015)."""

import json
import logging
import re
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from opentelemetry import trace
from opentelemetry.sdk.trace import ReadableSpan, TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from pydantic_ai.exceptions import ModelHTTPError
from pydantic_ai.messages import ModelMessage, ModelResponse
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from caravan.telemetry import _Lines, scrub
from tests.api.conftest import Inbox, Person, SignIn
from tests.api.test_ask import Model, call
from tests.api.test_check_ins import Traveller, _key, yes
from tests.api.test_trip_permissions import create

BROWSER_TRACE = "4bf92f3577b34da6a3ce929d0e0e4736"
_exporter = InMemorySpanExporter()


@pytest.fixture
def spans(client: TestClient) -> Iterator[InMemorySpanExporter]:
    provider = trace.get_tracer_provider()
    assert isinstance(provider, TracerProvider)
    if not getattr(provider, "_tests_listen", False):
        provider.add_span_processor(SimpleSpanProcessor(_exporter))
        provider._tests_listen = True  # type: ignore[attr-defined]
    _exporter.clear()
    yield _exporter
    _exporter.clear()


@pytest.fixture
def solo(app: FastAPI, client: TestClient, sign_in: SignIn, db: Database[Any], inbox: Inbox) -> Traveller:
    return Traveller(app, client, sign_in, db, inbox)


class Printed(logging.Handler):
    """What really ends up on the screen, or in Render's log."""

    def __init__(self) -> None:
        super().__init__()
        self.setFormatter(_Lines(as_json=True))
        self.lines: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.lines.append(self.format(record))

    @property
    def text(self) -> str:
        return "\n".join(self.lines)


@pytest.fixture
def printed() -> Iterator[Printed]:
    handler = Printed()
    logging.getLogger("caravan").addHandler(handler)
    yield handler
    logging.getLogger("caravan").removeHandler(handler)


def named(spans: InMemorySpanExporter, name: str) -> list[ReadableSpan]:
    return [s for s in spans.get_finished_spans() if s.name == name]


def trace_of(span: ReadableSpan) -> str:
    return f"{span.context.trace_id:032x}"


def test_one_request_is_one_trace_from_the_browser_to_mongodb(
    spans: InMemorySpanExporter, sign_in: SignIn, printed: Printed
) -> None:
    utkarsh = sign_in("Utkarsh")
    trip_id = create(utkarsh).json()["id"]
    spans.clear()
    printed.lines.clear()

    header = {"traceparent": f"00-{BROWSER_TRACE}-00f067aa0ba902b7-01"}
    answer = utkarsh.ask("GET", f"/api/trips/{trip_id}/plans", headers=header)

    assert answer.headers["x-trace-id"] == BROWSER_TRACE
    [request] = named(spans, "GET /api/trips/{trip_id}/plans")
    [question] = named(spans, "find plans")
    assert trace_of(request) == trace_of(question) == BROWSER_TRACE
    assert question.parent is not None
    assert question.parent.span_id == request.context.span_id
    [line] = [json.loads(line) for line in printed.lines]
    assert line["says"].startswith("GET /api/trips/{trip_id}/plans 200 in")
    assert line["trace"] == BROWSER_TRACE


def test_when_something_breaks_the_person_gets_the_code_and_the_log_has_the_rest(
    app: FastAPI,
    spans: InMemorySpanExporter,
    sign_in: SignIn,
    printed: Printed,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    utkarsh = sign_in("Utkarsh")

    async def breaks(*_: object) -> None:
        raise DuplicateKeyError('E11000 duplicate key error dup key: { email: "ankit@example.com" }')

    monkeypatch.setattr(app.state.trip_service, "mine", breaks)
    monkeypatch.setattr(utkarsh._client._transport, "raise_server_exceptions", False)
    answer = utkarsh.ask("GET", "/api/trips")

    assert answer.status_code == 500
    problem = answer.json()
    [request] = named(spans, "GET /api/trips")
    assert problem["traceId"] == trace_of(request)
    assert "duplicate" not in answer.text
    [line] = [line for line in map(json.loads, printed.lines) if line["level"] == "ERROR"]
    assert line["trace"] == problem["traceId"]
    assert line["says"].startswith("GET /api/trips broke")
    assert "DuplicateKeyError" in line["says"]
    assert "ankit@example.com" not in line["says"]
    assert request.attributes is not None
    assert request.attributes["error.type"] == "DuplicateKeyError"
    assert "ankit" not in request.to_json()


def test_the_email_joins_the_trace_of_the_click_that_caused_it(
    spans: InMemorySpanExporter, solo: Traveller, sign_in: SignIn
) -> None:
    yes(sign_in("Mum"), solo.codes["Mum"])
    late = solo.due(20)
    solo.tick()
    spans.clear()
    click = solo.ok(late)
    assert [subject for _, subject in solo.tick()] == ["Utkarsh is OK"]
    [email] = named(spans, "send an email")
    assert trace_of(email) == click.headers["x-trace-id"]


def test_nothing_private_is_ever_written_down(
    spans: InMemorySpanExporter,
    solo: Traveller,
    sign_in: SignIn,
    inbox: Inbox,
    printed: Printed,
    app: FastAPI,
) -> None:
    """A whole trip: signing in, a friend who joins, money, a booking, an alarm, the AI, and a key."""
    ankit = sign_in("Ankit")
    link = re.search(r"token=(\S+)", inbox.emails[-1][2])
    assert link is not None
    yes(sign_in("Mum"), solo.codes["Mum"])
    joining = solo.utkarsh.ask("POST", f"{solo.url}/join-link").json()["joinLink"]["code"]
    assert ankit.ask("POST", "/api/join", json={"code": joining}).status_code == 200
    _spend_and_book(solo.utkarsh, solo.url, solo.you)
    solo.due(20)
    solo.tick()
    _ask_caravan(app, solo)
    key = _let_an_assistant_read(solo)
    ankit.ask("GET", "/api/trips?ankit@example.com=PNR8X7QZ")
    ankit.ask("GET", "/api/ankit@example.com/PNR8X7QZ")

    seen = "\n".join(s.to_json() for s in spans.get_finished_spans()) + printed.text
    assert "POST /api/join" in seen
    assert "send an email" in seen
    assert "ask the model" in seen
    assert "tool list_expenses" in seen
    assert "tool list_bookings" in seen
    private = [
        *("utkarsh", "ankit", "mum", "example.com", "kaza", "secret dinner", "pnr8x7qz", "987654", "zebra"),
        *(link.group(1), joining, key, *solo.codes.values()),
        ankit._cookie.split("=", 1)[1],
    ]
    for one in private:
        assert one.lower() not in seen.lower(), f"{one} was written down"


def _ask_caravan(app: FastAPI, solo: Traveller) -> None:
    """A question that is answered, one that is not, and one where the model is down."""

    def down(_: list[ModelMessage], __: AgentInfo) -> ModelResponse:
        raise ModelHTTPError(400, "down", "You asked: is the zebra packed?")

    model = Model()
    question = {"question": "Did the zebra pay for the secret dinner?", "today": "2027-06-02"}
    app.state.ai_model = FunctionModel(model, model_name="played")
    for steps in ((call("list_expenses"), "The zebra did."), [call("list_expenses")] * 20):
        model.will(*steps)
        assert solo.utkarsh.ask("POST", f"{solo.url}/ask", json=question).status_code == 200
    app.state.ai_model = FunctionModel(down, model_name="down")
    assert solo.utkarsh.ask("POST", f"{solo.url}/ask", json=question).status_code == 503


def _let_an_assistant_read(solo: Traveller) -> str:
    """A trip that is there, a trip that is not, and words where the library expects none."""
    made = solo.utkarsh.ask("POST", "/api/assistant-keys", json={"name": "Zebra's laptop"})
    secret: str = made.json()["secret"]
    headers = {
        "Authorization": f"Bearer {secret}",
        "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
    }
    trip = solo.url.rsplit("/", 1)[1]
    answers = []
    for tool, arguments in (
        ("list_bookings", {"trip": trip}),
        ("search_notes", {"trip": trip, "looking_for": "zebra"}),
        ("list_plans", {"trip": "zebra"}),
        ("list_plans", {"trip": ["zebra"]}),
        ("zebra", {}),
    ):
        call = {"name": tool, "arguments": arguments}
        body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": call}
        answers.append(solo.utkarsh.ask("POST", "/api/mcp", json=body, headers=headers).text)
    assert "PNR8X7QZ" in answers[0]
    return secret


def _spend_and_book(person: Person, url: str, you: str) -> None:
    expense = {
        "description": "Secret dinner",
        "category": "food",
        "date": "2027-06-02",
        "status": "paid",
        "paidBy": you,
        "amount": {"amountMinor": 987654, "currency": "INR"},
        "split": {"mode": "equal", "participants": [you]},
    }
    booking = {"type": "stay", "title": "Hostel", "booked": True, "date": "2027-06-02", "who": [you]}
    booking["note"] = "PNR8X7QZ"
    for what, body in (("expenses", expense), ("bookings", booking)):
        answer = person.ask("POST", f"{url}/{what}", json=body, headers=_key())
        assert answer.status_code == 201, answer.text


@pytest.mark.parametrize(
    ("text", "clean"),
    [
        ("refused: ankit.rao+trip@mail.example.co.in", "refused: <email>"),
        (
            "mongodb+srv://caravan-api:hush1@cluster0.x.mongodb.net",
            "mongodb+srv://<password>@cluster0.x.mongodb.net",
        ),
        ("/auth/callback?token=aB3dE5gH7jK9mN1pQ3sT", "/auth/callback?token=<secret>"),
        (
            "trip 99763c0d-54c8-4f08-976c-b5fc1fa2c6d8 is ok",
            "trip 99763c0d-54c8-4f08-976c-b5fc1fa2c6d8 is ok",
        ),
        ("DuplicateIdempotencyKey in TripRepository", "DuplicateIdempotencyKey in TripRepository"),
    ],
)
def test_the_safety_net_catches_what_a_library_lets_slip(text: str, clean: str) -> None:
    assert scrub(text) == clean


def test_online_each_log_line_is_json_with_its_trace() -> None:
    record = logging.LogRecord("caravan.x", logging.ERROR, "", 0, "no luck with %s", ("a@b.example",), None)
    with trace.get_tracer("t").start_as_current_span("s"):
        line = json.loads(_Lines(as_json=True).format(record))
    assert line["says"] == "no luck with <email>"
    assert len(line["trace"]) == 32
