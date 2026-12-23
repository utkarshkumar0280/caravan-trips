"""The one place that knows about Ollama and Google. Everything else only knows "a model"."""

from pydantic_ai.embeddings import EmbeddingModel
from pydantic_ai.models import Model

from caravan.ai.settings import DEFAULT_SEARCH_MODEL, AiSettings


def model_for(settings: AiSettings) -> Model | None:
    """The model to ask, or ``None`` when the AI is off. A wrong setting fails when the app starts,
    not when somebody asks their first question."""
    # Imported here, because each one brings a large library that a server without AI
    # should not have to carry in its 512 MB.
    match settings.provider:
        case "off":
            return None
        case "ollama":
            from pydantic_ai.models.ollama import OllamaModel
            from pydantic_ai.providers.ollama import OllamaProvider

            return OllamaModel(settings.model_name, provider=OllamaProvider(base_url=settings.ollama_url))
        case "gemini":
            from pydantic_ai.models.google import GoogleModel
            from pydantic_ai.providers.google import GoogleProvider

            if settings.gemini_api_key is None:
                raise ValueError("AI_PROVIDER is gemini, but AI_GEMINI_API_KEY is empty")
            key = settings.gemini_api_key.get_secret_value()
            return GoogleModel(settings.model_name, provider=GoogleProvider(api_key=key))


def search_model_for(settings: AiSettings) -> EmbeddingModel | None:
    """Without one, search still finds texts by their words."""
    if settings.provider != "ollama":
        return None
    from pydantic_ai.embeddings.openai import OpenAIEmbeddingModel
    from pydantic_ai.providers.ollama import OllamaProvider

    return OpenAIEmbeddingModel(
        settings.search_model or DEFAULT_SEARCH_MODEL, provider=OllamaProvider(base_url=settings.ollama_url)
    )
