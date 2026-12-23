"""An outside assistant with a key: what it may read, and everything it may not (ADR-0014).

The first half talks to a running server through the official MCP client, the way Claude
and Cursor do.
"""

import asyncio
import datetime as dt
import uuid
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import httpx2
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from mcp import Client
from mcp.client.streamable_http import streamable_http_client
from pymongo.database import Database

from caravan.persistence.keys import ASSISTANT_KEYS
from caravan.services import assistant_keys
from tests.api.conftest import Person, SignIn
from tests.api.test_live_updates import Someone, crew, url
from tests.api.test_trip_permissions import create

__all__ = ["crew", "url"]  # fixtures of the test that starts a real server

HELLO = {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "t", "version": "1"},
    },
}
ACCEPT = {"Accept": "application/json, text/event-stream"}


def new_key(person: Person | Someone, name: str = "Claude on my laptop") -> tuple[str, str]:
    made = person.ask("POST", "/api/assistant-keys", json={"name": name})
    assert made.status_code == 201, made.text
    return made.json()["key"]["id"], made.json()["secret"]


def talk[Answer](url: str, secret: str, work: Callable[[Client], Awaitable[Answer]]) -> Answer:
    async def go() -> Answer:
        headers = {"Authorization": f"Bearer {secret}"}
        async with (
            httpx2.AsyncClient(headers=headers, timeout=20) as http,
            Client(streamable_http_client(f"{url}/api/mcp", http_client=http)) as client,
        ):
            return await work(client)

    return asyncio.run(go())


def ask(url: str, secret: str, tool: str, **arguments: Any) -> tuple[bool, str]:
    """Whether it worked, and what the assistant gets to read."""
    result = talk(url, secret, lambda c: c.call_tool(tool, arguments))
    return not result.is_error, "\n".join(getattr(part, "text", "") for part in result.content)


# ---- Through a real MCP client ----


def test_it_can_read_a_trip_and_has_no_tool_that_changes_one(
    url: str, crew: tuple[Someone, Someone, str, str]
) -> None:
    utkarsh, ankit, trip, ankit_id = crew
    you = utkarsh.ask("GET", f"/api/trips/{trip}").json()["you"]
    utkarsh.add(
        f"/api/trips/{trip}/expenses",
        {
            "description": "Dinner",
            "category": "food",
            "date": "2027-06-01",
            "status": "paid",
            "paidBy": you,
            "amount": {"amountMinor": 240000, "currency": "INR"},
            "split": {"mode": "equal", "participants": [you, ankit_id]},
        },
    )
    ankit.add(f"/api/trips/{trip}/comments", {"about": "trip", "text": "The key is under the blue pot"})
    _, secret = new_key(utkarsh)

    tools = talk(url, secret, lambda c: c.list_tools()).tools
    assert {t.name for t in tools} == {
        "list_trips", "who_owes_whom", "list_expenses", "list_plans", "list_bookings", "list_checklists",
        "search_notes",
    }  # fmt: skip
    assert all(t.annotations is not None and t.annotations.read_only_hint for t in tools)

    assert ask(url, secret, "list_trips") == (
        True,
        f"Spiti, 2027-06-01 to 2027-06-08, with Utkarsh, Ankit (id {trip})",
    )
    assert ask(url, secret, "who_owes_whom", trip="spiti") == (True, "Ankit owes you ₹1,200")
    assert "Dinner: ₹2,400 paid by you" in ask(url, secret, "list_expenses", trip=trip)[1]
    found = ask(url, secret, "search_notes", trip=trip, looking_for="where is the key")
    assert found == (True, "Ankit wrote: The key is under the blue pot")


def test_each_key_sees_what_its_person_sees(url: str, crew: tuple[Someone, Someone, str, str]) -> None:
    utkarsh, ankit, trip, _ = crew
    you = utkarsh.ask("GET", f"/api/trips/{trip}").json()["you"]
    utkarsh.add(
        f"/api/trips/{trip}/expenses",
        {
            "description": "Surprise gift",
            "category": "other",
            "date": "2027-06-01",
            "status": "paid",
            "paidBy": you,
            "amount": {"amountMinor": 90000, "currency": "INR"},
            "split": {"mode": "equal", "participants": [you]},
            "private": True,
        },
    )
    mine, his = new_key(utkarsh)[1], new_key(ankit)[1]
    assert "Surprise gift" in ask(url, mine, "list_expenses", trip=trip)[1]
    assert "Surprise gift" not in ask(url, his, "list_expenses", trip=trip)[1]


def test_a_trip_you_are_not_in_does_not_exist(
    url: str, crew: tuple[Someone, Someone, str, str], inbox: Any
) -> None:
    trip = crew[2]
    secret = new_key(Someone(url, inbox, "Stranger"))[1]
    assert ask(url, secret, "list_trips") == (True, "There are no trips yet.")
    for name in (trip, "Spiti", "himalayan-2026", "nonsense"):
        worked, said = ask(url, secret, "list_plans", trip=name)
        assert not worked
        assert "No trip of yours is called that" in said


def test_someone_who_is_taken_out_reads_nothing_more(
    url: str, crew: tuple[Someone, Someone, str, str]
) -> None:
    utkarsh, ankit, trip, ankit_id = crew
    secret = new_key(ankit)[1]
    assert ask(url, secret, "list_plans", trip=trip)[0]
    assert utkarsh.ask("DELETE", f"/api/trips/{trip}/members/{ankit_id}").is_success
    assert not ask(url, secret, "list_plans", trip=trip)[0]


# ---- The door ----


def knock(client: TestClient, secret: str | None, **headers: str) -> httpx.Response:
    bearer = {} if secret is None else {"Authorization": f"Bearer {secret}"}
    return client.post("/api/mcp", json=HELLO, headers=ACCEPT | bearer | headers)


def test_no_entry_without_a_key_that_works(
    client: TestClient, sign_in: SignIn, db: Database[dict[str, Any]]
) -> None:
    me = sign_in("Utkarsh")
    key_id, secret = new_key(me)
    assert knock(client, secret).status_code == 200

    for wrong in (None, "", "caravan_guess", secret[:-1], secret.removeprefix("caravan_")):
        refused = knock(client, wrong)
        assert refused.status_code == 401
        assert refused.headers["www-authenticate"] == "Bearer"
    # Being signed in on the website is not a key: another website could use that.
    assert me.ask("POST", "/api/mcp", json=HELLO, headers=ACCEPT).status_code == 401
    assert knock(client, secret, Origin="https://evil.example").status_code == 403

    assert me.ask("DELETE", f"/api/assistant-keys/{key_id}").status_code == 204
    assert knock(client, secret).status_code == 401

    _, old = new_key(me)
    db[ASSISTANT_KEYS].update_many({}, {"$set": {"expiresAt": dt.datetime.now(dt.UTC)}})
    assert knock(client, old).status_code == 401


def test_a_key_opens_nothing_else(client: TestClient, sign_in: SignIn) -> None:
    me = sign_in("Utkarsh")
    trip = create(me).json()["id"]
    bearer = {"Authorization": f"Bearer {new_key(me)[1]}"}
    for path in ("/api/trips", f"/api/trips/{trip}", "/api/assistant-keys", "/api/auth/me"):
        assert client.get(path, headers=bearer).status_code == 401


def test_only_a_fingerprint_is_kept(sign_in: SignIn, db: Database[dict[str, Any]]) -> None:
    me = sign_in("Utkarsh")
    _, secret = new_key(me)
    assert secret not in str(list(db[ASSISTANT_KEYS].find()))
    assert secret not in me.ask("GET", "/api/assistant-keys").text


def test_your_keys_are_yours(client: TestClient, sign_in: SignIn) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    key_id, secret = new_key(utkarsh)
    assert ankit.ask("GET", "/api/assistant-keys").json() == []
    ankit.ask("DELETE", f"/api/assistant-keys/{key_id}")

    assert knock(client, secret).status_code == 200
    [mine] = utkarsh.ask("GET", "/api/assistant-keys").json()
    assert mine["name"] == "Claude on my laptop"
    assert "lastUsedAt" in mine


def test_there_is_a_limit_to_keys_and_to_calls(
    client: TestClient, sign_in: SignIn, monkeypatch: pytest.MonkeyPatch
) -> None:
    me = sign_in("Utkarsh")
    secrets = [new_key(me, f"Key {n}")[1] for n in range(5)]
    assert me.ask("POST", "/api/assistant-keys", json={"name": "One more"}).status_code == 409

    monkeypatch.setattr(assistant_keys, "CALLS", 2)
    assert [knock(client, secrets[0]).status_code for _ in range(3)] == [200, 200, 429]
    assert knock(client, secrets[1]).status_code == 200


def test_no_key_and_no_words_in_the_logs(
    app: FastAPI, client: TestClient, sign_in: SignIn, caplog: pytest.LogCaptureFixture
) -> None:
    secret = new_key(sign_in("Utkarsh"))[1]
    call = {"name": "list_plans", "arguments": {"trip": "Zebra tour"}}
    asked = {"jsonrpc": "2.0", "id": str(uuid.uuid4()), "method": "tools/call", "params": call}
    headers = ACCEPT | {"Authorization": f"Bearer {secret}", "MCP-Protocol-Version": "2025-06-18"}
    assert client.post("/api/mcp", json=asked, headers=headers).status_code == 200
    assert "/api/mcp" in caplog.text
    assert secret not in caplog.text
    assert "Zebra" not in caplog.text
