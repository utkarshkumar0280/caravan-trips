"""Sending through Brevo, against a pretend Brevo on this machine."""

import asyncio
import json
import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

import pytest
from pydantic import SecretStr

from caravan.api.settings import Settings
from caravan.services.mail import BrevoMail, ConsoleMail, MailFailed

LINK = "https://caravan.example/auth/callback?token=abc_123&x=<y>"


class PretendBrevo(HTTPServer):
    answer = 201
    got: list[tuple[str | None, dict[str, Any]]]


class Desk(BaseHTTPRequestHandler):
    server: PretendBrevo

    def do_POST(self) -> None:
        body = self.rfile.read(int(self.headers["Content-Length"]))
        self.server.got.append((self.headers["api-key"], json.loads(body)))
        self.send_response(self.server.answer)
        self.end_headers()
        if self.server.answer != 201:
            self.wfile.write(b"Key not found")

    def log_message(self, format: str, *args: Any) -> None:
        pass


@pytest.fixture
def brevo() -> Iterator[PretendBrevo]:
    server = PretendBrevo(("127.0.0.1", 0), Desk)
    server.got = []
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.shutdown()
    server.server_close()


def mail(brevo: PretendBrevo) -> BrevoMail:
    return BrevoMail("key-1", "Caravan Trips <me@example.com>", f"http://127.0.0.1:{brevo.server_port}/")


def test_hands_brevo_the_letter_with_the_link_as_plain_words(brevo: PretendBrevo) -> None:
    asyncio.run(mail(brevo).send("ankit@example.com", "Sign in", f"Hi\n\n{LINK}"))
    [(key, letter)] = brevo.got
    assert key == "key-1"
    assert letter["sender"] == {"name": "Caravan Trips", "email": "me@example.com"}
    assert letter["to"] == [{"email": "ankit@example.com"}]
    assert LINK in letter["textContent"]
    assert "<a" not in letter["htmlContent"]  # Brevo would send people through its own site first
    assert "token=abc_123&amp;x=&lt;y&gt;" in letter["htmlContent"]


def test_says_so_when_brevo_refuses(brevo: PretendBrevo, caplog: pytest.LogCaptureFixture) -> None:
    brevo.answer = 401
    with pytest.raises(MailFailed):
        asyncio.run(mail(brevo).send("ankit@example.com", "Sign in", LINK))
    assert "ankit@example.com" not in caplog.text
    assert "abc_123" not in caplog.text


def test_writes_down_why_brevo_said_no(brevo: PretendBrevo, caplog: pytest.LogCaptureFixture) -> None:
    brevo.answer = 401
    with pytest.raises(MailFailed):
        asyncio.run(mail(brevo).send("ankit@example.com", "Sign in", LINK))
    assert "Brevo refused the email (401): Key not found" in caplog.text
    assert "ankit@example.com" not in caplog.text
    assert "abc_123" not in caplog.text


def test_the_settings_pick_the_postman() -> None:
    assert isinstance(Settings(brevo_api_key=SecretStr("k")).mail(), BrevoMail)
    assert isinstance(Settings().mail(), ConsoleMail)
    # A real site with no mail provider sends nothing, rather than printing links in its log.
    assert Settings(caravan_web_url="https://caravan.example").mail() is None
    # Only a laptop says where test emails are. A real site, or real emails, never do.
    inbox = "http://localhost:8025"
    laptop = Settings(smtp_host="mail", caravan_test_inbox_url=inbox)
    assert laptop.where_test_emails_go == inbox
    assert Settings().where_test_emails_go == "log"
    assert Settings(brevo_api_key=SecretStr("k"), caravan_test_inbox_url=inbox).where_test_emails_go is None
    assert Settings(caravan_web_url="https://caravan.example").where_test_emails_go is None
    assert "key-1" not in repr(BrevoMail("key-1", "me@example.com"))
