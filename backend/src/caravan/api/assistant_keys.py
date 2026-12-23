"""Your keys for outside assistants, over HTTP (ADR-0014)."""

import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Request
from pydantic import Field, StringConstraints

from caravan.api.auth import SignedInAccount
from caravan.persistence.keys import AssistantKey
from caravan.services.assistant_keys import AssistantKeyService
from caravan.services.schemas import Wire

router = APIRouter(prefix="/api/assistant-keys", tags=["assistants"])


class MakeKeyRequest(Wire):
    name: Annotated[str, StringConstraints(min_length=1, max_length=60, pattern=r"\S")] = Field(
        description="Where the key will live: Claude on my laptop"
    )


class KeyResponse(Wire):
    id: str
    name: str
    created_at: dt.datetime
    expires_at: dt.datetime
    last_used_at: dt.datetime | None = None

    @staticmethod
    def of(key: AssistantKey) -> "KeyResponse":
        return KeyResponse(
            id=key.id,
            name=key.name,
            created_at=key.created_at,
            expires_at=key.expires_at,
            last_used_at=key.last_used_at,
        )


class NewKeyResponse(Wire):
    key: KeyResponse
    secret: str = Field(description="Shown this once. We keep only a fingerprint of it")


def _service(request: Request) -> AssistantKeyService:
    service: AssistantKeyService = request.app.state.assistant_keys
    return service


@router.get("", response_model_exclude_none=True)
async def my_keys(account: SignedInAccount, request: Request) -> list[KeyResponse]:
    return [KeyResponse.of(key) for key in await _service(request).mine(account)]


@router.post(
    "", status_code=201, response_model_exclude_none=True, responses={409: {"description": "Too many keys"}}
)
async def make_key(body: MakeKeyRequest, account: SignedInAccount, request: Request) -> NewKeyResponse:
    key, secret = await _service(request).make(account, body.name)
    return NewKeyResponse(key=KeyResponse.of(key), secret=secret)


@router.delete("/{key_id}", status_code=204)
async def switch_off_key(key_id: str, account: SignedInAccount, request: Request) -> None:
    """From this moment the assistant gets nothing. Switching it off twice is fine."""
    await _service(request).switch_off(account, key_id)
