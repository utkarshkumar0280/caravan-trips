"""How often is the right text among the best eight? With words only, and with meaning too.

    AI_PROVIDER=ollama uv run python -m evals.search

It takes seconds, and tells you whether a wrong answer is the fault of the search or of the
model that reads what the search found.
"""

import asyncio
import json
from collections.abc import Sequence
from pathlib import Path

from caravan.ai.models import search_model_for
from caravan.ai.search import BEST, Meanings, by_meaning, by_words, together
from caravan.ai.settings import AiSettings

CASES = Path(__file__).with_name("search_cases.json")


class NothingKnown:
    async def find(self, model: str, texts: Sequence[str]) -> dict[str, list[float]]:
        return {}

    async def save(self, model: str, vectors: object) -> None:
        pass


async def main() -> None:
    cases = json.loads(CASES.read_text("utf-8"))
    texts, questions = cases["written"], cases["questions"]
    model = search_model_for(AiSettings())
    assert model is not None, "Set AI_PROVIDER=ollama first"
    meanings = Meanings(model, NothingKnown())  # type: ignore[arg-type]
    found = {"words": 0, "meaning": 0, "both": 0}
    first = dict(found)
    for q in questions:
        words = by_words(q["ask"], texts)
        meaning = by_meaning(*await meanings.of(q["ask"], texts))
        places = {"words": words, "meaning": meaning, "both": together(meaning, words)}
        row = []
        for name, ranked in places.items():
            place = ranked.index(q["at"]) + 1 if q["at"] in ranked else None
            found[name] += place is not None and place <= BEST
            first[name] += place == 1
            row.append(f"{name} {place or '-':>3}")
        print("  ".join(row), " ", q["ask"])
    print({name: f"{n} of {len(questions)}, {first[name]} first" for name, n in found.items()})


if __name__ == "__main__":
    asyncio.run(main())
