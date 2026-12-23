"""The fingerprint must not change by accident: retries of old requests depend on it."""

from caravan.services.fingerprint import canonical_json, fingerprint
from caravan.services.schemas import CreateExpenseRequest


def request(json_text: str) -> CreateExpenseRequest:
    return CreateExpenseRequest.model_validate_json(json_text)


BODY = """{"split": {"weights": {"pranay": 1, "ankit": 2}, "mode": "weighted"},
           "amount": {"currency": "THB", "amountMinor": 123450}, "paidBy": "ankit",
           "status": "paid", "date": "2026-12-26", "category": "food",
           "description": "Dinner\\u001f in Bangkok", "fxRate": "2.4512"}"""


def test_writes_one_fixed_form_whatever_order_the_client_used() -> None:
    assert canonical_json(request(BODY)) == (
        '{"description":"Dinner\\u001F in Bangkok","category":"food","date":"2026-12-26",'
        '"status":"paid","paidBy":"ankit","amount":{"amountMinor":123450,"currency":"THB"},'
        '"fxRate":"2.4512","split":{"mode":"weighted","weights":{"ankit":2,"pranay":1}}}'
    )


def test_keeps_a_missing_rate_as_null_and_leaves_unused_split_fields_out() -> None:
    text = canonical_json(
        request(
            """{"description": "Taxi", "category": "travel", "date": "2026-12-22", "status": "paid",
                "paidBy": "ankit", "amount": {"amountMinor": 90000, "currency": "INR"},
                "split": {"mode": "equal", "participants": ["pranay", "ankit"]}}"""
        )
    )
    assert '"fxRate":null' in text
    assert text.endswith('"split":{"mode":"equal","participants":["pranay","ankit"]}}')


def test_the_same_request_always_hashes_the_same() -> None:
    assert fingerprint(request(BODY)) == fingerprint(request(BODY))
    assert len(fingerprint(request(BODY))) == 64


def test_gives_the_same_hash_the_java_backend_gave() -> None:
    """Both hashes were made by the Java code's Jackson 3 setup on Dec 18 2026, so a phone
    retrying a request it first sent to the Java server is still recognised as a retry."""
    taxi = request(
        r"""{"description": "Taxi ₹ \"quoted\" \\ slash/", "category": "travel", "date": "2026-12-22",
            "status": "paid", "paidBy": "ankit", "amount": {"amountMinor": 90000, "currency": "INR"},
            "split": {"mode": "equal", "participants": ["pranay", "ankit"]}}"""
    )
    assert fingerprint(request(BODY)) == "430b0474f6e915d953cc4e1d1b7e218bafb00abe22f7c786f612eeb410275b0d"
    assert fingerprint(taxi) == "9fc31ecf154552230cab1e3560a9c59bb9ae4f639d3e50186d17abd7b83ce767"
