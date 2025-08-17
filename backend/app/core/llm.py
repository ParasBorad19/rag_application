"""
LLM client abstractions and a concrete Ollama-based implementation.

This module exposes a single concrete class, ``LLMClient``, which is used
throughout the application today. The class is implemented in a way that
respects SOLID principles and can be easily swapped out for another
provider (e.g. OpenAI, Anthropic) without touching callers.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, List

import httpx

from app.core.config import settings

MAX_EMBED_CHARS = 4000


class EmbeddingClient(Protocol):
    """Capability for producing vector embeddings from text."""

    async def embed_text(self, text: str) -> list[float]:
        ...


class ChatClient(Protocol):
    """Capability for generating chat completions from prompts."""

    async def chat(self, prompt: str) -> str:
        ...


@dataclass
class OllamaConfig:
    """Configuration required by the Ollama HTTP API client."""

    base_url: str
    embedding_model: str
    chat_model: str

    @classmethod
    def from_settings(cls):
        """Build configuration from global settings."""
        base_url = getattr(settings, "OLLAMA_BASE_URL", "http://host.docker.internal:11434")
        return cls(
            base_url=base_url.rstrip("/"),
            embedding_model=getattr(settings, "EMBEDDING_MODEL", "nomic-embed-text"),
            chat_model=getattr(settings, "CHAT_MODEL", "llama3.2"),
        )


class LLMClient(EmbeddingClient, ChatClient):
    """Ollama-backed LLM + embedding client.

    This class acts as a façade over the concrete HTTP API so that the rest
    of the codebase does not need to know transport or payload details.
    """

    def __init__(self, config: OllamaConfig | None = None) -> None:
        cfg = config or OllamaConfig.from_settings()
        self._config = cfg

    # ------------------------------------------------------------------
    # Embeddings
    # ------------------------------------------------------------------
    async def embed_text(self, text: str) -> list[float]:
        """Return an embedding vector for the given text.

        The text is truncated defensively before being sent to the model
        to avoid very large payloads.
        """
        if len(text) > MAX_EMBED_CHARS:
            text = text[:MAX_EMBED_CHARS]

        url = f"{self._config.base_url}/api/embed"
        payload = {
            "model": self._config.embedding_model,
            "input": text,
        }

        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()

        # Ollama returns {"embeddings": [[...]]}
        embeddings = data.get("embeddings") or []
        if not embeddings:
            return []
        # We always request a single embedding
        return embeddings[0]

    # ------------------------------------------------------------------
    # Chat completions
    # ------------------------------------------------------------------
    async def chat(self, prompt: str) -> str:
        """Return a single string answer for the given prompt.

        Uses the non-streaming /api/generate endpoint for simplicity.
        """
        url = f"{self._config.base_url}/api/generate"
        payload = {
            "model": self._config.chat_model,
            "prompt": prompt,
            "stream": False,
        }

        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()

        # Response shape: {"model": "...", "response": "text", ...}
        return (data.get("response") or "").strip()
