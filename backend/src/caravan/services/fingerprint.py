"""A SHA-256 fingerprint of a request body (ADR-0003).

It is stored with the expense so that a retry with the same Idempotency-Key
can be told apart from a mistake that reuses the key for a different expense.

The same request must always give the same fingerprint, so the JSON is
written in one fixed, "canonical" form: fields in the order the request model
declares them, map keys sorted, no spaces, missing optional fields written as
``null``. This is byte for byte the form the Java version hashed, so expenses
saved by the old backend can still be safely retried.
"""

import hashlib
import json
import re
from typing import Any

from pydantic import BaseModel

from caravan.domain.ordering import sorted_by_id
from caravan.services.schemas import CreateExpenseRequest

# JSON escapes control characters as \u001f. Java's Jackson writes the hex in
# capitals (\u001F); match it so both sides hash the same bytes.
_UNICODE_ESCAPE = re.compile(r"\\(\\|u[0-9a-f]{4})")


NEWER_FIELDS = {"note": None, "soloExtraMinor": None, "private": False}


def _canonical(value: Any) -> Any:
    if isinstance(value, dict):
        return sorted_by_id({key: _canonical(item) for key, item in value.items()})
    if isinstance(value, list):
        return [_canonical(item) for item in value]
    return value


def canonical_json(request: CreateExpenseRequest) -> str:
    body = request.model_dump(by_alias=True, mode="json")
    # SplitDto leaves out the fields its mode does not use; every other null stays.
    body["split"] = {key: item for key, item in body["split"].items() if item is not None}
    # Fields added since then are left out when unused, so an old request still
    # hashes the same after the server is updated under a waiting phone.
    for key, unused in NEWER_FIELDS.items():
        if body.get(key) == unused:
            del body[key]
    # Only maps are sorted; the field order of each object stays as declared.
    split = body["split"]
    for key in ("weights", "amountsMinor"):
        if key in split:
            split[key] = _canonical(split[key])
    text = json.dumps(body, ensure_ascii=False, separators=(",", ":"))
    return _UNICODE_ESCAPE.sub(_capital_hex, text)


def _capital_hex(match: re.Match[str]) -> str:
    escape = match.group(1)
    # An escaped backslash ("\\") is left alone; "\u001f" becomes "\u001F".
    return match.group(0) if escape == "\\" else "\\u" + escape[1:].upper()


def simple_fingerprint(request: BaseModel) -> str:
    """For everything newer than expenses, which never had to match the old Java server."""
    return hashlib.sha256(request.model_dump_json(by_alias=True).encode("utf-8")).hexdigest()


def fingerprint(request: CreateExpenseRequest) -> str:
    return hashlib.sha256(canonical_json(request).encode("utf-8")).hexdigest()
