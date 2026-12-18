"""The real app against a real MongoDB, started in Docker by Testcontainers.

Set ``MONGODB_URI_FOR_TESTS`` to point at a MongoDB you already run instead.
"""

import os
from collections.abc import Iterator
from typing import Any

import pytest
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


@pytest.fixture
def client(mongodb_uri: str, db: Database[dict[str, Any]]) -> Iterator[TestClient]:
    db["expenses"].delete_many({})
    app = create_app(Settings(mongodb_uri=mongodb_uri, caravan_demo_enabled=True))
    with TestClient(app) as test_client:  # "with" runs start-up: indexes and the demo trip
        yield test_client
