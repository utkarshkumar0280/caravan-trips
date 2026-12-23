"""Missed check-ins: who hears what, and what happens when something breaks halfway (ADR-0010)."""

import datetime as dt
import uuid
from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo.database import Database

from caravan.persistence.check_ins import CheckInRepository
from caravan.services.mail import MailFailed
from tests.api.conftest import Inbox, Person, SignIn
from tests.api.test_trip_permissions import create, join

type Db = Database[dict[str, Any]]

TODAY = dt.datetime.now(dt.UTC).date()
SETUP = {
    "contacts": [
        {"name": "Mum", "email": "mum@old-address.example", "seesPlan": True},
        {"name": "Vikas", "email": "vikas@example.com", "seesPlan": False},
    ]
}


class Traveller:
    """Utkarsh, on his own, with the clock in our hands."""

    def __init__(self, app: FastAPI, client: TestClient, sign_in: SignIn, db: Db, inbox: Inbox) -> None:
        self.app, self.client, self.db, self.inbox = app, client, db, inbox
        self.utkarsh = sign_in("Utkarsh")
        dates = {"startDate": str(TODAY), "endDate": str(TODAY + dt.timedelta(days=7))}
        trip = create(self.utkarsh, kind="solo", destination="Kaza", yourSetup=SETUP, **dates).json()
        self.id, self.you = trip["id"], trip["you"]
        self.url = f"/api/trips/{self.id}"
        self.codes = {c["name"]: c["code"] for c in trip["yourSetup"]["contacts"]}

    def plan(self, key: str | None = None, days: int = 1, **changes: Any) -> httpx.Response:
        body = {
            "date": str(TODAY + dt.timedelta(days=days)),
            "time": "21:00",
            "zone": "Asia/Kolkata",
            "label": "Tonight",
            **changes,
        }
        return self.utkarsh.ask("POST", f"{self.url}/check-ins", json=body, headers=_key(key))

    def due(self, minutes_ago: float) -> str:
        """A check-in that was due this long ago."""
        made: str = self.plan().json()["id"]
        self.move(made, minutes_ago)
        return made

    def move(self, check_in: str, minutes_ago: float) -> None:
        due = dt.datetime.now(dt.UTC) - dt.timedelta(minutes=minutes_ago)
        self.db["checkIns"].update_one({"_id": check_in}, {"$set": {"due": due}})
        self.db["checkIns"].update_one(
            {"_id": check_in, "nextAt": {"$exists": True}}, {"$set": {"nextAt": dt.datetime.now(dt.UTC)}}
        )

    def tick(self) -> list[tuple[str, str]]:
        """Let the clock look once. Returns who got which email since the last time."""
        self.inbox.emails.clear()
        assert self.client.portal is not None
        self.client.portal.call(self.app.state.clockwork.run_once)
        return [(to, subject) for to, subject, _ in self.inbox.emails]

    def ok(self, check_in: str) -> httpx.Response:
        return self.utkarsh.ask("PUT", f"{self.url}/check-ins/{check_in}/ok")

    def mine(self) -> list[dict[str, Any]]:
        found: list[dict[str, Any]] = self.utkarsh.ask("GET", f"{self.url}/check-ins").json()
        return found


def _key(key: str | None = None) -> dict[str, str]:
    return {"Idempotency-Key": key or str(uuid.uuid4())}


def yes(person: Person, code: str) -> httpx.Response:
    return person.ask("POST", "/api/safety/yes", json={"code": code})


@pytest.fixture
def solo(app: FastAPI, client: TestClient, sign_in: SignIn, db: Db, inbox: Inbox) -> Traveller:
    return Traveller(app, client, sign_in, db, inbox)


@pytest.fixture
def mum(sign_in: SignIn, solo: Traveller) -> Person:
    """She said yes, from another address than the one Utkarsh typed."""
    person = sign_in("Mum")
    assert yes(person, solo.codes["Mum"]).status_code == 200
    return person


REMINDER = ("utkarsh@example.com", "Time to check in: Tonight")
ALARM = ("mum@example.com", "Utkarsh has not checked in")
FINE = ("mum@example.com", "Utkarsh is OK")


# The timeline


def test_you_are_reminded_twice_and_then_your_people_hear_it(solo: Traveller, mum: Person) -> None:
    check_in = solo.plan().json()["id"]
    assert solo.tick() == []
    solo.move(check_in, 0.1)
    assert solo.tick() == [REMINDER]
    assert "we email Mum by" in solo.inbox.emails[0][2]
    assert f"/trips/{solo.id}/safety" in solo.inbox.emails[0][2]
    assert solo.tick() == []
    solo.move(check_in, 5.1)
    assert solo.tick() == [REMINDER]
    solo.move(check_in, 14.1)
    assert solo.tick() == [ALARM]  # Vikas never said yes, so he hears nothing
    assert solo.tick() == []
    seen = solo.mine()[0]
    assert (seen["told"], "toldAt" in seen, "doneAt" in seen) == (1, True, False)


def test_saying_ok_in_time_keeps_everyone_calm(solo: Traveller, mum: Person) -> None:
    check_in = solo.due(6)
    assert solo.tick() == [REMINDER]
    assert "doneAt" in solo.ok(check_in).json()
    solo.move(check_in, 20)
    assert solo.tick() == []
    assert solo.ok(check_in).status_code == 200  # twice is fine


def test_saying_ok_late_tells_your_people_that_you_are_fine(solo: Traveller, mum: Person) -> None:
    check_in = solo.due(15)
    assert solo.tick() == [ALARM]
    headers = _key()
    delete = f"{solo.url}/check-ins/{check_in}?basedOnVersion=1"
    assert solo.utkarsh.ask("DELETE", delete, headers=headers).status_code == 422  # not a way to hide it
    solo.ok(check_in)
    assert solo.tick() == [FINE]
    assert solo.tick() == []


def test_a_server_that_slept_for_hours_still_tells(solo: Traveller, mum: Person) -> None:
    solo.due(300)
    assert solo.tick() == [ALARM]


# What the email says


def test_only_those_who_may_see_the_plan_read_it(solo: Traveller, mum: Person, sign_in: SignIn) -> None:
    yes(sign_in("Vikas"), solo.codes["Vikas"])
    day = str(TODAY + dt.timedelta(days=1))
    plan = {"date": day, "time": "10:00", "kind": "activity", "title": "Key Monastery", "note": "secret"}
    stay = {"type": "stay", "title": "Hostel", "booked": True, "date": day, "who": [solo.you]}
    solo.utkarsh.ask("POST", f"{solo.url}/plans", json=plan, headers=_key())
    solo.utkarsh.ask("POST", f"{solo.url}/bookings", json=stay | {"address": "Main road"}, headers=_key())
    solo.due(15)
    solo.tick()
    bodies = {to: body for to, _, body in solo.inbox.emails}
    assert "- 10:00 Key Monastery\n- Staying at Hostel, Main road" in bodies["mum@example.com"]
    assert "travelling in Kaza and promised to check in at" in bodies["vikas@example.com"]
    assert "Monastery" not in bodies["vikas@example.com"]
    assert "secret" not in bodies["mum@example.com"]


def test_on_a_group_trip_the_crew_hears_it_too(solo: Traveller, mum: Person, sign_in: SignIn, db: Db) -> None:
    join(db, solo.id, sign_in("Ankit"), "Ankit")
    solo.due(15)
    assert sorted(solo.tick()) == [("ankit@example.com", ALARM[1]), ALARM]


def test_with_nobody_to_tell_the_reminder_says_so(solo: Traveller) -> None:
    check_in = solo.due(1)
    solo.tick()
    assert "nobody will be told" in solo.inbox.emails[0][2]
    solo.move(check_in, 15)
    assert solo.tick() == []
    assert (solo.mine()[0]["told"], "toldAt" in solo.mine()[0]) == (0, False)


# When things break


def test_a_failing_mail_server_is_tried_again_only_for_the_one_that_failed(
    solo: Traveller, mum: Person, sign_in: SignIn, db: Db, monkeypatch: pytest.MonkeyPatch
) -> None:
    yes(sign_in("Vikas"), solo.codes["Vikas"])
    works = solo.inbox.send

    async def refuses_mum(to: str, subject: str, body: str) -> None:
        if to == "mum@example.com":
            raise MailFailed
        await works(to, subject, body)

    monkeypatch.setattr(solo.inbox, "send", refuses_mum)
    solo.due(15)
    assert solo.tick() == [("vikas@example.com", ALARM[1])]
    monkeypatch.setattr(solo.inbox, "send", works)
    assert solo.tick() == []  # it waits a little before the next try
    db["jobs"].update_many({"state": "waiting"}, {"$set": {"runAt": dt.datetime.now(dt.UTC)}})
    assert solo.tick() == [ALARM]


def test_a_crash_after_writing_the_emails_sends_each_once(
    solo: Traveller, mum: Person, db: Db, monkeypatch: pytest.MonkeyPatch
) -> None:
    check_in = solo.due(15)

    async def crash(*_: Any) -> bool:
        raise RuntimeError("the power went out")

    with monkeypatch.context() as broken:
        broken.setattr(CheckInRepository, "step_done", crash)
        assert solo.tick() == [ALARM]
    assert solo.mine()[0]["told"] == 0  # we never got to write it down
    solo.move(check_in, 16)  # the lease is over, so it comes up again
    assert solo.tick() == []
    assert solo.mine()[0]["told"] == 1


def test_a_crash_while_sending_is_picked_up_again(solo: Traveller, mum: Person, db: Db) -> None:
    solo.due(15)
    solo.tick()
    # As if we had taken it, and then died before writing down that it went.
    past = dt.datetime.now(dt.UTC) - dt.timedelta(seconds=1)
    db["jobs"].update_one(
        {"to": "mum@example.com"},
        {"$set": {"state": "waiting", "runAt": past, "subject": ALARM[1], "body": "..."}},
    )
    assert solo.tick() == [ALARM]  # twice is better than never


def test_two_copies_of_the_server_send_one_email(solo: Traveller, mum: Person) -> None:
    solo.due(15)
    solo.inbox.emails.clear()

    async def both() -> None:
        import asyncio

        clock = solo.app.state.clockwork
        await asyncio.gather(*(clock.run_once() for _ in range(5)))

    assert solo.client.portal is not None
    solo.client.portal.call(both)
    assert [(to, subject) for to, subject, _ in solo.inbox.emails] == [ALARM]


def test_an_old_reminder_is_dropped_but_an_alarm_keeps_trying(solo: Traveller, mum: Person, db: Db) -> None:
    solo.due(1)
    db["jobs"].delete_many({})

    async def down(*_: Any) -> None:
        raise MailFailed

    solo.inbox.send, works = down, solo.inbox.send  # type: ignore[method-assign]
    solo.tick()
    now = dt.datetime.now(dt.UTC)
    db["jobs"].update_many({}, {"$set": {"runAt": now, "giveUpAt": now - dt.timedelta(minutes=1)}})
    solo.inbox.send = works  # type: ignore[method-assign]
    assert solo.tick() == []
    job = db["jobs"].find_one({})
    assert job is not None and job["state"] == "given-up" and "body" not in job


# Planning them


def test_check_ins_are_yours_alone(solo: Traveller, sign_in: SignIn, db: Db) -> None:
    ankit = sign_in("Ankit")
    join(db, solo.id, ankit, "Ankit")
    check_in = solo.plan().json()["id"]
    assert ankit.ask("GET", f"{solo.url}/check-ins").json() == []
    assert ankit.ask("PUT", f"{solo.url}/check-ins/{check_in}/ok").status_code == 404


def test_the_time_is_the_time_where_you_are(solo: Traveller) -> None:
    here, there = solo.plan().json(), solo.plan(zone="Asia/Bangkok").json()
    assert (here["due"][11:16], there["due"][11:16]) == ("15:30", "14:00")
    assert solo.plan(zone="Mars/Base").status_code == 422
    assert solo.plan(days=-2).status_code == 422
    assert solo.plan(time="9pm").status_code == 400


def test_a_retry_makes_one_and_a_deleted_one_never_rings(solo: Traveller, mum: Person) -> None:
    key = str(uuid.uuid4())
    made = solo.plan(key).json()
    assert solo.plan(key).json() == made
    url = f"{solo.url}/check-ins/{made['id']}?basedOnVersion=1"
    assert solo.utkarsh.ask("DELETE", url, headers=_key()).status_code == 204
    solo.move(made["id"], 20)
    assert solo.tick() == []


def test_it_is_too_early_to_say_ok_for_tomorrow(solo: Traveller) -> None:
    refused = solo.ok(solo.plan(days=2).json()["id"])
    assert (refused.status_code, "too early" in refused.json()["detail"]) == (422, True)


def test_someone_who_left_the_trip_alarms_nobody(solo: Traveller, mum: Person, db: Db) -> None:
    solo.due(15)
    db["trips"].update_one({"_id": solo.id}, {"$set": {"members.0.removed": True}})
    assert solo.tick() == []


# Saying yes


def test_a_contact_sees_who_asks_and_says_yes(solo: Traveller, sign_in: SignIn, client: TestClient) -> None:
    code = {"code": solo.codes["Mum"]}
    look = client.post("/api/safety/look", json=code).json()
    assert (look["traveller"], look["destination"], look["state"]) == ("Utkarsh", "Kaza", "open")
    assert client.post("/api/safety/yes", json=code).status_code == 401
    assert yes(solo.utkarsh, code["code"]).status_code == 422  # not for yourself

    mum = sign_in("Mum")
    assert yes(mum, code["code"]).json()["state"] == "yours"
    assert yes(mum, code["code"]).status_code == 200
    assert [p["traveller"] for p in mum.ask("GET", "/api/safety").json()] == ["Utkarsh"]
    # One link, one person. Nobody else can use it now.
    assert client.post("/api/safety/look", json=code).status_code == 410
    assert yes(sign_in("Mallory"), code["code"]).status_code == 410
    contact = solo.utkarsh.ask("GET", solo.url).json()["yourSetup"]["contacts"][0]
    assert (contact["email"], contact["alertsGoTo"]) == ("mum@old-address.example", "mum@example.com")


def test_changing_your_setup_keeps_the_yes_and_nobody_can_fake_one(solo: Traveller, mum: Person) -> None:
    changed = {
        "contacts": [
            {"name": "Mummy", "email": "mum@old-address.example", "alertsGoTo": "x@example.com"},
            {
                "name": "New",
                "email": "new@example.com",
                "alertsGoTo": "x@example.com",
                "code": "guess-guess-guess",
            },
        ]
    }
    after = solo.utkarsh.ask("PUT", f"{solo.url}/my-setup", json=changed).json()["yourSetup"]["contacts"]
    assert [(c["name"], c.get("alertsGoTo")) for c in after] == [("Mummy", "mum@example.com"), ("New", None)]
    assert after[1]["code"] != "guess-guess-guess"


def test_a_contact_can_stop_and_the_traveller_hears_it(solo: Traveller, mum: Person) -> None:
    code = {"code": solo.codes["Mum"]}
    assert mum.ask("POST", "/api/safety/stop", json=code).status_code == 204
    assert mum.ask("POST", "/api/safety/stop", json=code).status_code == 204
    assert mum.ask("GET", "/api/safety").json() == []
    assert solo.tick() == [("utkarsh@example.com", "Mum no longer gets your alerts")]
    solo.due(15)
    assert solo.tick() == []
    assert yes(mum, code["code"]).status_code == 410  # the old link is dead


def test_nobody_else_in_the_trip_sees_your_contacts(solo: Traveller, sign_in: SignIn, db: Db) -> None:
    ankit = sign_in("Ankit")
    join(db, solo.id, ankit, "Ankit")
    assert solo.codes["Mum"] not in ankit.ask("GET", solo.url).text
