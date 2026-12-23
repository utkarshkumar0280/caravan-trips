"""The door for outside assistants: ``/api/mcp``. No key, no entry (ADR-0014)."""

import json
from types import SimpleNamespace

from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from starlette.datastructures import Headers
from starlette.types import Receive, Scope, Send

from caravan.services.assistant_keys import AssistantKeyService, TooManyCalls

PATH = "/api/mcp"


class AssistantDoor:
    """Checks the key, then hands the request to the MCP library with the person's name on it."""

    def __init__(self, inside: StreamableHTTPSessionManager) -> None:
        self._inside = inside

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        # FastAPI does this for its own addresses. Our log names a request by it (ADR-0015).
        scope["route"] = SimpleNamespace(path=PATH)
        headers = Headers(scope=scope)
        # Assistants are programs. A web page has no business here, and a browser always
        # says which page is asking.
        if headers.get("origin") is not None:
            return await _refuse(send, 403, "Web pages can't use this address.")
        kind, _, secret = headers.get("authorization", "").partition(" ")
        keys: AssistantKeyService = scope["app"].state.assistant_keys
        try:
            account = await keys.account_for(secret.strip()) if kind.lower() == "bearer" else None
        except TooManyCalls as e:
            return await _refuse(send, 429, str(e), {"retry-after": str(e.retry_after_seconds)})
        if account is None:
            why = "This needs a key that works. Make one in Caravan Trips, under Your trips, Assistants."
            return await _refuse(send, 401, why, {"www-authenticate": "Bearer"})
        scope.setdefault("state", {})["account"] = account
        await self._inside.handle_request(scope, receive, send)


async def _refuse(send: Send, status: int, why: str, more: dict[str, str] | None = None) -> None:
    headers = {"content-type": "application/problem+json"} | (more or {})
    body = json.dumps({"title": "No entry", "status": status, "detail": why}).encode()
    raw = [(name.encode(), value.encode()) for name, value in headers.items()]
    await send({"type": "http.response.start", "status": status, "headers": raw})
    await send({"type": "http.response.body", "body": body})
