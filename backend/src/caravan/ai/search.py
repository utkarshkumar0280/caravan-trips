"""Finding the right words among many: comments, and the notes on everything else.

Two ways of looking, because each misses what the other finds. **By words** finds "12011"
and "Sissu". **By meaning** finds "the key is under the blue pot" when you ask how to get in.
Meaning is right far more often (``evals/search.py``), so it leads, and words keep two seats.

Both run right here, in plain Python. One trip has a few hundred short texts, and comparing
them all takes a few milliseconds. A search index in the database pays off at a hundred
times that (ADR-0019).
"""

import logging
import math
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass

from pydantic_ai.embeddings import EmbeddingModel
from pydantic_ai.exceptions import ModelAPIError

from caravan.persistence.meanings import MeaningRepository
from caravan.telemetry import step

log = logging.getLogger(__name__)

BEST = 8
"""How many texts the model gets to read."""

SEATS_FOR_WORDS = 2
"""The usual way to join two lists, by place (reciprocal rank fusion), put the right text first
6 times out of 18. Meaning alone did it 11 times. A model reads the first one most carefully."""

AT_ONCE = 64
"""A laptop reads this many texts in a few seconds."""

_WORD = re.compile(r"\w+")
_SMALL_WORDS = {
    *("a", "an", "and", "are", "at", "be", "did", "do", "does", "for", "from", "has", "have", "how", "i"),
    *("in", "is", "it", "me", "my", "of", "on", "or", "our", "that", "the", "there", "this", "to", "was"),
    *("we", "were", "what", "when", "where", "which", "who", "why", "will", "with", "you", "your"),
    *("aur", "hai", "hain", "ka", "kab", "kahan", "kaun", "ke", "ki", "ko", "kya", "mein", "ne", "par", "se"),
}


@dataclass(frozen=True, slots=True)
class Meanings:
    """The small model that turns a text into numbers. Texts that mean the same get numbers close together."""

    model: EmbeddingModel
    known: MeaningRepository

    async def of(self, question: str, texts: Sequence[str]) -> tuple[list[float], list[list[float]]]:
        name = self.model.model_name
        known = await self.known.find(name, texts)
        new = [text for text in dict.fromkeys(texts) if text not in known]
        fresh: dict[str, list[float]] = {}
        for start in range(0, len(new), AT_ONCE):
            some = new[start : start + AT_ONCE]
            result = await self.model.embed([_as_text(name, text) for text in some], input_type="document")
            fresh |= {text: list(v) for text, v in zip(some, result.embeddings, strict=True)}
        await self.known.save(name, fresh)
        asked = await self.model.embed(_as_question(name, question), input_type="query")
        return list(asked.embeddings[0]), [known.get(text) or fresh[text] for text in texts]


async def find(question: str, texts: Sequence[str], meanings: Meanings | None) -> list[int]:
    """The places of the best texts in the list, best first."""
    words = by_words(question, texts)
    if meanings is None:
        return words[:BEST]
    with step("search by meaning", texts=len(texts)):
        try:
            return together(by_meaning(*await meanings.of(question, texts)), words)
        except ModelAPIError as e:
            # The small model is missing or busy. Words alone still find a little.
            log.warning("Searching by words only: %s", type(e).__name__)
            return words[:BEST]


def by_words(question: str, texts: Sequence[str]) -> list[int]:
    """Texts that share words with the question. A rare word counts for more than a common one."""
    wanted = _words(question)
    held = [_words(text) for text in texts]
    seen_in = Counter(word for words in held for word in words)
    score = {
        i: sum(math.log(1 + len(texts) / seen_in[word]) for word in wanted & words)
        for i, words in enumerate(held)
    }
    return sorted((i for i, s in score.items() if s > 0), key=lambda i: -score[i])


def by_meaning(asked: Sequence[float], vectors: Sequence[Sequence[float]]) -> list[int]:
    """All of them, the closest meaning first."""
    close = [_closeness(asked, vector) for vector in vectors]
    return sorted(range(len(vectors)), key=lambda i: -close[i])


def together(meaning: Sequence[int], words: Sequence[int]) -> list[int]:
    """The closest meanings, then the best matching words that are not there yet."""
    lead = list(meaning[: BEST - SEATS_FOR_WORDS])
    lead += [i for i in words if i not in lead][:SEATS_FOR_WORDS]
    return lead + [i for i in meaning if i not in lead][: BEST - len(lead)]


def _words(text: str) -> set[str]:
    return set(_WORD.findall(text.lower())) - _SMALL_WORDS


def _closeness(a: Sequence[float], b: Sequence[float]) -> float:
    """1 when both point the same way, 0 when they have nothing to do with each other."""
    size = math.hypot(*a) * math.hypot(*b)
    return math.sumprod(a, b) / size if size else 0.0


# EmbeddingGemma was trained with these words in front, and finds less without them.
def _as_question(model: str, text: str) -> str:
    return f"task: search result | query: {text}" if "embeddinggemma" in model else text


def _as_text(model: str, text: str) -> str:
    return f"title: none | text: {text}" if "embeddinggemma" in model else text
