"""Signing in with an emailed link, over HTTP, against a real MongoDB (ADR-0022)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pymongo.database import Database

from caravan.api.app import create_app
from caravan.api.settings import Settings
from caravan.services.mail import ConsoleMail, MailFailed, SmtpMail
from tests.api.conftest import Inbox

ME = "utkarsh@gmail.com"
type Db = Database[dict[str, Any]]


def ask(client: TestClient, email: str = ME, **more: Any) -> httpx.Response:
    return client.post("/api/auth/links", json={"email": email, **more})


def use(client: TestClient, token: str) -> httpx.Response:
    return client.post("/api/auth/session", json={"token": token})


def forget_the_wait(db: Db) -> None:
    """Pretend 30 seconds went by."""
    db["throttles"].update_many(
        {"_id": {"$regex": "^links:wait:"}}, {"$set": {"expiresAt": datetime.now(UTC)}}
    )


def test_a_link_signs_you_in_and_you_stay_signed_in(client: TestClient, inbox: Inbox) -> None:
    sent = ask(client, "  Utkarsh@Gmail.com", name="Utkarsh Kumar", kind="group")
    assert sent.status_code == 202
    assert sent.json() == {
        "maskedEmail": "u•••@gmail.com",
        "worksForMinutes": 15,
        "resendAfterSeconds": 30,
        "testInbox": "log",  # the tests run like a laptop with no real mail
    }
    assert inbox.emails[0][0] == ME

    signed_in = use(client, inbox.last_token())
    assert signed_in.status_code == 200
    body = signed_in.json()
    assert (body["isNew"], body["kind"]) == (True, "group")
    assert (body["account"]["name"], body["account"]["email"]) == ("Utkarsh Kumar", ME)

    assert client.get("/api/auth/me").json() == body["account"]


def test_the_answer_never_carries_the_link_or_the_session(client: TestClient, inbox: Inbox) -> None:
    sent = ask(client)
    token = inbox.last_token()
    assert token not in sent.text
    signed_in = use(client, token)
    assert client.cookies["caravan_session"] not in signed_in.text


def test_scripts_cannot_read_the_cookie_and_other_sites_cannot_post_with_it(
    client: TestClient, inbox: Inbox
) -> None:
    ask(client)
    cookie = use(client, inbox.last_token()).headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "max-age=2592000" in cookie  # 30 days


def test_an_https_site_uses_the_stricter_cookie(mongodb_uri: str, db: Db, inbox: Inbox) -> None:
    db["throttles"].delete_many({})
    settings = Settings(mongodb_uri=mongodb_uri, caravan_web_url="https://caravan.example")
    with TestClient(create_app(settings, mail=inbox), base_url="https://caravan.example") as client:
        ask(client)
        cookie = use(client, inbox.last_token()).headers["set-cookie"]
        assert cookie.startswith("__Host-caravan_session=")
        assert "Secure" in cookie
        assert client.get("/api/auth/me").status_code == 200


def test_says_the_same_whether_or_not_there_is_an_account(client: TestClient, inbox: Inbox) -> None:
    ask(client)
    use(client, inbox.last_token())
    known, unknown = ask(client, "utkarsh@yahoo.com"), ask(client, "uma@yahoo.com")
    assert known.json() == unknown.json()
    # The email itself is the same too, apart from the token.
    first, second = (body.split("token=")[0] for _, _, body in inbox.emails[-2:])
    assert first == second


def test_a_returning_person_keeps_their_account_and_name(client: TestClient, inbox: Inbox, db: Db) -> None:
    ask(client, name="Utkarsh Kumar")
    first = use(client, inbox.last_token()).json()
    forget_the_wait(db)
    ask(client, name="Somebody Else")
    second = use(client, inbox.last_token()).json()

    assert second["isNew"] is False
    assert second["account"] == first["account"]
    assert db["accounts"].count_documents({}) == 1


def test_a_link_works_once(client: TestClient, inbox: Inbox) -> None:
    ask(client)
    token = inbox.last_token()
    assert use(client, token).status_code == 200
    again = use(client, token)
    assert again.status_code == 410
    assert again.json()["title"] == "This link no longer works"


def test_two_clicks_at_the_same_instant_sign_in_once(client: TestClient, inbox: Inbox, db: Db) -> None:
    ask(client)
    token = inbox.last_token()
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda _: use(client, token).status_code, range(8)))
    assert sorted(answers) == [200] + [410] * 7
    assert db["sessions"].count_documents({}) == 1


def test_an_old_link_says_it_expired(client: TestClient, inbox: Inbox, db: Db) -> None:
    ask(client)
    db["signInLinks"].update_many({}, {"$set": {"expiresAt": datetime.now(UTC) - timedelta(seconds=1)}})
    late = use(client, inbox.last_token())
    assert late.status_code == 410
    assert late.json()["title"] == "This link has expired"
    assert client.get("/api/auth/me").status_code == 401


def test_a_made_up_link_does_nothing(client: TestClient) -> None:
    assert use(client, "not-a-real-token").json()["title"] == "This link no longer works"


def test_the_next_link_waits_30_seconds(client: TestClient, inbox: Inbox, db: Db) -> None:
    ask(client)
    too_soon = ask(client)
    assert too_soon.status_code == 429
    assert 1 <= int(too_soon.headers["Retry-After"]) <= 30
    assert len(inbox.emails) == 1

    forget_the_wait(db)
    assert ask(client).status_code == 202


def test_ten_requests_at_once_send_one_email(client: TestClient, inbox: Inbox) -> None:
    with ThreadPoolExecutor(10) as pool:
        answers = list(pool.map(lambda _: ask(client).status_code, range(10)))
    assert sorted(answers) == [202] + [429] * 9
    assert len(inbox.emails) == 1


def test_nobody_can_fill_someone_elses_inbox(client: TestClient, inbox: Inbox, db: Db) -> None:
    answers = []
    for _ in range(7):
        answers.append(ask(client).status_code)
        forget_the_wait(db)
    assert answers == [202] * 5 + [429] * 2
    assert len(inbox.emails) == 5


def test_one_caller_cannot_email_the_whole_world(client: TestClient, inbox: Inbox) -> None:
    answers = [ask(client, f"person{n}@example.com").status_code for n in range(22)]
    assert answers == [202] * 20 + [429] * 2


def test_the_caller_cannot_dodge_the_limit_by_faking_its_address(
    mongodb_uri: str, db: Db, inbox: Inbox
) -> None:
    db["throttles"].delete_many({})
    settings = Settings(mongodb_uri=mongodb_uri, caravan_proxy_hops=1)
    with TestClient(create_app(settings, mail=inbox)) as client:

        def ask_as(n: int, real: str) -> int:
            # The caller writes the first address; our proxy adds the real one at the end.
            return client.post(
                "/api/auth/links",
                json={"email": f"p{n}@example.com"},
                headers={"X-Forwarded-For": f"10.0.0.{n}, {real}"},
            ).status_code

        assert [ask_as(n, "1.2.3.4") for n in range(21)] == [202] * 20 + [429]
        assert ask_as(99, "5.6.7.8") == 202  # someone else is not held back


def test_our_own_worker_is_believed_about_who_asks_and_nobody_else_is(
    mongodb_uri: str, db: Db, inbox: Inbox
) -> None:
    db["throttles"].delete_many({})
    settings = Settings(mongodb_uri=mongodb_uri, caravan_proxy_secret=SecretStr("only-we-know"))
    with TestClient(create_app(settings, mail=inbox)) as client:

        def ask_as(n: int, client_address: str, secret: str) -> int:
            return client.post(
                "/api/auth/links",
                json={"email": f"q{n}@example.com"},
                headers={"X-Caravan-Client": client_address, "X-Caravan-Proxy": secret},
            ).status_code

        assert [ask_as(n, "1.2.3.4", "only-we-know") for n in range(21)] == [202] * 20 + [429]
        assert ask_as(30, "5.6.7.8", "only-we-know") == 202
        # Someone calling the API directly makes up a new address each time. It does not help.
        faked = [ask_as(40 + n, f"9.9.9.{n}", "a guess") for n in range(21)]
        assert faked == [202] * 20 + [429]


def test_points_out_a_typo_without_sending_anything(client: TestClient, inbox: Inbox) -> None:
    wrong = ask(client, "utkarsh@gmail")
    assert wrong.status_code == 422
    assert wrong.json()["detail"] == "That does not look like an email address."
    assert inbox.emails == []


def test_signing_out_ends_the_session_on_the_server_too(client: TestClient, inbox: Inbox) -> None:
    ask(client)
    use(client, inbox.last_token())
    copied = client.cookies["caravan_session"]

    assert client.delete("/api/auth/session").status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set("caravan_session", copied)
    assert client.get("/api/auth/me").status_code == 401


def test_a_visit_restarts_the_30_days_but_cannot_revive_an_old_session(
    client: TestClient, inbox: Inbox, db: Db
) -> None:
    ask(client)
    use(client, inbox.last_token())
    soon = datetime.now(UTC) + timedelta(days=1)
    db["sessions"].update_many({}, {"$set": {"expiresAt": soon}})
    assert client.get("/api/auth/me").status_code == 200
    session = db["sessions"].find_one({})
    assert session is not None
    assert session["expiresAt"] > soon + timedelta(days=28)

    db["sessions"].update_many({}, {"$set": {"expiresAt": datetime.now(UTC) - timedelta(seconds=1)}})
    assert client.get("/api/auth/me").status_code == 401


def test_the_database_never_holds_a_working_link_or_session(client: TestClient, inbox: Inbox, db: Db) -> None:
    ask(client)
    token = inbox.last_token()
    use(client, token)
    stored = str(list(db["signInLinks"].find())) + str(list(db["sessions"].find()))
    assert token not in stored
    assert client.cookies["caravan_session"] not in stored


@pytest.mark.parametrize(
    ("origin", "status"),
    [
        ("http://localhost:5173", 202),
        ("http://localhost:3000", 202),  # the web app in Docker, still this laptop
        ("https://evil.example", 403),
        ("http://localhost.evil.example", 403),
        ("null", 403),
    ],
)
def test_refuses_changes_that_come_from_another_website(client: TestClient, origin: str, status: int) -> None:
    answer = client.post("/api/auth/links", json={"email": ME}, headers={"Origin": origin})
    assert answer.status_code == status


def test_another_website_cannot_change_a_trip_either(client: TestClient) -> None:
    answer = client.post(
        "/api/trips/himalayan-2026/expenses", json={}, headers={"Origin": "https://evil.example"}
    )
    assert answer.status_code == 403


def test_an_online_site_with_no_mail_server_says_so_instead_of_logging_links(mongodb_uri: str) -> None:
    settings = Settings(mongodb_uri=mongodb_uri, caravan_web_url="https://caravan.example")
    with TestClient(create_app(settings)) as client:
        assert ask(client).status_code == 503


def test_a_broken_mail_server_is_a_try_again_not_a_crash(app: FastAPI) -> None:
    class Broken:
        async def send(self, to: str, subject: str, body: str) -> None:
            raise MailFailed

    with TestClient(app) as client:
        app.state.account_service._mail = Broken()
        assert ask(client).status_code == 503


def test_settings_pick_the_mail_server() -> None:
    assert isinstance(Settings().mail(), ConsoleMail)
    smtp = Settings(smtp_host="localhost", smtp_port=1025, smtp_security="none").mail()
    assert isinstance(smtp, SmtpMail)
    secret = Settings(smtp_host="mail.example", smtp_username="u", smtp_password="hush").mail()  # type: ignore[arg-type]
    assert "hush" not in repr(secret)
