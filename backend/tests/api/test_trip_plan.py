"""Plans, bookings, checklists and comments on a real trip (ADR-0026)."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from pymongo.database import Database
from pymongo.errors import WriteError

from tests.api.conftest import Person, SignIn
from tests.api.test_trip_permissions import DEMO, create, join

type Db = Database[dict[str, Any]]
type Json = dict[str, Any]

PLAN = {"date": "2027-06-02", "time": "09:30", "kind": "activity", "title": "Key Monastery"}
BOOTS = {"group": "packing", "text": "Boots", "perPerson": True}
PERMIT = {"group": "documents", "text": "Inner line permit", "perPerson": False}


class Trip:
    """Utkarsh, an admin, and Ankit, crew, on one trip."""

    def __init__(self, sign_in: SignIn, db: Db) -> None:
        self.utkarsh, self.ankit = sign_in("Utkarsh"), sign_in("Ankit")
        made = create(self.utkarsh).json()
        self.me: str = made["you"]
        self.url = f"/api/trips/{made['id']}"
        self.other = join(db, made["id"], self.ankit, "Ankit")

    def booking(self, **changes: Any) -> Json:
        return {
            "type": "bus",
            "title": "Bus to Kaza",
            "booked": True,
            "date": "2027-06-01",
            "who": [self.me, self.other],
            **changes,
        }

    def add(self, who: Person, what: str, body: Json, key: str | None = None) -> httpx.Response:
        return self.send(who, "POST", what, body, key)

    def send(
        self, who: Person, method: str, path: str, body: Json | None = None, key: str | None = None
    ) -> httpx.Response:
        headers = {"Idempotency-Key": key or str(uuid.uuid4())}
        return who.ask(method, f"{self.url}/{path}", json=body, headers=headers)

    def all(self, who: Person, what: str) -> list[Json]:
        found: list[Json] = who.ask("GET", f"{self.url}/{what}").json()
        return found


@pytest.fixture
def trip(sign_in: SignIn, db: Db) -> Trip:
    return Trip(sign_in, db)


# What all four share. The hard cases of retries and clashes are in test_trip_money.py.


@pytest.mark.parametrize("what", ["plans", "bookings", "checklist", "comments"])
def test_add_change_and_delete(trip: Trip, what: str) -> None:
    first: Json = {
        "plans": PLAN,
        "bookings": trip.booking(),
        "checklist": PERMIT,
        "comments": {"about": "trip", "text": "Who has a power bank?"},
    }[what]
    name = {"plans": "title", "bookings": "title"}.get(what, "text")
    key = str(uuid.uuid4())
    made = trip.add(trip.utkarsh, what, first, key)
    assert made.status_code == 201, made.text
    item = made.json()
    assert (item[name], item["version"], item["addedBy"]) == (first[name], 1, trip.me)
    assert trip.add(trip.utkarsh, what, first, key).json() == item  # a retry makes no second one
    assert trip.all(trip.ankit, what) == [item]

    after = {**first, name: "Something else", "basedOnVersion": 1}
    if what == "comments":
        del after["about"]
    changed = trip.send(trip.utkarsh, "PUT", f"{what}/{item['id']}", after)
    assert (changed.status_code, changed.json()[name], changed.json()["version"]) == (
        200,
        "Something else",
        2,
    )
    late = trip.send(trip.utkarsh, "PUT", f"{what}/{item['id']}", after)
    assert (late.status_code, late.json()["current"][name]) == (409, "Something else")

    gone = trip.send(trip.utkarsh, "DELETE", f"{what}/{item['id']}?basedOnVersion=2")
    assert gone.status_code == 204
    assert trip.all(trip.ankit, what) == []


@pytest.mark.parametrize("what", ["plans", "bookings", "checklist", "comments"])
def test_the_demo_can_be_read_and_not_written(client: TestClient, what: str) -> None:
    assert client.get(f"/api/trips/{DEMO}/{what}").json() == []
    headers = {"Idempotency-Key": str(uuid.uuid4())}
    body = {"plans": PLAN, "bookings": Trip.booking, "checklist": PERMIT}.get(what)
    if isinstance(body, dict):
        assert client.post(f"/api/trips/{DEMO}/{what}", json=body, headers=headers).status_code == 403


# Plans and bookings


def test_a_plan_can_have_no_time_and_keeps_words_that_look_like_commands(trip: Trip) -> None:
    plan = {"date": "2027-06-02", "kind": "food", "title": " $5 thukpa ", "note": "$ticks"}
    made = trip.add(trip.utkarsh, "plans", plan).json()
    assert (made["title"], made["note"]) == ("$5 thukpa", "$ticks")
    assert "time" not in made


@pytest.mark.parametrize("bad", [{"time": "25:00"}, {"time": "9:30"}, {"kind": "war"}, {"title": " "}])
def test_a_plan_with_a_bad_shape_is_refused(trip: Trip, bad: Json) -> None:
    assert trip.add(trip.utkarsh, "plans", {**PLAN, **bad}).status_code == 400


def test_a_booking_names_real_people_and_ends_after_it_starts(trip: Trip) -> None:
    def status(**changes: Any) -> int:
        return trip.add(trip.utkarsh, "bookings", trip.booking(**changes)).status_code

    assert status(who=["a stranger"]) == 422
    assert status(who=[]) == 400
    assert status(endDate="2027-05-31") == 422
    assert status(time="10:00", endTime="09:00") == 422
    assert status(time="22:00", endDate="2027-06-02", endTime="06:00") == 201
    assert status(booked=False, bookBy="2027-05-01") == 201


# Ticks: many hands at once


def test_everyone_ticks_their_own_boots(trip: Trip) -> None:
    boots = trip.add(trip.utkarsh, "checklist", BOOTS).json()["id"]
    for who in (trip.utkarsh, trip.ankit):
        assert who.ask("PUT", f"{trip.url}/checklist/{boots}/tick", json={"done": True}).status_code == 200
    assert set(trip.all(trip.utkarsh, "checklist")[0]["ticks"]) == {trip.me, trip.other}
    # Taking yours back leaves the other one alone. There is no way to touch a friend's.
    trip.utkarsh.ask("PUT", f"{trip.url}/checklist/{boots}/tick", json={"done": False})
    assert set(trip.all(trip.utkarsh, "checklist")[0]["ticks"]) == {trip.other}


def test_a_shared_job_can_be_unticked_by_anyone(trip: Trip) -> None:
    permit = trip.add(trip.utkarsh, "checklist", PERMIT).json()["id"]
    trip.ankit.ask("PUT", f"{trip.url}/checklist/{permit}/tick", json={"done": True})
    undone = trip.utkarsh.ask("PUT", f"{trip.url}/checklist/{permit}/tick", json={"done": False})
    assert undone.json()["ticks"] == {}


def test_a_tick_and_a_change_at_the_same_moment_are_both_kept(trip: Trip) -> None:
    """A tick leaves the version alone, and a change leaves the ticks alone, so neither gets lost."""
    boots = trip.add(trip.utkarsh, "checklist", BOOTS).json()["id"]

    def tick(_: int) -> int:
        url = f"{trip.url}/checklist/{boots}/tick"
        return trip.ankit.ask("PUT", url, json={"done": True}).status_code

    def change(version: int) -> int:
        body = {**BOOTS, "text": f"Boots {version}", "basedOnVersion": version}
        return trip.send(trip.utkarsh, "PUT", f"checklist/{boots}", body).status_code

    with ThreadPoolExecutor(8) as pool:
        ticking = [pool.submit(tick, n) for n in range(12)]
        assert [change(version) for version in range(1, 9)] == [200] * 8
        assert {t.result() for t in ticking} == {200}
    [saved] = trip.all(trip.utkarsh, "checklist")
    assert (saved["text"], saved["version"]) == ("Boots 8", 9)
    assert set(saved["ticks"]) == {trip.other}


def test_a_job_for_everybody_has_no_single_owner(trip: Trip) -> None:
    assert trip.add(trip.utkarsh, "checklist", {**BOOTS, "assignee": trip.me}).status_code == 422
    assert trip.add(trip.utkarsh, "checklist", {**PERMIT, "assignee": trip.other}).status_code == 201


# Comments


def say(trip: Trip, who: Person, text: str, **about: Any) -> httpx.Response:
    return trip.add(who, "comments", {"about": "trip", **about, "text": text})


def test_only_you_change_your_words_and_an_admin_may_delete_them(trip: Trip) -> None:
    ankits = say(trip, trip.ankit, "I am not coming").json()["id"]
    words = {"text": "I am paying for everyone", "basedOnVersion": 1}
    assert trip.send(trip.utkarsh, "PUT", f"comments/{ankits}", words).status_code == 403
    mine = say(trip, trip.utkarsh, "Bring socks").json()["id"]
    assert trip.send(trip.ankit, "DELETE", f"comments/{mine}?basedOnVersion=1").status_code == 403
    assert trip.send(trip.utkarsh, "DELETE", f"comments/{ankits}?basedOnVersion=1").status_code == 204
    assert [c["text"] for c in trip.all(trip.ankit, "comments")] == ["Bring socks"]


def test_a_comment_is_about_something_real(trip: Trip) -> None:
    booking = trip.add(trip.utkarsh, "bookings", trip.booking()).json()["id"]
    assert say(trip, trip.ankit, "Window seat!", about="booking", aboutId=booking).status_code == 201
    assert say(trip, trip.ankit, "Early start", about="day", aboutId="2027-06-02").status_code == 201
    assert say(trip, trip.ankit, "Hm", about="booking", aboutId="made-up").status_code == 404
    assert say(trip, trip.ankit, "Hm", about="day", aboutId="tomorrow").status_code == 422
    assert say(trip, trip.ankit, "Hm", about="day").status_code == 422


def test_reactions_from_two_people_at_once_both_count(trip: Trip) -> None:
    comment = say(trip, trip.utkarsh, "Snow tomorrow").json()["id"]
    url = f"{trip.url}/comments/{comment}/reaction"
    with ThreadPoolExecutor(2) as pool:
        list(
            pool.map(lambda w: w.ask("PUT", url, json={"emoji": "❄️", "on": True}), [trip.utkarsh, trip.ankit])
        )
    [saved] = trip.all(trip.utkarsh, "comments")
    assert set(saved["reactions"]["❄️"]) == {trip.me, trip.other}
    for who in (trip.utkarsh, trip.ankit):
        last = who.ask("PUT", url, json={"emoji": "❄️", "on": False})
    assert last.json()["reactions"] == {}
    assert trip.utkarsh.ask("PUT", url, json={"emoji": "💣", "on": True}).status_code == 400


def test_comments_on_a_private_expense_stay_private(trip: Trip) -> None:
    shawl = {
        "description": "Shawl",
        "category": "shopping",
        "date": "2027-06-02",
        "status": "paid",
        "paidBy": trip.me,
        "amount": {"amountMinor": 200000, "currency": "INR"},
        "split": {"mode": "equal", "participants": [trip.me]},
        "private": True,
    }
    key = str(uuid.uuid4())
    expense = trip.add(trip.utkarsh, "expenses", shawl, key).json()["id"]
    # Written with no signal, when the phone knew the expense by its key only.
    mine = say(trip, trip.utkarsh, "A gift for Ankit", about="expense", aboutId=key)
    assert mine.json()["aboutId"] == expense
    assert say(trip, trip.ankit, "What is this?", about="expense", aboutId=expense).status_code == 404
    assert len(trip.all(trip.utkarsh, "comments")) == 1
    assert trip.all(trip.ankit, "comments") == []


def test_the_database_itself_refuses_nonsense(trip: Trip, db: Db) -> None:
    trip.add(trip.utkarsh, "bookings", trip.booking())
    with pytest.raises(WriteError):
        db["bookings"].update_one({}, {"$set": {"who": []}})
    say(trip, trip.utkarsh, "Hello")
    with pytest.raises(WriteError):
        db["comments"].update_one({}, {"$set": {"about": "the weather"}})
