"""Imports only go one way: domain <- persistence <- services <- api.

Java enforced this with Gradle modules. Python has no such fence, so this
test reads every import and fails if the domain reaches for a web framework
or a database, or if persistence or a service reaches up into the API.
"""

import ast
from pathlib import Path

import pytest

SRC = Path(__file__).resolve().parents[1] / "src" / "caravan"

FORBIDDEN = {
    "domain": (
        "caravan.persistence",
        "caravan.services",
        "caravan.ai",
        "caravan.api",
        "fastapi",
        "starlette",
        "pydantic",
        "pymongo",
        "bson",
    ),
    "persistence": ("caravan.services", "caravan.ai", "caravan.api", "fastapi", "starlette"),
    "services": ("caravan.ai", "caravan.api", "fastapi", "starlette"),
    # Outside assistants read through the same functions as our own helper.
    "mcp": ("caravan.api", "fastapi"),
    # The helper uses the services, with their rules. Nothing under it knows that it exists.
    "ai": ("caravan.mcp", "caravan.api", "fastapi", "starlette"),
}


def imports_of(path: Path) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module)
    return names


@pytest.mark.parametrize("layer", sorted(FORBIDDEN))
def test_imports_only_point_inwards(layer: str) -> None:
    wrong = {
        f"{path.relative_to(SRC)} imports {name}"
        for path in (SRC / layer).rglob("*.py")
        for name in imports_of(path)
        if name.startswith(FORBIDDEN[layer])
    }
    assert not wrong, sorted(wrong)
