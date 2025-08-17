"""
Q&A service orchestrating RAG components.
"""

from __future__ import annotations

from typing import List

from sqlalchemy.orm import Session

from app.core.rag import generate_answer, retrieve_relevant_chunks
from app.models.document import DocumentChunk


class QAService:
    """High-level façade for question answering over user documents."""

    def __init__(self, db: Session, user_id: int) -> None:
        self._db = db
        self._user_id = user_id

    async def ask(self, question: str, *, top_k: int = 5) -> tuple[str, List[DocumentChunk]]:
        chunks = await retrieve_relevant_chunks(
            self._db,
            self._user_id,
            question,
            top_k=top_k,
        )
        if not chunks:
            return (
                "I couldn't find any relevant information in your uploaded files.",
                [],
            )

        answer = await generate_answer(question, chunks)
        return answer, list(chunks)
