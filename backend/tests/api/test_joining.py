"""Solo and group trips, the money agreement, and joining with a link (ADR-0021, 0023, 0024)."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from pymongo.database import Database

from tests.api.conftest import Person, SignIn

type Db = Database[dict[str, Any]]
type Trip = dict[str, Any]

TERMS = {
    "splitRule": "shared-equal",
    "dropoutRule": "they-pay",
    "perPersonEstimateMinor": 1500000,
    "optOutDate": "2027-05-15",
}
SETUP = {
    "style": {"pace": "slow", "sleep": "dorm", "company": "meet", "dailyBudgetMinor": 180000},
    "checkIn": "night",
    "contacts": [{"name": "Mum", "email": " Mum@Example.com ", "relation": "Family", "seesPlan": True}],
}


def create(person: Person, **changes: Any) -> httpx.Response:
    trip = {"name": "Spiti", "startDate": "2027-06-01", "endDate": "2027-06-08", **changes}
    return person.ask("POST", "/api/trips", json=trip, headers={"Idempotency-Key": str(uuid.uuid4())})


def made(person: Person, **changes: Any) -> Trip:
    answer = create(person, **changes)
    assert answer.status_code == 201, answer.text
    trip: Trip = answer.json()
    return trip


def join(person: Person, code: str, invite_id: str | None = None) -> httpx.Response:
    return person.ask("POST", "/api/join", json={"code": code, "inviteId": invite_id})


def names(trip: Trip) -> list[tuple[str, str]]:
    return [(m["name"], m["role"]) for m in trip["members"]]


# Joining


def test_a_friend_looks_signs_in_and_joins_as_crew(client: TestClient, sign_in: SignIn) -> None:
    trip = made(sign_in("Utkarsh"), destination="Kaza", invites=["Ankit", "Pranay"])
    code = trip["joinLink"]["code"]

    before = client.post("/api/join/look", json={"code": code}).json()
    assert (before["tripName"], before["destination"], before["invitedBy"]) == ("Spiti", "Kaza", "Utkarsh")
    assert before["people"] == 1
    assert before["waitingFor"] == []  # friends' names wait until we know who is asking
    assert trip["id"] not in str(before)
    assert client.post("/api/join", json={"code": code}).status_code == 401

    ankit = sign_in("Ankit")
    waiting = ankit.ask("POST", "/api/join/look", json={"code": code}).json()["waitingFor"]
    joined = join(ankit, code, next(i["id"] for i in waiting if i["name"] == "Ankit"))
    assert joined.status_code == 200
    assert names(joined.json()) == [("Utkarsh", "admin"), ("Ankit", "crew")]
    assert [i["name"] for i in joined.json()["invites"]] == ["Pranay"]
    assert "joinLink" not in joined.json()  # crew cannot add people, so they never see the link
    assert ankit.ask("GET", f"/api/trips/{trip['id']}").status_code == 200
    assert ankit.ask("POST", "/api/join/look", json={"code": code}).json()["alreadyIn"] == trip["id"]


def test_looking_never_joins_and_joining_twice_is_harmless(sign_in: SignIn) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = made(utkarsh)
    code = trip["joinLink"]["code"]
    ankit.ask("POST", "/api/join/look", json={"code": code})
    assert ankit.ask("GET", "/api/trips").json() == []

    with ThreadPoolExecutor(5) as pool:
        answers = list(pool.map(lambda _: join(ankit, code), range(5)))
    assert {a.status_code for a in answers} == {200}
    assert len(utkarsh.ask("GET", f"/api/trips/{trip['id']}").json()["members"]) == 2


def test_friends_who_join_at_the_same_instant_all_get_in(sign_in: SignIn) -> None:
    utkarsh = sign_in("Utkarsh")
    trip = made(utkarsh)
    friends = [sign_in(name) for name in ("Ankit", "Aiiyan", "Pranay", "Vivek", "Suraj")]
    with ThreadPoolExecutor(5) as pool:
        answers = list(pool.map(lambda f: join(f, trip["joinLink"]["code"]), friends))
    assert {a.status_code for a in answers} == {200}
    after = utkarsh.ask("GET", f"/api/trips/{trip['id']}").json()
    assert sorted(m["name"] for m in after["members"]) == [
        "Aiiyan",
        "Ankit",
        "Pranay",
        "Suraj",
        "Utkarsh",
        "Vivek",
    ]


def test_a_link_that_is_wrong_old_replaced_or_stopped_gives_the_same_answer(sign_in: SignIn, db: Db) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = made(utkarsh)
    url, first = f"/api/trips/{trip['id']}/join-link", trip["joinLink"]["code"]

    replaced = utkarsh.ask("POST", url).json()["joinLink"]["code"]
    assert replaced != first
    db["trips"].update_one(
        {"_id": trip["id"]}, {"$set": {"joinLink.expiresAt": datetime.now(UTC) - timedelta(seconds=1)}}
    )
    refusals = [join(ankit, "made-up"), join(ankit, first), join(ankit, replaced)]
    stopped = utkarsh.ask("POST", url).json()["joinLink"]["code"]
    assert "joinLink" not in utkarsh.ask("DELETE", url).json()
    refusals += [join(ankit, stopped), ankit.ask("POST", "/api/join/look", json={"code": stopped})]

    assert {a.status_code for a in refusals} == {410}
    assert len({a.json()["detail"] for a in refusals}) == 1


def test_only_an_admin_handles_the_link(client: TestClient, sign_in: SignIn) -> None:
    trip = made(sign_in("Utkarsh"))
    ankit = sign_in("Ankit")
    join(ankit, trip["joinLink"]["code"])
    url = f"/api/trips/{trip['id']}/join-link"
    assert ankit.ask("POST", url).status_code == 403
    assert ankit.ask("DELETE", url).status_code == 403
    assert client.post("/api/trips/himalayan-2026/join-link").status_code == 403


def test_someone_removed_cannot_come_back_through_a_link(sign_in: SignIn) -> None:
    utkarsh, ankit, mallory = sign_in("Utkarsh"), sign_in("Ankit"), sign_in("Mallory")
    trip = made(utkarsh)
    code = trip["joinLink"]["code"]
    me = join(ankit, code).json()["you"]
    after = utkarsh.ask("DELETE", f"/api/trips/{trip['id']}/members/{me}").json()

    # The old link stopped, so they cannot hand it to anyone either.
    assert "joinLink" not in after
    assert join(mallory, code).status_code == 410
    fresh = utkarsh.ask("POST", f"/api/trips/{trip['id']}/join-link").json()["joinLink"]["code"]
    refused = join(ankit, fresh)
    assert refused.status_code == 403
    assert "Ask Utkarsh to add you back" in refused.json()["detail"]


def test_a_full_trip_lets_nobody_else_in(sign_in: SignIn, db: Db) -> None:
    trip = made(sign_in("Utkarsh"))
    crowd = [{"id": f"p{n}", "name": f"P{n}", "role": "crew", "removed": False} for n in range(49)]
    db["trips"].update_one({"_id": trip["id"]}, {"$push": {"members": {"$each": crowd}}})
    assert join(sign_in("Ankit"), trip["joinLink"]["code"]).status_code == 422


# Solo: a group of one


def test_a_solo_trip_becomes_a_group_when_a_friend_joins(sign_in: SignIn) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    solo = made(utkarsh, kind="solo", yourSetup=SETUP)
    assert (solo["kind"], names(solo)) == ("solo", [("Utkarsh", "admin")])
    assert "joinLink" not in solo  # nobody gets in until you ask for a link

    linked = utkarsh.ask("POST", f"/api/trips/{solo['id']}/join-link").json()
    assert linked["kind"] == "solo"  # a link nobody opens changes nothing
    joined = join(ankit, linked["joinLink"]["code"])
    assert joined.json()["kind"] == "group"

    mine = utkarsh.ask("GET", f"/api/trips/{solo['id']}").json()
    assert mine["yourSetup"]["contacts"][0]["email"] == "mum@example.com"
    # Your budget and your mother's address stay yours.
    assert "yourSetup" not in joined.json()
    assert "mum@example.com" not in joined.text
    assert "180000" not in joined.text


def test_a_removed_persons_private_part_is_deleted(sign_in: SignIn, db: Db) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = made(utkarsh)
    me = join(ankit, trip["joinLink"]["code"]).json()["you"]
    assert ankit.ask("PUT", f"/api/trips/{trip['id']}/my-setup", json=SETUP).json()["yourSetup"]["checkIn"]
    utkarsh.ask("DELETE", f"/api/trips/{trip['id']}/members/{me}")
    assert "mum@example.com" not in str(db["trips"].find_one({"_id": trip["id"]}))


@pytest.mark.parametrize(
    "contacts",
    [
        [{"name": "Me", "email": "UTKARSH@example.com"}],
        [{"name": "Mum", "email": "mum@example.com"}, {"name": "Mom", "email": "MUM@example.com"}],
        [{"name": "Mum", "email": "not an address"}],
    ],
)
def test_refuses_safety_contacts_that_would_not_help(sign_in: SignIn, contacts: list[dict[str, str]]) -> None:
    assert create(sign_in("Utkarsh"), kind="solo", yourSetup={"contacts": contacts}).status_code == 422


def test_a_solo_trip_has_nobody_to_agree_with(sign_in: SignIn) -> None:
    utkarsh = sign_in("Utkarsh")
    assert create(utkarsh, kind="solo", agreement=TERMS).status_code == 422
    assert create(utkarsh, kind="solo", invites=["Ankit"]).status_code == 422


# The money agreement


def agreed(trip: Trip) -> list[str]:
    return [a["memberId"] for a in trip["agreement"]["agreed"]]


def test_whoever_writes_the_agreement_has_agreed_and_the_rest_tick(sign_in: SignIn) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = made(utkarsh, agreement=TERMS)
    base = f"/api/trips/{trip['id']}/agreement"
    assert trip["agreement"]["terms"] == TERMS
    assert (trip["agreement"]["version"], agreed(trip)) == (1, [trip["you"]])

    me = join(ankit, trip["joinLink"]["code"]).json()["you"]
    assert agreed(ankit.ask("POST", f"{base}/agree", json={"version": 1}).json()) == [trip["you"], me]
    assert ankit.ask("POST", f"{base}/agree", json={"version": 1}).status_code == 200  # twice is fine

    # Changing it asks everyone again. The one who changed it has agreed.
    dearer = {**TERMS, "perPersonEstimateMinor": 2000000}
    change = {"terms": dearer, "basedOnVersion": 1}
    assert ankit.ask("PUT", base, json=change).status_code == 403
    changed = utkarsh.ask("PUT", base, json=change).json()
    assert (changed["agreement"]["version"], agreed(changed)) == (2, [trip["you"]])

    # Ankit still has the cheaper one on screen. His tick must not count for the dearer one.
    assert ankit.ask("POST", f"{base}/agree", json={"version": 1}).status_code == 409


def test_two_admins_cannot_overwrite_each_others_agreement(sign_in: SignIn, db: Db) -> None:
    utkarsh, ankit = sign_in("Utkarsh"), sign_in("Ankit")
    trip = made(utkarsh)
    join(ankit, trip["joinLink"]["code"])
    everyone_admin = {"$set": {"members.$[].role": "admin"}, "$inc": {"version": 1}}
    db["trips"].update_one({"_id": trip["id"]}, everyone_admin)
    url, body = f"/api/trips/{trip['id']}/agreement", {"terms": TERMS, "basedOnVersion": 0}
    with ThreadPoolExecutor(2) as pool:
        both = list(pool.map(lambda p: p.ask("PUT", url, json=body), (utkarsh, ankit)))
    assert sorted(a.status_code for a in both) == [200, 409]


@pytest.mark.parametrize(
    "terms",
    [
        {"perPersonEstimateMinor": 0},
        {"depositMinor": -5},
        {"depositDue": "2027-05-01"},
        {"optOutDate": "2027-07-01"},
    ],
)
def test_refuses_an_agreement_that_makes_no_sense(sign_in: SignIn, terms: dict[str, Any]) -> None:
    whole = {"splitRule": "all-equal", "dropoutRule": "group-covers", **terms}
    assert create(sign_in("Utkarsh"), agreement=whole).status_code == 422


def test_a_visitor_cannot_agree_in_the_demo(client: TestClient, sign_in: SignIn) -> None:
    url = "/api/trips/himalayan-2026/agreement/agree"
    assert client.post(url, json={"version": 1}).status_code == 403
    assert sign_in("Mallory").ask("POST", url, json={"version": 1}).status_code == 403
