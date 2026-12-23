"""The saved contract is the real one (ADR-0006)."""

from caravan.api.app import create_app
from caravan.api.contract import SPEC, as_text


def test_the_saved_contract_matches_the_code() -> None:
    assert SPEC.read_text(encoding="utf-8") == as_text(create_app()), (
        "The API changed. Run: uv run python -m caravan.api.contract, then pnpm -C ../frontend generate:api"
    )


def test_it_describes_the_errors_we_really_send() -> None:
    spec = create_app().openapi()
    assert "HTTPValidationError" not in str(spec)
    for path, methods in spec["paths"].items():
        for method, operation in methods.items():
            if path.startswith("/api/"):
                assert "4XX" in operation["responses"], f"{method} {path}"
