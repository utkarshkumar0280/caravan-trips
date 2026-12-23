"""Changing, deleting and settling, when phones retry and people get in each other's way (ADR-0025)."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import httpx
import pytest
from bson.int64 import Int64
from fastapi.testclient import TestClient
from pymongo.database import Database
from pymongo.errors import WriteError

from tests.api.conftest import Person, SignIn
from tests.api.test_trip_permissions import DEMO, create, join

type Db = Database[dict[str, Any]]


class Trip:
    """Utkarsh and Ankit on one trip, with short ways to do the usual things."""

    def __init__(self, sign_in: SignIn, db: Db) -> None:
        self.utkarsh, self.ankit = sign_in("Utkarsh"), sign_in("Ankit")
        made = create(self.utkarsh).json()
        self.me: str = made["you"]
        self.url = f"/api/trips/{made['id']}"
        self.other = join(db, made["id"], self.ankit, "Ankit")

    def dinner(self, **changes: Any) -> dict[str, Any]:
        return {
            "description": "Dinner",
            "category": "food",
            "date": "2027-06-02",
            "status": "paid",
            "paidBy": self.me,
            "amount": {"amountMinor": 60000, "currency": "INR"},
            "split": {"mode": "equal", "participants": [self.me, self.other]},
            **changes,
        }

    def add(self, who: Person, key: str | None = None, **changes: Any) -> httpx.Response:
        return self.send(who, "POST", "/expenses", self.dinner(**changes), key)

    def change(
        self, who: Person, item: str, version: int, key: str | None = None, **changes: Any
    ) -> httpx.Response:
        body = self.dinner(**changes) | {"basedOnVersion": version}
        return self.send(who, "PUT", f"/expenses/{item}", body, key)

    def delete(self, who: Person, what: str, version: int, key: str | None = None) -> httpx.Response:
        return self.send(who, "DELETE", f"/{what}?basedOnVersion={version}", None, key)

    def pay_back(self, who: Person, key: str | None = None, **changes: Any) -> httpx.Response:
        body = {"from": self.other, "to": self.me, "amountMinor": 30000, "date": "2027-06-03", **changes}
        return self.send(who, "POST", "/settlements", body, key)

    def send(self, who: Person, method: str, path: str, body: Any, key: str | None) -> httpx.Response:
        headers = {"Idempotency-Key": key or str(uuid.uuid4())}
        return who.ask(method, self.url + path, json=body, headers=headers)

    def expenses(self, who: Person) -> list[dict[str, Any]]:
        found: list[dict[str, Any]] = who.ask("GET", f"{self.url}/expenses").json()
        return found

    def balance(self) -> int:
        """What the group owes Utkarsh, in paise."""
        net: int = self.utkarsh.ask("GET", f"{self.url}/balances").json()["netMinor"][self.me]
        return net


@pytest.fixture
def trip(sign_in: SignIn, db: Db) -> Trip:
    return Trip(sign_in, db)


# Changing


def test_an_admin_can_fix_anyones_expense_and_it_shows_who_did(trip: Trip) -> None:
    dinner = trip.add(trip.ankit).json()
    fixed = trip.change(trip.utkarsh, dinner["id"], 1, amount={"amountMinor": 80000, "currency": "INR"})
    assert fixed.status_code == 200
    body = fixed.json()
    assert (body["version"], body["addedBy"], body["changedBy"]) == (2, trip.other, trip.me)
    assert body["sharesMinor"] == {trip.other: 40000, trip.me: 40000}
    assert trip.expenses(trip.utkarsh) == [body]
    assert trip.balance() == 40000


def test_crew_can_change_only_what_they_added(trip: Trip) -> None:
    his, mine = trip.add(trip.ankit).json()["id"], trip.add(trip.utkarsh).json()["id"]
    assert trip.change(trip.ankit, his, 1, description="Momos").status_code == 200
    assert trip.delete(trip.ankit, f"expenses/{his}", 2).status_code == 204

    refused = trip.change(trip.ankit, mine, 1, description="Free dinner")
    assert refused.status_code == 403
    assert refused.json()["detail"] == (
        "Only the person who added this expense, or an admin of the trip, can change it."
    )
    # An old version makes no difference: there is nothing for them to choose between.
    assert trip.change(trip.ankit, mine, 7).status_code == 403
    assert trip.delete(trip.ankit, f"expenses/{mine}", 1).status_code == 403
    assert [e["description"] for e in trip.expenses(trip.ankit)] == ["Dinner"]

    # Nor can they bring back what an admin deleted.
    trip.delete(trip.utkarsh, f"expenses/{mine}", 1)
    assert trip.change(trip.ankit, mine, 2).status_code == 403


def test_a_new_admin_can_and_a_former_admin_cannot(trip: Trip) -> None:
    dinner = trip.add(trip.utkarsh).json()["id"]
    admin = f"{trip.url}/members/{trip.other}/admin"
    trip.utkarsh.ask("PUT", admin)
    assert trip.change(trip.ankit, dinner, 1, description="Lunch").status_code == 200
    trip.utkarsh.ask("DELETE", admin)
    assert trip.change(trip.ankit, dinner, 2, description="Tea").status_code == 403


def test_two_people_change_one_expense_and_neither_is_lost(trip: Trip) -> None:
    dinner = trip.add(trip.ankit).json()["id"]
    assert trip.change(trip.utkarsh, dinner, 1, description="Dinner in Tosh").status_code == 200

    late = trip.change(trip.ankit, dinner, 1, description="Dinner at Pinki's")
    assert late.status_code == 409
    problem = late.json()
    assert problem["title"] == "Changed by someone else"
    # The answer holds theirs, so the app can put the two side by side.
    assert (problem["current"]["description"], problem["current"]["version"]) == ("Dinner in Tosh", 2)
    assert trip.expenses(trip.utkarsh)[0]["description"] == "Dinner in Tosh"

    # "Keep mine" is the same change again, now made knowing about theirs.
    kept = trip.change(trip.ankit, dinner, 2, description="Dinner at Pinki's")
    assert (kept.json()["description"], kept.json()["version"]) == ("Dinner at Pinki's", 3)


def test_ten_changes_at_the_same_instant_save_exactly_one(trip: Trip) -> None:
    dinner = trip.add(trip.utkarsh).json()["id"]
    with ThreadPoolExecutor(10) as pool:
        answers = list(
            pool.map(lambda n: trip.change(trip.utkarsh, dinner, 1, description=f"Try {n}"), range(10))
        )
    assert sorted(a.status_code for a in answers) == [200] + [409] * 9
    winner = next(a.json() for a in answers if a.status_code == 200)
    assert trip.expenses(trip.utkarsh) == [winner]


def test_a_change_whose_answer_got_lost_is_not_mistaken_for_someone_elses(trip: Trip) -> None:
    dinner = trip.add(trip.ankit).json()["id"]
    key = str(uuid.uuid4())
    first = trip.change(trip.ankit, dinner, 1, key, description="Momos")
    again = trip.change(trip.ankit, dinner, 1, key, description="Momos")
    assert (first.status_code, again.status_code) == (200, 200)
    assert first.json() == again.json()
    # Even when a friend changed it in between, the retry is still known, and theirs stays.
    trip.change(trip.utkarsh, dinner, 2, description="Thukpa")
    late = trip.change(trip.ankit, dinner, 1, key, description="Momos")
    assert (late.status_code, late.json()["description"]) == (200, "Thukpa")


def test_what_you_added_offline_can_be_changed_by_its_key(trip: Trip) -> None:
    """With no signal, the phone has not heard the real id yet. It only knows its own key."""
    key = str(uuid.uuid4())
    made = trip.add(trip.utkarsh, key).json()
    changed = trip.change(trip.utkarsh, key, 1, description="Lunch")
    assert (changed.json()["id"], changed.json()["description"]) == (made["id"], "Lunch")


def test_a_change_follows_the_same_rules_as_a_new_expense(trip: Trip) -> None:
    dinner = trip.add(trip.utkarsh).json()["id"]
    assert trip.change(trip.utkarsh, dinner, 1, paidBy="nobody").status_code == 422
    assert (
        trip.change(trip.utkarsh, dinner, 1, amount={"amountMinor": 0, "currency": "INR"}).status_code == 422
    )
    assert trip.change(trip.utkarsh, dinner, 0).status_code == 400
    assert trip.change(trip.utkarsh, "no-such-expense", 1).status_code == 404
    assert trip.expenses(trip.utkarsh)[0]["version"] == 1


def test_nobody_reaches_an_expense_through_another_trip(trip: Trip, sign_in: SignIn) -> None:
    dinner = trip.add(trip.utkarsh).json()["id"]
    mallory = sign_in("Mallory")
    hers = create(mallory).json()["id"]
    body = trip.dinner() | {"basedOnVersion": 1}
    headers = {"Idempotency-Key": str(uuid.uuid4())}
    url = f"/api/trips/{hers}/expenses/{dinner}"
    assert mallory.ask("PUT", url, json=body, headers=headers).status_code == 404
    assert mallory.ask("DELETE", f"{url}?basedOnVersion=1", headers=headers).status_code == 404
    assert len(trip.expenses(trip.utkarsh)) == 1


# Deleting


def test_a_deleted_expense_leaves_the_sums_and_stays_deleted(trip: Trip) -> None:
    key = str(uuid.uuid4())
    dinner = trip.add(trip.ankit, key).json()["id"]
    assert trip.delete(trip.utkarsh, f"expenses/{dinner}", 1).status_code == 204
    assert trip.expenses(trip.ankit) == []
    assert trip.balance() == 0
    assert trip.delete(trip.ankit, f"expenses/{dinner}", 1).status_code == 204  # gone either way
    # The slow retry of the request that made it must not bring it back.
    assert trip.add(trip.ankit, key).json()["deleted"] is True
    assert trip.expenses(trip.ankit) == []


def test_deleting_what_someone_just_changed_asks_first(trip: Trip) -> None:
    dinner = trip.add(trip.ankit).json()["id"]
    trip.change(trip.utkarsh, dinner, 1, description="Dinner, and it was paid twice")
    refused = trip.delete(trip.ankit, f"expenses/{dinner}", 1)
    assert refused.status_code == 409
    assert refused.json()["current"]["version"] == 2
    assert len(trip.expenses(trip.ankit)) == 1


def test_changing_what_someone_deleted_asks_and_can_bring_it_back(trip: Trip) -> None:
    dinner = trip.add(trip.ankit).json()["id"]
    trip.delete(trip.utkarsh, f"expenses/{dinner}", 1)
    refused = trip.change(trip.ankit, dinner, 1, description="Dinner in Tosh")
    assert refused.status_code == 409
    assert refused.json()["current"]["deleted"] is True
    assert trip.expenses(trip.ankit) == []

    back = trip.change(trip.ankit, dinner, 2, description="Dinner in Tosh")
    assert back.status_code == 200
    assert [e["description"] for e in trip.expenses(trip.utkarsh)] == ["Dinner in Tosh"]


# Settling up


def test_a_payment_settles_the_debt_and_can_be_undone(trip: Trip) -> None:
    trip.add(trip.utkarsh)
    assert trip.balance() == 30000
    key = str(uuid.uuid4())
    paid = trip.pay_back(trip.ankit, key, note="Cash at the hotel")
    assert paid.status_code == 201
    assert trip.pay_back(trip.ankit, key, note="Cash at the hotel").headers["Idempotent-Replayed"] == "true"
    assert trip.balance() == 0
    assert trip.utkarsh.ask("GET", f"{trip.url}/settlements").json() == [paid.json()]

    assert trip.delete(trip.utkarsh, f"settlements/{paid.json()['id']}", 1).status_code == 204
    assert trip.balance() == 30000


@pytest.mark.parametrize(
    ("changes", "status"),
    [
        ({"to": "ankit"}, 422),
        ({"from": "nobody"}, 422),
        ({"amountMinor": 0}, 400),
        ({"amountMinor": -5}, 400),
    ],
)
def test_refuses_a_payment_that_makes_no_sense(trip: Trip, changes: dict[str, Any], status: int) -> None:
    assert trip.pay_back(trip.utkarsh, **changes).status_code == status


def test_someone_who_was_removed_can_still_be_paid_back(trip: Trip) -> None:
    trip.add(trip.utkarsh)
    trip.utkarsh.ask("DELETE", f"{trip.url}/members/{trip.other}")
    assert trip.pay_back(trip.utkarsh).status_code == 201
    assert trip.balance() == 0


# Private


def test_a_private_expense_is_only_ever_yours(trip: Trip) -> None:
    alone = {"split": {"mode": "equal", "participants": [trip.me]}, "private": True, "soloExtraMinor": 20000}
    gift = trip.add(trip.utkarsh, **alone).json()
    assert (gift["private"], gift["soloExtraMinor"]) == (True, 20000)
    assert trip.expenses(trip.utkarsh) == [gift]
    assert trip.expenses(trip.ankit) == []
    # Knowing its id does not help: it answers as if it did not exist.
    assert trip.change(trip.ankit, gift["id"], 1).status_code == 404
    assert trip.delete(trip.ankit, f"expenses/{gift['id']}", 1).status_code == 404


def test_what_others_owe_for_can_never_be_hidden_from_them(trip: Trip) -> None:
    assert trip.add(trip.utkarsh, private=True).status_code == 422
    alone = {"split": {"mode": "equal", "participants": [trip.other]}, "paidBy": trip.other}
    shared = trip.add(trip.ankit, **alone).json()["id"]
    # Nor can an admin hide something Ankit added.
    assert trip.change(trip.utkarsh, shared, 1, private=True, **alone).status_code == 422


def test_the_part_for_being_alone_fits_in_the_whole(trip: Trip) -> None:
    assert trip.add(trip.utkarsh, soloExtraMinor=60001).status_code == 422


# The demo


def test_a_visitor_cannot_change_the_demo(client: TestClient) -> None:
    key = {"Idempotency-Key": str(uuid.uuid4())}
    body = {
        "description": "Chai",
        "category": "food",
        "date": "2026-12-22",
        "status": "paid",
        "paidBy": "ankit",
        "amount": {"amountMinor": 2000, "currency": "INR"},
        "split": {"mode": "equal", "participants": ["ankit"]},
    }
    url = f"/api/trips/{DEMO}/expenses"
    made = client.post(url, json=body, headers=key).json()["id"]
    change = client.put(f"{url}/{made}", json=body | {"basedOnVersion": 1}, headers=key)
    assert change.status_code == 403
    assert client.delete(f"{url}/{made}?basedOnVersion=1", headers=key).status_code == 403
    pay = {"from": "ankit", "to": "pranay", "amountMinor": 100, "date": "2026-12-22"}
    assert client.post(f"/api/trips/{DEMO}/settlements", json=pay, headers=key).status_code == 403


# The last lock on the door


@pytest.mark.parametrize(
    "broken",
    [
        {"shares.ankit": Int64(1)},  # the shares no longer add up
        {"amount.amountMinor": 600.5},  # money as a decimal
        {"status": "maybe"},
        {"version": 0},
    ],
)
def test_the_database_itself_refuses_a_broken_expense(trip: Trip, db: Db, broken: dict[str, Any]) -> None:
    trip.add(trip.utkarsh)
    with pytest.raises(WriteError, match="failed validation"):
        db["expenses"].update_one({}, {"$set": broken})
