"""Finding a text by its words, by its meaning, and joining the two lists."""

import asyncio
from collections.abc import Sequence

from pydantic_ai.embeddings import EmbeddingModel, EmbeddingResult, EmbeddingSettings
from pydantic_ai.embeddings.result import EmbedInputType
from pydantic_ai.exceptions import ModelHTTPError
from pydantic_ai.usage import RequestUsage

from caravan.ai.search import BEST, Meanings, by_meaning, by_words, find, together

TEXTS = [
    "The key is under the blue pot",
    "Platform 12011 is where the bus leaves",
    "Good morning everyone",
    "The bus was late, the bus was full",
]


class FakeMeanings(EmbeddingModel):
    """Knows three things: getting in, buses and the rest."""

    def __init__(self, broken: bool = False) -> None:
        super().__init__()
        self.broken = broken
        self.read: list[str] = []

    @property
    def model_name(self) -> str:
        return "fake"

    @property
    def system(self) -> str:
        return "fake"

    async def embed(
        self,
        inputs: str | Sequence[str],
        *,
        input_type: EmbedInputType,
        settings: EmbeddingSettings | None = None,
    ) -> EmbeddingResult:
        if self.broken:
            raise ModelHTTPError(404, "fake", "no such model")
        texts = [inputs] if isinstance(inputs, str) else list(inputs)
        self.read += texts
        vectors = [
            [float("key" in t or "door" in t), float("bus" in t), 0.1]  # what the text is about
            for t in texts
        ]
        return EmbeddingResult(
            embeddings=vectors,
            inputs=texts,
            input_type=input_type,
            model_name="fake",
            provider_name="fake",
            usage=RequestUsage(),
        )


class Memory:
    def __init__(self) -> None:
        self.kept: dict[str, list[float]] = {}

    async def find(self, model: str, texts: Sequence[str]) -> dict[str, list[float]]:
        return {t: self.kept[t] for t in texts if t in self.kept}

    async def save(self, model: str, vectors: dict[str, list[float]]) -> None:
        self.kept |= vectors


def meanings(model: FakeMeanings, memory: Memory | None = None) -> Meanings:
    return Meanings(model, memory or Memory())  # type: ignore[arg-type]


def test_a_rare_word_counts_for_more_than_a_common_one() -> None:
    assert by_words("bus 12011", TEXTS) == [1, 3]
    assert by_words("What is the", TEXTS) == []


def test_closest_meaning_first() -> None:
    assert by_meaning([1, 0], [[0, 1], [2, 0.1], [1, 1], [0, 0]])[:2] == [1, 2]


def test_meaning_leads_and_words_keep_two_seats() -> None:
    meaning = list(range(20))
    assert together(meaning, [19, 3, 18, 17]) == [0, 1, 2, 3, 4, 5, 19, 18]
    assert together(meaning, []) == list(range(BEST))
    assert together([1, 0], [0, 1]) == [1, 0]


def test_meaning_finds_what_words_miss() -> None:
    question = "How do we open the door?"
    assert asyncio.run(find(question, TEXTS, None)) == []
    assert asyncio.run(find(question, TEXTS, meanings(FakeMeanings())))[0] == 0


def test_each_text_is_worked_out_once() -> None:
    model, memory = FakeMeanings(), Memory()
    for _ in range(2):
        asyncio.run(find("door", [*TEXTS, TEXTS[0]], meanings(model, memory)))
    assert sorted(model.read) == sorted([*TEXTS, "door", "door"])


def test_without_the_small_model_words_still_work() -> None:
    assert asyncio.run(find("12011", TEXTS, meanings(FakeMeanings(broken=True)))) == [1]


def test_only_the_best_few_are_read() -> None:
    assert len(asyncio.run(find("bus", ["bus"] * 50, None))) == BEST
