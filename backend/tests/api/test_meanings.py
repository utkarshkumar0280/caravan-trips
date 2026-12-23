"""The store of meanings, in a real MongoDB."""

from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo.database import Database

from caravan.persistence.meanings import MEANINGS, MeaningRepository


def test_it_finds_only_by_the_text_itself(
    app: FastAPI, client: TestClient, db: Database[dict[str, Any]]
) -> None:
    db[MEANINGS].delete_many({})
    assert client.portal is not None
    store = MeaningRepository(app.state.db)

    client.portal.call(store.save, "small", {"The key is under the pot": [0.5, -0.25]})

    found = client.portal.call(store.find, "small", ["The key is under the pot", "Something else"])
    assert found == {"The key is under the pot": pytest.approx([0.5, -0.25])}
    assert client.portal.call(store.find, "other model", ["The key is under the pot"]) == {}
    assert "pot" not in str(list(db[MEANINGS].find()))
    assert "unused_ttl" in db[MEANINGS].index_information()
