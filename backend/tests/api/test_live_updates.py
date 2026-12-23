"""A friend changes something, and your screen hears about it (ADR-0011).

These run a real server on a real port. The quick test client waits for the end of an
answer, and this answer has no end.
"""

import json
import queue
import socket
import threading
import time
import uuid
from collections.abc import Iterator
from contextlib import contextmanager, suppress
from typing import Any

import httpx
import pytest
import uvicorn
from fastapi import FastAPI
from pymongo.database import Database

from tests.api.conftest import Inbox

type Event = tuple[str, dict[str, Any]]
EVERYTHING: Event = ("look", {"what": ["everything"]})


class Someone:
    def __init__(self, url: str, inbox: Inbox, name: str) -> None:
        self._http = httpx.Client(base_url=url, timeout=10)
        self._http.post("/api/auth/links", json={"email": f"{name.lower()}@example.com", "name": name})
        signed_in = self._http.post("/api/auth/session", json={"token": inbox.last_token()})
        self.account_id: str = signed_in.json()["account"]["id"]
        # Not https here, so the cookie travels by hand.
        self._http.headers["Cookie"] = f"caravan_session={signed_in.cookies['caravan_session']}"
        self._http.cookies.clear()

    def ask(self, method: str, path: str, **more: Any) -> httpx.Response:
        return self._http.request(method, path, **more)

    def add(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        response = self.ask("POST", path, json=body, headers={"Idempotency-Key": str(uuid.uuid4())})
        assert response.status_code == 201, response.text
        return dict(response.json())

    @contextmanager
    def listening(self, trip_id: str) -> Iterator["Ear"]:
        path = f"/api/trips/{trip_id}/live"
        with self._http.stream("GET", path, timeout=httpx.Timeout(10, read=None)) as response:
            assert response.status_code == 200
            assert response.headers["content-type"].startswith("text/event-stream")
            yield Ear(response)
            # Like closing a tab. Without this, the thread that still reads keeps the line open.
            line: socket.socket = response.extensions["network_stream"].get_extra_info("socket")
            with suppress(OSError):  # the server may have hung up already
                line.shutdown(socket.SHUT_RDWR)


class Ear:
    def __init__(self, response: httpx.Response) -> None:
        self._events: queue.Queue[Event | None] = queue.Queue()
        threading.Thread(target=self._read, args=(response,), daemon=True).start()

    def _read(self, response: httpx.Response) -> None:
        name = ""
        try:
            for line in response.iter_lines():
                if line.startswith("event: "):
                    name = line.removeprefix("event: ")
                elif line.startswith("data: "):
                    self._events.put((name, json.loads(line.removeprefix("data: "))))
        except httpx.HTTPError:
            pass  # the test hung up
        self._events.put(None)

    def next(self) -> Event | None:
        """The next event, or ``None`` when the server hung up."""
        return self._events.get(timeout=10)

    def hears_nothing(self) -> bool:
        try:
            self._events.get(timeout=0.7)
        except queue.Empty:
            return True
        return False


@pytest.fixture
def url(app: FastAPI) -> Iterator[str]:
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        port = free.getsockname()[1]
    config = uvicorn.Config(
        app, host="127.0.0.1", port=port, log_level="warning", timeout_graceful_shutdown=1
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run)
    thread.start()
    while not server.started:
        assert thread.is_alive(), "The server did not start"
        time.sleep(0.02)
    time.sleep(0.3)  # the stream from MongoDB opens right after the start
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join(timeout=10)
    assert not thread.is_alive(), "An open line kept the server from stopping"


@pytest.fixture
def crew(url: str, inbox: Inbox, db: Database[dict[str, Any]]) -> tuple[Someone, Someone, str, str]:
    """Utkarsh and Ankit in one trip, the trip's id, and Ankit's member id."""
    utkarsh, ankit = Someone(url, inbox, "Utkarsh"), Someone(url, inbox, "Ankit")
    trip = utkarsh.add(
        "/api/trips",
        {"kind": "group", "name": "Spiti", "startDate": "2027-06-01", "endDate": "2027-06-08"},
    )
    link = utkarsh.ask("POST", f"/api/trips/{trip['id']}/join-link").json()["joinLink"]["code"]
    joined = ankit.ask("POST", "/api/join", json={"code": link})
    assert joined.status_code == 200, joined.text
    return utkarsh, ankit, trip["id"], joined.json()["you"]


def dinner(paid_by: str, **more: Any) -> dict[str, Any]:
    return {
        "description": "Dinner",
        "category": "food",
        "date": "2027-06-02",
        "status": "paid",
        "paidBy": paid_by,
        "amount": {"amountMinor": 90_000, "currency": "INR"},
        "split": {"mode": "equal", "participants": [paid_by]},
        **more,
    }


PLAN = {"title": "Key Monastery", "kind": "activity", "date": "2027-06-02"}


def test_a_friends_change_rings_and_says_only_where_to_look(
    crew: tuple[Someone, Someone, str, str],
) -> None:
    utkarsh, ankit, trip_id, ankit_id = crew
    with utkarsh.listening(trip_id) as ear:
        assert ear.next() == EVERYTHING  # the line is open: look once, nothing gets lost
        ankit.add(f"/api/trips/{trip_id}/plans", PLAN)
        assert ear.next() == ("look", {"what": ["plans"]})
        expense = ankit.add(f"/api/trips/{trip_id}/expenses", dinner(ankit_id))
        assert ear.next() == ("look", {"what": ["expenses"]})
        gone = f"/api/trips/{trip_id}/expenses/{expense['id']}?basedOnVersion=1"
        assert ankit.ask("DELETE", gone, headers={"Idempotency-Key": "x" * 20}).status_code == 204
        assert ear.next() == ("look", {"what": ["expenses"]})


def test_another_trip_and_private_things_stay_quiet(crew: tuple[Someone, Someone, str, str]) -> None:
    utkarsh, ankit, trip_id, ankit_id = crew
    other = ankit.add(
        "/api/trips", {"kind": "group", "name": "Goa", "startDate": "2027-06-01", "endDate": "2027-06-08"}
    )["id"]
    with utkarsh.listening(trip_id) as his, ankit.listening(trip_id) as hers:
        assert his.next() == hers.next() == EVERYTHING
        ankit.add(f"/api/trips/{other}/plans", PLAN)
        ankit.add(f"/api/trips/{trip_id}/expenses", dinner(ankit_id, private=True))
        assert hers.next() == ("look", {"what": ["expenses"]})
        assert his.hears_nothing()


def test_an_expense_that_becomes_private_leaves_the_others_screens(
    crew: tuple[Someone, Someone, str, str],
) -> None:
    utkarsh, ankit, trip_id, ankit_id = crew
    expense = ankit.add(f"/api/trips/{trip_id}/expenses", dinner(ankit_id))
    with utkarsh.listening(trip_id) as ear:
        ear.next()
        hidden = dinner(ankit_id, private=True) | {"basedOnVersion": 1}
        path = f"/api/trips/{trip_id}/expenses/{expense['id']}"
        saved = ankit.ask("PUT", path, json=hidden, headers={"Idempotency-Key": "y" * 20})
        assert saved.status_code == 200, saved.text
        assert ear.next() == ("look", {"what": ["expenses"]})


def test_someone_who_is_removed_hears_that_and_the_line_closes(
    crew: tuple[Someone, Someone, str, str],
) -> None:
    utkarsh, ankit, trip_id, ankit_id = crew
    with ankit.listening(trip_id) as ear:
        assert ear.next() == EVERYTHING
        removed = utkarsh.ask("DELETE", f"/api/trips/{trip_id}/members/{ankit_id}")
        assert removed.status_code == 200, removed.text
        assert ear.next() == ("gone", {})
        assert ear.next() is None
    assert ankit.ask("GET", f"/api/trips/{trip_id}/live").status_code == 404


def test_one_person_cannot_fill_the_server_with_open_lines(
    app: FastAPI, crew: tuple[Someone, Someone, str, str]
) -> None:
    utkarsh, _, trip_id, _ = crew
    with many_screens(utkarsh, trip_id, 10):
        refused = utkarsh.ask("GET", f"/api/trips/{trip_id}/live")
        assert refused.status_code == 429
    # Closed lines are cleaned up, so there is room again.
    for _ in range(100):
        if not app.state.live_updates._listeners:
            break
        time.sleep(0.05)
    assert not app.state.live_updates._listeners


@contextmanager
def many_screens(person: Someone, trip_id: str, how_many: int) -> Iterator[None]:
    if how_many == 0:
        yield
        return
    with person.listening(trip_id) as ear:
        ear.next()
        with many_screens(person, trip_id, how_many - 1):
            yield
