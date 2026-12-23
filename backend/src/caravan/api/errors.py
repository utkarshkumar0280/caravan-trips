"""Errors as RFC 9457 "problem details" JSON, the same shape the Java API sent:

    {"type": "about:blank", "title": "Trip not found", "status": 404,
     "detail": "There is no trip with id x", "instance": "/api/trips/x"}

A bad request shape is a 400, as before. FastAPI would answer 422 by default,
but 422 here already means "the shape is fine, a trip rule is broken", and
the web app's outbox relies on that difference being stable.
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from caravan.ai.assistant import NoAnswer
from caravan.api.ask import AskedEnough
from caravan.api.origin import WrongOrigin
from caravan.domain.errors import DomainError
from caravan.services.accounts import LinkExpired, LinkNotValid, MailNotSetUp, TooManyLinks
from caravan.services.assistant_keys import TooManyKeys
from caravan.services.errors import (
    AgreementChanged,
    IdempotencyKeyReused,
    ItemChanged,
    ItemNotFound,
    JoinLinkNotValid,
    NotAllowed,
    NotSignedIn,
    TooManyScreens,
    TripIsBusy,
    TripNotFound,
)
from caravan.services.mail import MailFailed

log = logging.getLogger(__name__)

PROBLEM_JSON = "application/problem+json"


def problem(request: Request, status: int, title: str, detail: str, **extra: Any) -> JSONResponse:
    body = {"type": "about:blank", "title": title, "status": status, "detail": detail}
    body["instance"] = request.url.path
    body.update(extra)
    return JSONResponse(body, status_code=status, media_type=PROBLEM_JSON)


def _where(location: tuple[int | str, ...]) -> str:
    # ("body", "amount", "currency") -> "amount.currency"; ("header", "idempotency-key") -> "Idempotency-Key"
    if location and location[0] == "header":
        return "-".join(part.capitalize() for part in str(location[-1]).split("-"))
    return ".".join(str(part) for part in location[1:]) or str(location[0])


def install(app: FastAPI) -> None:
    @app.exception_handler(TripNotFound)
    async def trip_not_found(request: Request, e: TripNotFound) -> JSONResponse:
        return problem(request, 404, "Trip not found", str(e))

    @app.exception_handler(IdempotencyKeyReused)
    async def key_reused(request: Request, e: IdempotencyKeyReused) -> JSONResponse:
        return problem(request, 422, "Idempotency key reused", str(e))

    @app.exception_handler(NotSignedIn)
    async def not_signed_in(request: Request, e: NotSignedIn) -> JSONResponse:
        return problem(request, 401, "Not signed in", str(e))

    @app.exception_handler(NotAllowed)
    async def not_allowed(request: Request, e: NotAllowed) -> JSONResponse:
        return problem(request, 403, "You cannot do this", str(e))

    @app.exception_handler(NoAnswer)
    async def no_answer(request: Request, e: NoAnswer) -> JSONResponse:
        # Only what kind of error it was. Its text can repeat the question.
        log.warning("Nobody answered a question: %s", type(e.__cause__).__name__)
        return problem(request, 503, "Caravan is not answering", "Caravan isn't answering just now.")

    @app.exception_handler(TooManyKeys)
    async def too_many_keys(request: Request, e: TooManyKeys) -> JSONResponse:
        return problem(request, 409, "Too many keys", str(e))

    @app.exception_handler(AskedEnough)
    async def asked_enough(request: Request, e: AskedEnough) -> JSONResponse:
        return problem(request, 429, "No more questions today", str(e))

    @app.exception_handler(TooManyScreens)
    async def too_many_screens(request: Request, e: TooManyScreens) -> JSONResponse:
        return problem(request, 429, "Too many screens", str(e))

    @app.exception_handler(TripIsBusy)
    async def trip_is_busy(request: Request, e: TripIsBusy) -> JSONResponse:
        return problem(request, 409, "Try again", str(e))

    @app.exception_handler(AgreementChanged)
    async def agreement_changed(request: Request, e: AgreementChanged) -> JSONResponse:
        return problem(request, 409, "The agreement changed", str(e))

    @app.exception_handler(ItemNotFound)
    async def item_not_found(request: Request, e: ItemNotFound) -> JSONResponse:
        return problem(request, 404, "Not found", str(e))

    @app.exception_handler(ItemChanged)
    async def item_changed(request: Request, e: ItemChanged) -> JSONResponse:
        current = e.current.model_dump(by_alias=True, exclude_none=True, mode="json")
        return problem(request, 409, "Changed by someone else", str(e), current=current)

    @app.exception_handler(JoinLinkNotValid)
    async def join_link_not_valid(request: Request, e: JoinLinkNotValid) -> JSONResponse:
        return problem(request, 410, "This invite no longer works", str(e))

    @app.exception_handler(WrongOrigin)
    async def wrong_origin(request: Request, e: WrongOrigin) -> JSONResponse:
        return problem(request, 403, "Refused", str(e))

    # The web app shows two different screens for these, so each has its own title.
    @app.exception_handler(LinkExpired)
    async def link_expired(request: Request, e: LinkExpired) -> JSONResponse:
        return problem(request, 410, "This link has expired", str(e))

    @app.exception_handler(LinkNotValid)
    async def link_not_valid(request: Request, e: LinkNotValid) -> JSONResponse:
        return problem(request, 410, "This link no longer works", str(e))

    @app.exception_handler(TooManyLinks)
    async def too_many_links(request: Request, e: TooManyLinks) -> JSONResponse:
        response = problem(request, 429, "Too many links", str(e), retryAfterSeconds=e.retry_after_seconds)
        response.headers["Retry-After"] = str(e.retry_after_seconds)
        return response

    @app.exception_handler(MailNotSetUp)
    @app.exception_handler(MailFailed)
    async def no_mail(request: Request, e: Exception) -> JSONResponse:
        return problem(request, 503, "Email is not working", str(e))

    @app.exception_handler(DomainError)
    async def rule_broken(request: Request, e: DomainError) -> JSONResponse:
        return problem(request, 422, "The request breaks a trip rule", e.message)

    @app.exception_handler(RequestValidationError)
    async def bad_shape(request: Request, e: RequestValidationError) -> JSONResponse:
        errors = [{"field": _where(tuple(err["loc"])), "message": err["msg"]} for err in e.errors()]
        return problem(request, 400, "Bad Request", "Invalid request content.", errors=errors)

    @app.exception_handler(Exception)
    async def our_fault(request: Request, e: Exception) -> JSONResponse:
        # The code is all we tell. What broke is in the log, next to the same code.
        return problem(
            request,
            500,
            "Something broke",
            "Something went wrong on our side.",
            traceId=request.state.trace_id,
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, e: StarletteHTTPException) -> JSONResponse:
        titles = {404: "Not Found", 405: "Method Not Allowed"}
        return problem(request, e.status_code, titles.get(e.status_code, "Error"), str(e.detail))
