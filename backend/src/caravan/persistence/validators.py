"""Checks that live inside the database itself (ADR-0007).

The code already checks everything before it saves. This is the second lock on the
door: if a bug, a script or a tired person at a database prompt tries to save
nonsense, MongoDB says no. PostgreSQL does this with column types.

The most important one is ``SHARES_ADD_UP``. No bug can ever save an expense where
the shares and the total disagree, not even by one paisa.

``moderate`` means old documents that already break a rule can still be read and
fixed. New ones cannot be saved.
"""

from contextlib import suppress
from typing import Any

from pymongo.errors import CollectionInvalid

from caravan.persistence.mongo import (
    BOOKINGS,
    CHECK_INS,
    CHECKLIST,
    COMMENTS,
    EXPENSES,
    PLANS,
    SETTLEMENTS,
    TRIPS,
    Database,
)

type Schema = dict[str, Any]

TEXT: Schema = {"bsonType": "string", "minLength": 1}
WHOLE: Schema = {"bsonType": ["int", "long"], "minimum": 1}
WHEN: Schema = {"bsonType": "date"}
FLAG: Schema = {"bsonType": "bool"}
SHARES: Schema = {"bsonType": "object", "minProperties": 1, "additionalProperties": {"bsonType": "long"}}
MONEY: Schema = {
    "bsonType": "object",
    "required": ["amountMinor", "currency"],
    "additionalProperties": False,
    "properties": {
        # "long" and never "double": money must not lose a paisa to rounding (ADR-0001).
        "amountMinor": {"bsonType": "long", "minimum": 1},
        "currency": {"bsonType": "string", "pattern": "^[A-Z]{3}$"},
    },
}

LABEL: Schema = {
    "_id": TEXT,
    "tripId": TEXT,
    "idempotencyKey": TEXT,
    "requestHash": TEXT,
    "createdAt": WHEN,
    "version": WHOLE,
    "deleted": FLAG,
}

SHARES_ADD_UP: Schema = {
    "$expr": {
        "$eq": [
            {"$sum": {"$map": {"input": {"$objectToArray": "$shares"}, "in": "$$this.v"}}},
            "$amount.amountMinor",
        ]
    }
}


def _needs(properties: Schema) -> Schema:
    return {"$jsonSchema": {"bsonType": "object", "required": sorted(properties), "properties": properties}}


VALIDATORS: dict[str, Schema] = {
    TRIPS: _needs(
        {
            "_id": TEXT,
            "name": TEXT,
            "kind": {"enum": ["solo", "group"]},
            "homeCurrency": MONEY["properties"]["currency"],
            "startDate": WHEN,
            "endDate": WHEN,
            "version": WHOLE,
            "members": {
                "bsonType": "array",
                "minItems": 1,
                "items": {
                    "bsonType": "object",
                    "required": ["id", "name", "role", "removed"],
                    "properties": {
                        "id": TEXT,
                        "name": TEXT,
                        "role": {"enum": ["admin", "crew"]},
                        "removed": FLAG,
                    },
                },
            },
        }
    ),
    EXPENSES: {
        **_needs(
            {
                **LABEL,
                "description": TEXT,
                "category": TEXT,
                "date": WHEN,
                "status": {"enum": ["paid", "planned"]},
                "paidBy": TEXT,
                "original": MONEY,
                "amount": MONEY,
                "split": {
                    "bsonType": "object",
                    "required": ["mode"],
                    "properties": {"mode": {"enum": ["equal", "weighted", "exact"]}},
                },
                "shares": SHARES,
                "private": FLAG,
            }
        ),
        **SHARES_ADD_UP,
    },
    SETTLEMENTS: _needs({**LABEL, "date": WHEN, "from": TEXT, "to": TEXT, "amount": MONEY}),
    PLANS: _needs({**LABEL, "date": WHEN, "kind": TEXT, "title": TEXT}),
    BOOKINGS: _needs(
        {
            **LABEL,
            "type": TEXT,
            "title": TEXT,
            "booked": FLAG,
            "date": WHEN,
            "who": {"bsonType": "array", "minItems": 1, "items": TEXT},
        }
    ),
    CHECKLIST: _needs(
        {
            **LABEL,
            "group": TEXT,
            "text": TEXT,
            "perPerson": FLAG,
            "ticks": {"bsonType": "object", "additionalProperties": WHEN},
        }
    ),
    CHECK_INS: _needs({**LABEL, "addedBy": TEXT, "date": WHEN, "due": WHEN, "zone": TEXT, "label": TEXT}),
    COMMENTS: _needs(
        {
            **LABEL,
            "about": {"enum": ["trip", "day", "booking", "expense"]},
            "text": TEXT,
            "reactions": {"bsonType": "object", "additionalProperties": {"bsonType": "array"}},
        }
    ),
}


async def ensure_validators(db: Database) -> None:
    """Put today's rules in the database. Safe to run on every start."""
    for name, rule in VALIDATORS.items():
        with suppress(CollectionInvalid):  # it is there already
            await db.create_collection(name)
        await db.command(
            "collMod", name, validator=rule, validationLevel="moderate", validationAction="error"
        )
