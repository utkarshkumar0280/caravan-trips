"""The real app against a real MongoDB, started in Docker by Testcontainers.

Set ``MONGODB_URI_FOR_TESTS`` to point at a MongoDB you already run instead.
"""

import os
import re
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient
from pymongo.database import Database

from caravan.api.app import create_app
from caravan.api.settings import Settings


@pytest.fixture(scope="session")
def mongodb_uri() -> Iterator[str]:
    existing = os.environ.get("MONGODB_URI_FOR_TESTS")
    if existing:
        yield existing
        return
    from testcontainers.community.mongodb import MongoDbContainer

    with MongoDbContainer("mongo:8.0") as mongo:
        # The test database is ours alone; the container is thrown away afterwards.
        yield mongo.get_connection_url().rstrip("/") + "/caravan_test?authSource=admin"


@pytest.fixture(scope="session")
def db(mongodb_uri: str) -> Iterator[Database[dict[str, Any]]]:
    client: MongoClient[dict[str, Any]] = MongoClient(mongodb_uri, tz_aware=True)
    yield client.get_default_database()
    client.close()


class Inbox:
    """Stands in for the mail server and keeps every email, so a test can open the link."""

    def __init__(self) -> None:
        self.emails: list[tuple[str, str, str]] = []

    async def send(self, to: str, subject: str, body: str) -> None:
        self.emails.append((to, subject, body))

    def last_token(self) -> str:
        found = re.search(r"/auth/callback\?token=(\S+)", self.emails[-1][2])
        assert found is not None
        return found.group(1)


@pytest.fixture
def inbox() -> Inbox:
    return Inbox()


@pytest.fixture
def app(mongodb_uri: str, db: Database[dict[str, Any]], inbox: Inbox) -> FastAPI:
    for name in ("expenses", "accounts", "signInLinks", "sessions", "throttles"):
        db[name].delete_many({})
    return create_app(Settings(mongodb_uri=mongodb_uri, caravan_demo_enabled=True), mail=inbox)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as test_client:  # "with" runs start-up: indexes and the demo trip
        yield test_client
