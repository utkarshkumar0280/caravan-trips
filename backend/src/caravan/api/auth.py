"""Sign-in over HTTP (ADR-0022): ask for a link, use it, who am I, sign out.

The session travels in a cookie that the page's own scripts cannot read, so
a bad script on the page cannot steal it. It is never in the JSON.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import Field, StringConstraints

from caravan.api.origin import client_address
from caravan.api.settings import Settings
from caravan.domain.auth import LINK_LIFETIME, MAX_EMAIL, MAX_NAME, RESEND_WAIT, SESSION_LIFETIME
from caravan.domain.trips import TripKind
from caravan.persistence.accounts import Account
from caravan.services.accounts import AccountService
from caravan.services.errors import NotSignedIn
from caravan.services.schemas import Wire


class SendLinkRequest(Wire):
    email: Annotated[str, StringConstraints(min_length=1, max_length=MAX_EMAIL + 20)]
    name: Annotated[str, StringConstraints(max_length=MAX_NAME)] | None = None
    kind: TripKind | None = Field(default=None, description="The trip they said they want to start")


class LinkSentResponse(Wire):
    masked_email: str
    works_for_minutes: int = int(LINK_LIFETIME.total_seconds() // 60)
    resend_after_seconds: int = int(RESEND_WAIT.total_seconds())
    test_inbox: str | None = Field(
        default=None,
        description="Only on a laptop with no real mail: the test inbox's address, or ``log``",
    )


class UseLinkRequest(Wire):
    token: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class AccountResponse(Wire):
    id: str
    name: str
    email: str

    @staticmethod
    def of(account: Account) -> "AccountResponse":
        return AccountResponse(id=account.id, name=account.name, email=account.email)


class SignedInResponse(Wire):
    account: AccountResponse
    is_new: bool
    kind: TripKind | None


def _service(request: Request) -> AccountService:
    service: AccountService = request.app.state.account_service
    return service


def cookie_name(secure: bool) -> str:
    # Browsers only accept a "__Host-" cookie over https, from this exact
    # host, so no sibling website can plant its own session on us.
    return "__Host-caravan_session" if secure else "caravan_session"


def _session_secret(request: Request) -> str | None:
    return request.cookies.get(cookie_name(request.app.state.settings.is_https))


def _set_cookie(request: Request, response: Response, value: str, max_age: int) -> None:
    secure: bool = request.app.state.settings.is_https
    response.set_cookie(
        cookie_name(secure), value, max_age=max_age, path="/", httponly=True, secure=secure, samesite="lax"
    )


async def current_account(request: Request) -> Account | None:
    """Who is asking, or ``None`` for a visitor. Used by every page that allows both."""
    return await _service(request).account_for(_session_secret(request))


async def signed_in(account: Annotated[Account | None, Depends(current_account)]) -> Account:
    """Who is asking. Answers 401 when nobody is signed in."""
    if account is None:
        raise NotSignedIn
    return account


SignedInAccount = Annotated[Account, Depends(signed_in)]

router = APIRouter(prefix="/api/auth", tags=["sign-in"])


@router.post("/links", status_code=202, responses={429: {"description": "Asked too often"}})
async def send_link(body: SendLinkRequest, request: Request) -> LinkSentResponse:
    """Email a sign-in link. The answer never says whether the address has an account."""
    sent = await _service(request).send_link(body.email, body.name, body.kind, client_address(request))
    settings: Settings = request.app.state.settings
    return LinkSentResponse(masked_email=sent.masked_email, test_inbox=settings.where_test_emails_go)


@router.post("/session", responses={410: {"description": "The link is used, too old or unknown"}})
async def use_link(body: UseLinkRequest, request: Request, response: Response) -> SignedInResponse:
    """Swap a link's token for a session cookie. Works once."""
    result = await _service(request).sign_in(body.token)
    _set_cookie(request, response, result.session_secret, int(SESSION_LIFETIME.total_seconds()))
    return SignedInResponse(
        account=AccountResponse.of(result.account), is_new=result.is_new, kind=result.kind
    )


@router.get("/me", responses={401: {"description": "Nobody is signed in"}})
async def me(account: SignedInAccount, request: Request, response: Response) -> AccountResponse:
    """Who am I? The web app asks this when it opens, which also restarts the 30 days."""
    secret = _session_secret(request)
    if secret:
        await _service(request).extend(secret)
        _set_cookie(request, response, secret, int(SESSION_LIFETIME.total_seconds()))
    return AccountResponse.of(account)


@router.delete("/session", status_code=204)
async def sign_out(request: Request, response: Response) -> None:
    await _service(request).sign_out(_session_secret(request))
    _set_cookie(request, response, "", 0)
