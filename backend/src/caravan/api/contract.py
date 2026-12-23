"""The API contract: every address, what it takes and what it answers (ADR-0006).

FastAPI writes it from the Python types. We save it in ``api-spec/openapi.json``,
and the web app's TypeScript types are made from that file. So if someone
renames a field here and forgets the web app, a build goes red, not a user's
screen.

After changing a request or a response:

    uv run python -m caravan.api.contract
    pnpm -C ../frontend generate:api
"""

import json
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

SPEC = Path(__file__).resolve().parents[4] / "api-spec" / "openapi.json"

PROBLEM = {
    "type": "object",
    "title": "Problem",
    "description": "Every error looks like this (RFC 9457). ``title`` is stable; ``detail`` is for people.",
    "required": ["type", "title", "status", "detail", "instance"],
    "properties": {
        "type": {"type": "string"},
        "title": {"type": "string"},
        "status": {"type": "integer"},
        "detail": {"type": "string"},
        "instance": {"type": "string"},
        "traceId": {"type": "string", "description": "Only on 500: the code to look for in our log"},
        "retryAfterSeconds": {"type": "integer", "description": "Only on 429"},
        "current": {
            "type": "object",
            "description": "Only on 409 for an expense or a payment: how it looks now, "
            "in the shape a GET would give",
            "additionalProperties": True,
        },
        "errors": {
            "type": "array",
            "description": "Only on 400: which fields were wrong",
            "items": {
                "type": "object",
                "required": ["field", "message"],
                "properties": {"field": {"type": "string"}, "message": {"type": "string"}},
            },
        },
    },
}


def install(app: FastAPI) -> None:
    """FastAPI describes its own error shape, which we never send. Describe ours instead."""

    def openapi() -> dict[str, Any]:
        if app.openapi_schema:
            return app.openapi_schema
        spec = get_openapi(title=app.title, version=app.version, routes=app.routes)
        schemas = spec["components"]["schemas"]
        schemas.pop("HTTPValidationError", None)
        schemas.pop("ValidationError", None)
        schemas["Problem"] = PROBLEM
        answer = {"application/problem+json": {"schema": {"$ref": "#/components/schemas/Problem"}}}
        for path, methods in spec["paths"].items():
            for operation in methods.values():
                responses = operation["responses"]
                if "HTTPValidationError" in json.dumps(responses.get("422", {})):
                    del responses["422"]
                for status, response in responses.items():
                    if status.startswith("4"):
                        response["content"] = answer
                if path.startswith("/api/"):
                    responses["4XX"] = {
                        "description": "Something is wrong with the request",
                        "content": answer,
                    }
        app.openapi_schema = spec
        return spec

    app.openapi = openapi  # type: ignore[method-assign]


def as_text(app: FastAPI) -> str:
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False, sort_keys=True) + "\n"


if __name__ == "__main__":
    from caravan.api.app import create_app

    SPEC.parent.mkdir(exist_ok=True)
    SPEC.write_text(as_text(create_app()), encoding="utf-8")
    print(f"Wrote {SPEC}")
