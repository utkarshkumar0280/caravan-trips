"""Sending email, behind one small interface.

* ``SmtpMail`` talks to any normal mail server. On a laptop that is Mailpit,
  a free local inbox at http://localhost:8025. Online it is whichever
  provider we pick; only settings change.
* ``ConsoleMail`` prints the email in the API's own log, for running the API
  with nothing else started.
"""

import asyncio
import logging
import smtplib
import ssl
from dataclasses import dataclass, field
from email.message import EmailMessage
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
        # A warning, because Python shows warnings even when nobody set up logging.
        log.warning(
            "No mail server is set, so here is the email.\nTo: %s\nSubject: %s\n\n%s", to, subject, body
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
