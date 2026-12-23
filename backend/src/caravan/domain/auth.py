"""The rules of signing in with an emailed link (ADR-0022). Plain functions, no I/O.

There are no passwords. You ask for a link, it arrives by email, it signs you
in. It works once, for 15 minutes.
"""

import hashlib
import re
import secrets
from datetime import timedelta
from typing import Literal

from caravan.domain.errors import DomainError

type TripKind = Literal["solo", "group"]

LINK_LIFETIME = timedelta(minutes=15)
RESEND_WAIT = timedelta(seconds=30)
SESSION_LIFETIME = timedelta(days=30)
"""You stay signed in for this long after your last visit."""

MAX_EMAIL = 254
MAX_NAME = 80

# One @, a dot in the domain, and none of the characters that could smuggle a
# second address into an email header. The emailed link is the real check.
_EMAIL = re.compile(
    r"[^\s@<>()\[\],;:\\\"\x00-\x1f\x7f]+@[^\s@<>()\[\],;:\\\"\x00-\x1f\x7f]+\.[^\s@<>()\[\],;:\\\".\x00-\x1f\x7f]+"
)


def normalise_email(text: str) -> str:
    """``  Utkarsh@Gmail.com `` and ``utkarsh@gmail.com`` are the same person."""
    email = text.strip().lower()
    if len(email) > MAX_EMAIL or not _EMAIL.fullmatch(email):
        raise DomainError("That does not look like an email address.")
    return email


def mask_email(email: str) -> str:
    """``utkarsh@gmail.com`` becomes ``u•••@gmail.com``, for showing on screen and in logs."""
    local, _, domain = email.partition("@")
    return f"{local[:1]}•••@{domain}"


def display_name(name: str | None, email: str) -> str:
    """The name someone gave, or the part of the email before the @ when they gave none."""
    given = " ".join((name or "").split())
    return given[:MAX_NAME] or email.partition("@")[0][:MAX_NAME]


def new_secret() -> str:
    """256 random bits, safe to put in a URL or a cookie. Far too many to guess."""
    return secrets.token_urlsafe(32)


def fingerprint_of(secret: str) -> str:
    """What the database keeps instead of the secret itself.

    Someone who steals a copy of the database finds only these, and cannot
    turn one back into a working link or session. A plain SHA-256 is enough
    here, unlike for passwords, because the secret is random, not guessable.
    """
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()
