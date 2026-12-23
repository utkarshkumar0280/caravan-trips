"""Signing in with an emailed link, staying signed in, and signing out (ADR-0022)."""

import math
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from caravan.domain.auth import (
    LINK_LIFETIME,
    RESEND_WAIT,
    SESSION_LIFETIME,
    display_name,
    fingerprint_of,
    mask_email,
    new_secret,
    normalise_email,
)
from caravan.domain.trips import TripKind
from caravan.persistence.accounts import (
    Account,
    AccountRepository,
    SessionRepository,
    SignInLink,
    SignInLinkRepository,
    ThrottleRepository,
)
from caravan.services.mail import Mail

LINKS_PER_EMAIL = 5
LINKS_PER_ADDRESS = 20
LINKS_WINDOW = timedelta(hours=1)

SUBJECT = "Your Caravan Trips sign-in link"
# The same words for everyone. No name in it: the person asking typed that
# name, so it could be used to send a stranger any message in our name.
BODY = """Hi,

Open this link to sign in to Caravan Trips:

{url}

It works once, for {minutes} minutes.

If you did not ask for it, you can ignore this email. Nobody can sign in
without the link.
"""


class TooManyLinks(Exception):
    def __init__(self, retry_after: timedelta) -> None:
        self.retry_after_seconds = max(1, math.ceil(retry_after.total_seconds()))
        super().__init__("You have asked for a few links already. Please wait a little before the next one.")


class LinkExpired(Exception):
    def __init__(self) -> None:
        super().__init__("Links work for 15 minutes. Ask for a new one and use it straight away.")


class LinkNotValid(Exception):
    def __init__(self) -> None:
        super().__init__("This link was already used, or it is not complete. Ask for a new one.")


class MailNotSetUp(Exception):
    def __init__(self) -> None:
        super().__init__("Signing in is not available here yet, because no mail server is set up.")


@dataclass(frozen=True, slots=True)
class LinkSent:
    masked_email: str


@dataclass(frozen=True, slots=True)
class SignedIn:
    account: Account
    session_secret: str
    is_new: bool
    kind: TripKind | None


def _utc_now() -> datetime:
    return datetime.now(UTC)


class AccountService:
    def __init__(
        self,
        accounts: AccountRepository,
        links: SignInLinkRepository,
        sessions: SessionRepository,
        throttles: ThrottleRepository,
        mail: Mail | None,
        web_url: str,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._accounts = accounts
        self._links = links
        self._sessions = sessions
        self._throttles = throttles
        self._mail = mail
        self._web_url = web_url.rstrip("/")
        self._clock = clock

    async def send_link(
        self, email: str, name: str | None, kind: TripKind | None, asked_from: str
    ) -> LinkSent:
        """Email a link. The answer is the same whether or not the address has an account,
        so nobody can find out who uses Caravan by typing addresses in."""
        if self._mail is None:
            raise MailNotSetUp
        email = normalise_email(email)
        await self._slow_down(email, asked_from)

        secret, now = new_secret(), self._clock()
        link = SignInLink(
            id=fingerprint_of(secret), email=email, name=name, kind=kind, expires_at=now + LINK_LIFETIME
        )
        await self._links.insert(link, now)
        url = f"{self._web_url}/auth/callback?token={secret}"
        minutes = int(LINK_LIFETIME.total_seconds() // 60)
        await self._mail.send(email, SUBJECT, BODY.format(url=url, minutes=minutes))
        return LinkSent(mask_email(email))

    async def _slow_down(self, email: str, asked_from: str) -> None:
        now = self._clock()
        hits, ends = await self._throttles.count(f"links:from:{asked_from}", now, LINKS_WINDOW)
        if hits > LINKS_PER_ADDRESS:
            raise TooManyLinks(ends - now)
        next_turn = await self._throttles.claim(f"links:wait:{email}", now, RESEND_WAIT)
        if next_turn is not None:
            raise TooManyLinks(next_turn - now)
        hits, ends = await self._throttles.count(f"links:to:{email}", now, LINKS_WINDOW)
        if hits > LINKS_PER_EMAIL:
            raise TooManyLinks(ends - now)

    async def sign_in(self, secret: str) -> SignedIn:
        now = self._clock()
        link_id = fingerprint_of(secret)
        link = await self._links.use(link_id, now)
        if link is None:
            earlier = await self._links.find(link_id)
            raise LinkExpired if earlier and earlier.used_at is None else LinkNotValid

        # From here the link is spent. If the server died on the next line the
        # person would ask for another link, which is safe; signing in twice is not.
        account, is_new = await self._accounts.find_or_create(
            link.email, display_name(link.name, link.email), now
        )
        session_secret = new_secret()
        await self._sessions.insert(fingerprint_of(session_secret), account.id, now, now + SESSION_LIFETIME)
        return SignedIn(account, session_secret, is_new, link.kind)

    async def account_for(self, session_secret: str | None) -> Account | None:
        """Who this session belongs to, or ``None`` when nobody is signed in."""
        if not session_secret:
            return None
        account_id = await self._sessions.account_id(fingerprint_of(session_secret), self._clock())
        return await self._accounts.find(account_id) if account_id else None

    async def extend(self, session_secret: str) -> None:
        """Another visit, so the 30 days start again."""
        now = self._clock()
        await self._sessions.extend(fingerprint_of(session_secret), now, now + SESSION_LIFETIME)

    async def sign_out(self, session_secret: str | None) -> None:
        """Ends the session on the server too, so a copied cookie stops working."""
        if session_secret:
            await self._sessions.delete(fingerprint_of(session_secret))
