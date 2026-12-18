"""Talks to the app over HTTP the way the web app does. Ported one for one from the Java ExpenseApiTest."""

import json
import uuid
from typing import Any

import httpx
from fastapi.testclient import TestClient
from pymongo.database import Database

EXPENSES = "/api/trips/himalayan-2026/expenses"

FLIGHT = """
{
  "description": "Bengaluru to Chandigarh flight, 3 people",
  "category": "travel",
  "date": "2026-11-01",
  "status": "paid",
  "paidBy": "aiiyan",
  "amount": { "amountMinor": 3340000, "currency": "INR" },
  "split": { "mode": "equal", "participants": ["utkarsh", "ankit", "aiiyan"] }
}
"""


def create(client: TestClient, key: str, body: str) -> httpx.Response:
    return client.post(
        EXPENSES, content=body, headers={"Idempotency-Key": key, "Content-Type": "application/json"}
    )


def new_key() -> str:
    return str(uuid.uuid4())


def test_serves_the_demo_trip(client: TestClient) -> None:
    response = client.get("/api/trips/himalayan-2026")

    assert response.status_code == 200
    assert response.json()["homeCurrency"] == "INR"
    assert response.json()["startDate"] == "2026-12-21"
    assert len(response.json()["members"]) == 4


def test_adds_an_expense_and_works_out_the_shares_to_the_paisa(client: TestClient) -> None:
    response = create(client, new_key(), FLIGHT)

    assert response.status_code == 201
    assert response.headers["Idempotent-Replayed"] == "false"
    assert response.headers["Location"] == f"{EXPENSES}/{response.json()['id']}"
    body = response.json()
    assert body["amount"]["amountMinor"] == 3340000
    assert body["sharesMinor"] == {"aiiyan": 1113334, "ankit": 1113333, "utkarsh": 1113333}
    assert "fxRate" not in body  # left out, not null, exactly as the Java API did
    assert body["createdAt"].endswith("Z")


def test_the_same_key_twice_saves_one_expense(client: TestClient, db: Database[dict[str, Any]]) -> None:
    key = new_key()

    first = create(client, key, FLIGHT)
    second = create(client, key, FLIGHT)

    assert second.status_code == 201
    assert second.headers["Idempotent-Replayed"] == "true"
    assert second.content == first.content
    assert db["expenses"].count_documents({}) == 1


def test_the_same_key_with_a_different_body_is_refused(client: TestClient) -> None:
    key = new_key()
    assert create(client, key, FLIGHT).status_code == 201

    response = create(client, key, FLIGHT.replace("3340000", "3340001"))

    assert response.status_code == 422
    assert response.headers["Content-Type"] == "application/problem+json"
    assert response.json()["title"] == "Idempotency key reused"


def test_converts_a_foreign_amount_with_the_rate_given_at_entry(client: TestClient) -> None:
    dinner = {
        "description": "Dinner in Bangkok",
        "category": "food",
        "date": "2026-12-26",
        "status": "paid",
        "paidBy": "ankit",
        "amount": {"amountMinor": 123450, "currency": "THB"},
        "fxRate": "2.4512",
        "split": {"mode": "weighted", "weights": {"ankit": 2, "pranay": 1}},
    }

    response = create(client, new_key(), json.dumps(dinner))

    assert response.status_code == 201
    body = response.json()
    assert body["original"]["currency"] == "THB"
    assert body["fxRate"] == "2.4512"
    assert body["amount"] == {"amountMinor": 302601, "currency": "INR"}
    assert body["sharesMinor"] == {"ankit": 201734, "pranay": 100867}


def test_refuses_a_foreign_amount_without_a_rate(client: TestClient) -> None:
    response = create(client, new_key(), FLIGHT.replace('"INR"', '"THB"'))

    assert response.status_code == 422
    assert "exchange rate" in response.json()["detail"]


def test_refuses_exact_shares_that_do_not_add_up(client: TestClient) -> None:
    drinks = FLIGHT.replace(
        '{ "mode": "equal", "participants": ["utkarsh", "ankit", "aiiyan"] }',
        '{ "mode": "exact", "amountsMinor": { "utkarsh": 3000000, "ankit": 300000 } }',
    )

    response = create(client, new_key(), drinks)

    assert response.status_code == 422
    assert "40000 minor units short" in response.json()["detail"]


def test_refuses_someone_who_is_not_on_the_trip(client: TestClient) -> None:
    response = create(client, new_key(), FLIGHT.replace('"paidBy": "aiiyan"', '"paidBy": "mallory"'))

    assert response.status_code == 422
    assert response.json()["detail"] == "mallory is not on this trip"


def test_needs_an_idempotency_key(client: TestClient) -> None:
    response = client.post(EXPENSES, content=FLIGHT, headers={"Content-Type": "application/json"})

    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == "Idempotency-Key"


def test_checks_the_shape_of_the_body(client: TestClient) -> None:
    for bad in (
        FLIGHT.replace('"paid"', '"maybe"'),  # unknown status
        FLIGHT.replace("3340000", '"3340000"'),  # a number sent as text
        FLIGHT.replace('"INR"', '"inr"'),  # currency must be three capitals
        "{ not json",
    ):
        response = create(client, new_key(), bad)
        assert response.status_code == 400, bad
        assert response.json()["title"] == "Bad Request"


def test_answers_not_found_for_a_trip_that_does_not_exist(client: TestClient) -> None:
    response = client.get("/api/trips/no-such-trip/expenses")

    assert response.status_code == 404
    assert response.json()["title"] == "Trip not found"
    assert response.json()["instance"] == "/api/trips/no-such-trip/expenses"


def test_works_out_who_owes_whom(client: TestClient) -> None:
    assert create(client, new_key(), FLIGHT).status_code == 201
    assert create(client, new_key(), FLIGHT.replace('"paid"', '"planned"')).status_code == 201

    body = client.get("/api/trips/himalayan-2026/balances").json()

    assert body["currency"] == "INR"
    assert body["netMinor"]["aiiyan"] == 2226666
    assert body["netMinor"]["pranay"] == 0
    assert body["transfers"] == [
        {"from": "ankit", "to": "aiiyan", "amountMinor": 1113333},
        {"from": "utkarsh", "to": "aiiyan", "amountMinor": 1113333},
    ]


def test_lists_a_trips_expenses(client: TestClient) -> None:
    assert create(client, new_key(), FLIGHT).status_code == 201

    body = client.get(EXPENSES).json()

    assert len(body) == 1
    assert body[0]["split"] == {"mode": "equal", "participants": ["utkarsh", "ankit", "aiiyan"]}
    assert "fxRate" not in body[0]


def test_reports_its_health(client: TestClient) -> None:
    assert client.get("/health").json() == {"status": "UP"}


def test_stores_money_as_64_bit_integers(client: TestClient, db: Database[dict[str, Any]]) -> None:
    assert create(client, new_key(), FLIGHT).status_code == 201

    stored = db["expenses"].find_one({}, {"amount": 1, "shares": 1, "_id": 0})

    assert stored is not None
    assert db["expenses"].count_documents({"amount.amountMinor": {"$type": "long"}}) == 1
    assert db["expenses"].count_documents({"shares.pranay": {"$exists": False}}) == 1
