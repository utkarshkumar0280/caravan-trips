"""Who may see a trip, and who may change its crew (ADR-0017, ADR-0020)."""

import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo.database import Database

from tests.api.conftest import Person, SignIn

type Db = Database[dict[str, Any]]

DEMO = "himalayan-2026"
TRIP = {
    "name": "Spiti",
    "destination": "Kaza",
    "startDate": "2027-06-01",
    "endDate": "2027-06-08",
    "homeCurrency": "INR",
}


def create(person: Person, key: str | None = None, **changes: Any) -> httpx.Response:
    headers = {"Idempotency-Key": key or str(uuid.uuid4())}
    return person.ask("POST", "/api/trips", json={**TRIP, **changes}, headers=headers)


def join(db: Db, trip_id: str, person: Person, name: str, role: str = "crew") -> str:
    """Put someone in the crew with any role, without walking through the join link."""
    member = {
        "id": name.lower(),
        "name": name,
        "role": role,
        "accountId": person.account_id,
        "removed": False,
    }
    db["trips"].update_one({"_id": trip_id}, {"$push": {"members": member}, "$inc": {"version": 1}})
    return name.lower()


def trip_routes(app: FastAPI) -> list[tuple[str, str]]:
    """Every address about one trip, read from the app's own list, so a new one is
    tested without anyone remembering to add it here."""
    found = [
        (method.upper(), path)
        for path, methods in app.openapi()["paths"].items()
        if "{trip_id}" in path
        for method in methods
    ]
    assert len(found) >= 10, "The list came back too short, so the tests below would prove nothing"
    return found


def path_for(path: str, trip_id: str) -> str:
    return re.sub(r"\{\w+\}", "someone", path.replace("{trip_id}", trip_id))


# Seeing a trip


def test_a_stranger_gets_nothing_from_any_trip_address(app: FastAPI, sign_in: SignIn) -> None:
    trip_id = create(sign_in("Utkarsh")).json()["id"]
    mallory = sign_in("Mallory")

    for method, path in trip_routes(app):
        real = mallory.ask(method, path_for(path, trip_id))
        made_up = mallory.ask(method, path_for(path, "no-such-trip"))
        assert (real.status_code, made_up.status_code) == (404, 404), f"{method} {path}"
        # Nothing in the answer tells a real trip from a made-up one.
        assert real.json()["title"] == made_up.json()["title"]
        assert real.json()["detail"].replace(trip_id, "X") == made_up.json()["detail"].replace(
            "no-such-trip", "X"
        )


def test_nobody_signed_in_is_asked_to_sign_in_on_every_trip_address(
    app: FastAPI, client: TestClient, sign_in: SignIn
) -> None:
    trip_id = create(sign_in("Utkarsh")).json()["id"]
    for method, path in trip_routes(app):
        for which in (trip_id, "no-such-trip"):
            assert client.request(method, path_for(path, which)).status_code == 401, f"{method} {path}"
    assert client.get("/api/trips").status_code == 401


def test_one_trips_expenses_never_show_in_another(sign_in: SignIn) -> None:
    utkarsh, mallory = sign_in("Utkarsh"), sign_in("Mallory")
    mine, theirs = create(utkarsh).json(), create(mallory).json()
    key = str(uuid.uuid4())

    def spend(person: Person, trip: dict[str, Any], what: str) -> httpx.Response:
        body = {
            "description": what,
            "category": "food",
            "date": "2027-06-02",
            "status": "paid",
            "paidBy": trip["you"],
            "amount": {"amountMinor": 50000, "currency": "INR"},
            "split": {"mode": "equal", "participants": [trip["you"]]},
        }
        return person.ask(
            "POST", f"/api/trips/{trip['id']}/expenses", json=body, headers={"Idempotency-Key": key}
        )

    assert spend(utkarsh, mine, "Momos").json()["addedBy"] == mine["you"]
    # The same key in another trip is a different expense, not a replay of the first.
    assert spend(mallory, theirs, "Chai").headers["Idempotent-Replayed"] == "false"
    assert [e["description"] for e in utkarsh.ask("GET", f"/api/trips/{mine['id']}/expenses").json()] == [
        "Momos"
    ]
    assert spend(mallory, mine, "Not my trip").status_code == 404


def test_a_removed_person_loses_the_trip_at_once(sign_in: SignIn, db: Db) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip_id = create(utkarsh).json()["id"]
    member = join(db, trip_id, ankit, "Ankit")
    assert ankit.ask("GET", f"/api/trips/{trip_id}").status_code == 200

    assert utkarsh.ask("DELETE", f"/api/trips/{trip_id}/members/{member}").status_code == 200
    assert ankit.ask("GET", f"/api/trips/{trip_id}").status_code == 404
    assert ankit.ask("GET", "/api/trips").json() == []

    back = utkarsh.ask("POST", f"/api/trips/{trip_id}/members/{member}/add-back")
    assert [m["role"] for m in back.json()["members"] if m["id"] == member] == ["crew"]
    assert ankit.ask("GET", f"/api/trips/{trip_id}").status_code == 200


# The demo


def test_anyone_may_look_around_the_demo_but_not_run_it(client: TestClient, sign_in: SignIn) -> None:
    demo = client.get(f"/api/trips/{DEMO}")
    assert demo.status_code == 200
    assert "you" not in demo.json()
    assert client.get(f"/api/trips/{DEMO}/balances").status_code == 200

    refused = client.put(f"/api/trips/{DEMO}/members/ankit/admin")
    assert refused.status_code == 403
    assert refused.json()["detail"] == "Ask an admin of this trip: Utkarsh Kumar."
    assert sign_in("Mallory").ask("DELETE", f"/api/trips/{DEMO}/members/ankit").status_code == 403


# Creating a trip


def test_whoever_creates_a_trip_is_its_first_admin(sign_in: SignIn) -> None:
    utkarsh = sign_in("Utkarsh")
    made = create(utkarsh)
    assert made.status_code == 201
    trip = made.json()
    assert made.headers["Location"] == f"/api/trips/{trip['id']}"
    assert trip["members"] == [{"id": trip["you"], "name": "Utkarsh", "role": "admin", "removed": False}]
    assert (trip["createdBy"], trip["kind"]) == (trip["you"], "group")
    assert utkarsh.ask("GET", "/api/trips").json() == [trip]
    assert "example.com" not in made.text  # emails stay private


def test_a_retry_makes_one_trip(sign_in: SignIn, db: Db) -> None:
    utkarsh, mallory = sign_in("Utkarsh"), sign_in("Mallory")
    key = str(uuid.uuid4())
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(lambda _: create(utkarsh, key), range(6)))
    assert {a.status_code for a in answers} == {201}
    assert len({a.json()["id"] for a in answers}) == 1
    assert create(utkarsh, key, name="Another").status_code == 422
    # Somebody else using the same key gets their own trip, never this one.
    assert create(mallory, key).json()["id"] != answers[0].json()["id"]


@pytest.mark.parametrize(
    ("changes", "status"),
    [
        ({"endDate": "2027-05-01"}, 422),
        ({"homeCurrency": "ZZZ"}, 422),
        ({"name": "   "}, 400),
        ({"name": "x" * 81}, 400),
    ],
)
def test_refuses_a_trip_that_makes_no_sense(sign_in: SignIn, changes: dict[str, str], status: int) -> None:
    assert create(sign_in("Utkarsh"), **changes).status_code == status


# Running the crew


def test_crew_cannot_change_the_crew(app: FastAPI, sign_in: SignIn, db: Db) -> None:
    trip_id = create(sign_in("Utkarsh")).json()["id"]
    ankit = sign_in("Ankit")
    me = join(db, trip_id, ankit, "Ankit")

    crew_routes = [(m, p) for m, p in trip_routes(app) if "members" in p or "invites" in p]
    assert len(crew_routes) >= 6
    for method, path in crew_routes:
        url = re.sub(r"\{\w+\}", me, path.replace("{trip_id}", trip_id))
        assert ankit.ask(method, url, json={"name": "Friend"}).status_code == 403, f"{method} {path}"


def test_an_admin_invites_and_cancels(sign_in: SignIn) -> None:
    utkarsh = sign_in("Utkarsh")
    trip_id = create(utkarsh).json()["id"]
    trip = utkarsh.ask("POST", f"/api/trips/{trip_id}/invites", json={"name": " Pranay "}).json()
    assert [i["name"] for i in trip["invites"]] == ["Pranay"]
    assert len(trip["members"]) == 1  # not in the money split until they join

    url = f"/api/trips/{trip_id}/invites/{trip['invites'][0]['id']}"
    assert utkarsh.ask("DELETE", url).json()["invites"] == []
    assert utkarsh.ask("DELETE", url).status_code == 422


def test_admins_promote_and_the_last_one_cannot_step_down(sign_in: SignIn, db: Db) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = create(utkarsh).json()
    base, me = f"/api/trips/{trip['id']}/members", trip["you"]
    other = join(db, trip["id"], ankit, "Ankit")

    alone = utkarsh.ask("DELETE", f"{base}/{me}/admin")
    assert alone.status_code == 422
    assert "Make someone else an admin first" in alone.json()["detail"]
    assert utkarsh.ask("DELETE", f"{base}/{me}").status_code == 422  # nor remove themselves

    assert utkarsh.ask("PUT", f"{base}/{other}/admin").status_code == 200
    # The creator has no special protection, the same as WhatsApp.
    assert ankit.ask("DELETE", f"{base}/{me}/admin").status_code == 200
    assert utkarsh.ask("PUT", f"{base}/{me}/admin").status_code == 403


def test_a_removed_person_cannot_count_as_the_other_admin(sign_in: SignIn, db: Db) -> None:
    """Otherwise the last real admin could step down and leave the trip with nobody in charge."""
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = create(utkarsh).json()
    base = f"/api/trips/{trip['id']}/members"
    other = join(db, trip["id"], ankit, "Ankit")
    utkarsh.ask("DELETE", f"{base}/{other}")

    assert utkarsh.ask("PUT", f"{base}/{other}/admin").status_code == 422
    assert utkarsh.ask("DELETE", f"{base}/{trip['you']}/admin").status_code == 422


def test_two_admins_at_the_same_instant_never_leave_a_trip_with_none(sign_in: SignIn, db: Db) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = create(utkarsh).json()
    base, me = f"/api/trips/{trip['id']}/members", trip["you"]
    other = join(db, trip["id"], ankit, "Ankit", role="admin")

    for _ in range(10):
        db["trips"].update_one(
            {"_id": trip["id"]}, {"$set": {"members.$[].role": "admin"}, "$inc": {"version": 1}}
        )
        with ThreadPoolExecutor(2) as pool:
            one = pool.submit(utkarsh.ask, "DELETE", f"{base}/{other}/admin")
            two = pool.submit(ankit.ask, "DELETE", f"{base}/{me}/admin")
        # One wins. The other is then crew, and is refused.
        assert sorted([one.result().status_code, two.result().status_code]) == [200, 403]
        saved = db["trips"].find_one({"_id": trip["id"]})
        assert saved is not None
        assert [m["role"] for m in saved["members"]].count("admin") == 1


def test_many_changes_at_once_are_all_kept(sign_in: SignIn) -> None:
    utkarsh = sign_in("Utkarsh")
    trip_id = create(utkarsh).json()["id"]
    names = [f"Friend {n}" for n in range(6)]

    def invite(name: str) -> int:
        return utkarsh.ask("POST", f"/api/trips/{trip_id}/invites", json={"name": name}).status_code

    with ThreadPoolExecutor(6) as pool:
        answers = pool.map(invite, names)
    assert set(answers) == {201}
    trip = utkarsh.ask("GET", f"/api/trips/{trip_id}").json()
    assert sorted(i["name"] for i in trip["invites"]) == names
