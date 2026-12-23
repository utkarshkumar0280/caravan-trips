"""Sending email, behind one small interface.

* ``SmtpMail`` talks to any normal mail server. On a laptop that is Mailpit,
  a free local inbox at http://localhost:8025.
* ``BrevoMail`` hands the email to Brevo over HTTPS. The hosted app uses it,
  because Render's free plan blocks the ports that normal email needs.
* ``ConsoleMail`` prints the email in the API's own log, for running the API
  with nothing else started.
"""

import asyncio
import html
import json
import logging
import smtplib
import ssl
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import parseaddr
from typing import Literal, Protocol

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 10


class MailFailed(Exception):
    """The mail server could not be reached, or refused the message."""

    def __init__(self) -> None:
        super().__init__("We could not send the email just now. Please try again in a minute.")


class Mail(Protocol):
    async def send(self, to: str, subject: str, body: str) -> None: ...


class ConsoleMail:
    async def send(self, to: str, subject: str, body: str) -> None:
        # Printed, not logged. A log never holds an email or a link (ADR-0015), and
        # this one is for the person who runs the API on their own laptop.
        print(
            f"No mail server is set, so here is the email.\nTo: {to}\nSubject: {subject}\n\n{body}",
            flush=True,
        )


@dataclass(frozen=True, slots=True)
class SmtpMail:
    host: str
    port: int
    sender: str
    security: Literal["none", "starttls", "tls"] = "starttls"
    username: str | None = None
    password: str | None = field(default=None, repr=False)

    async def send(self, to: str, subject: str, body: str) -> None:
        message = EmailMessage()
        message["From"], message["To"], message["Subject"] = self.sender, to, subject
        message.set_content(body)
        try:
            # smtplib waits on the network, so it runs in a thread and the API keeps serving.
            await asyncio.to_thread(self._deliver, message)
        except (OSError, smtplib.SMTPException) as e:
            log.exception("Sending an email through %s failed", self.host)
            raise MailFailed from e

    def _deliver(self, message: EmailMessage) -> None:
        tls = ssl.create_default_context()
        with (
            smtplib.SMTP_SSL(self.host, self.port, timeout=TIMEOUT_SECONDS, context=tls)
            if self.security == "tls"
            else smtplib.SMTP(self.host, self.port, timeout=TIMEOUT_SECONDS)
        ) as server:
            if self.security == "starttls":
                server.starttls(context=tls)
            if self.username and self.password:
                server.login(self.username, self.password)
            server.send_message(message)


@dataclass(frozen=True, slots=True)
class BrevoMail:
    """Brevo's web address for sending one email. It answers 201 when it took it."""

    api_key: str = field(repr=False)
    sender: str
    url: str = "https://api.brevo.com/v3/smtp/email"

    async def send(self, to: str, subject: str, body: str) -> None:
        name, address = parseaddr(self.sender)
        message = {
            "sender": {"name": name or "Caravan Trips", "email": address},
            "to": [{"email": to}],
            "subject": subject,
            "textContent": body,
            # Brevo insists on HTML too. The link is left as plain words on purpose:
            # Brevo swaps every real <a> link for one of its own, to count clicks, and a
            # sign-in link should not take a detour. Mail apps make it clickable anyway.
            "htmlContent": "<p>" + html.escape(body).replace("\n", "<br>") + "</p>",
        }
        try:
            await asyncio.to_thread(self._deliver, json.dumps(message).encode("utf-8"))
        except urllib.error.HTTPError as e:
            # Brevo says why in its answer, like a wrong key or a sender it does not know.
            why = await asyncio.to_thread(e.read, 500)
            log.error("Brevo refused the email (%s): %s", e.code, why.decode("utf-8", "replace"))
            raise MailFailed from e
        except OSError as e:  # no answer at all: urllib's errors are all OSErrors
            log.error("Sending an email through Brevo failed: %s", e)  # the reason, never the address
            raise MailFailed from e

    def _deliver(self, message: bytes) -> None:
        headers = {"api-key": self.api_key, "Content-Type": "application/json", "Accept": "application/json"}
        request = urllib.request.Request(self.url, data=message, headers=headers, method="POST")
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS):
            pass
