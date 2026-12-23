"""Which model, where it runs, and how much. Changing any of it is a setting, not code."""

from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

type Provider = Literal["off", "ollama", "gemini"]

DEFAULT_SEARCH_MODEL = "embeddinggemma"

DEFAULT_MODEL: dict[str, str] = {"ollama": "qwen3:8b", "gemini": "gemini-flash-latest"}


class AiSettings(BaseSettings):
    """Read from ``AI_PROVIDER``, ``AI_MODEL`` and so on. Off until someone turns it on."""

    model_config = SettingsConfigDict(env_prefix="AI_", env_ignore_empty=True)

    provider: Provider = "off"
    model: str | None = None
    search_model: str | None = None
    """The small model that compares meanings. Only with Ollama: to search with Google, every
    comment of the trip would have to go there, and not only the few that answer the question."""
    ollama_url: str = "http://localhost:11434/v1"
    gemini_api_key: SecretStr | None = None

    questions_a_day: int = 50
    """For each person. A free key has few questions a day, and one person should not use them all."""
    longest_seconds: float = 150
    """A small laptop thinks slowly. After this we stop waiting."""

    @property
    def model_name(self) -> str:
        return self.model or DEFAULT_MODEL.get(self.provider, "")

    @property
    def leaves_this_computer(self) -> bool:
        """With Ollama every word stays where the API runs. Google's free plan may learn from what we send."""
        return self.provider == "gemini"
