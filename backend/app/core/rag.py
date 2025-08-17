"""
Core retrieval-augmented generation (RAG) orchestration.

The functions in this module are intentionally small and focused so that
they can be reused from services or background workers while remaining
easy to unit test.
"""

from __future__ import annotations

from typing import Iterable, List, Sequence

from sqlalchemy import text as sql_text
from sqlalchemy.orm import Session

from app.core.llm import LLMClient, EmbeddingClient, ChatClient
from app.models.document import DocumentChunk

SYSTEM_PROMPT = (
    "You are an assistant that answers questions strictly based on the given context. "
    "If the answer cannot be found in the context, say you don't know."
)


async def retrieve_relevant_chunks(
    db: Session,
    user_id: int,
    question: str,
    *,
    top_k: int = 5,
    embedding_client: EmbeddingClient | None = None,
) -> List[DocumentChunk]:
    """Return the top-k most relevant chunks for a user question.

    Retrieval is done purely inside the database using pgvector's cosine
    similarity. The only responsibility of this function is:
    - obtain an embedding for the question (via the injected client),
    - run the similarity query,
    - return ORM entities.
    """
    client = embedding_client or LLMClient()
    embedding: List[float] = await client.embed_text(question)

    # convert list[float] -> string "[0.1,0.2,...]" for SQL literal
    embedding_str = "[" + ",".join(str(x) for x in embedding) + "]"

    sql = sql_text(
        """
        SELECT dc.*
        FROM documents dc
        JOIN files f ON f.id = dc.file_id
        WHERE f.user_id = :user_id
        ORDER BY dc.embedding <-> :embedding
        LIMIT :top_k
        """
    )

    rows = db.execute(
        sql,
        {"user_id": user_id, "embedding": embedding_str, "top_k": top_k},
    )

    # Map raw rows back into ORM instances attached to the session
    # (we select dc.* so SQLAlchemy can hydrate DocumentChunk objects).
    return [db.get(DocumentChunk, row.id) for row in rows]  # type: ignore[attr-defined]


async def generate_answer(
    question: str,
    chunks: Sequence[DocumentChunk],
    *,
    chat_client: ChatClient | None = None,
) -> str:
    """Generate a final answer given a question and retrieved chunks."""
    client = chat_client or LLMClient()
    context_parts: list[str] = []
    for idx, ch in enumerate(chunks, start=1):
        context_parts.append(f"[Chunk {idx}]\n{ch.chunk_text}\n")
    context = "\n".join(context_parts)

    prompt = f"""{SYSTEM_PROMPT}

Context:
{context}

Question: {question}

Answer in a clear, concise way."""
    return await client.chat(prompt)
