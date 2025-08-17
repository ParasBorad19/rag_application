"""
Search service and strategies.

The search layer is intentionally decoupled from FastAPI so that it can
be reused from other entry points (e.g. CLI, workers, tests).
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, List

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.document import DocumentChunk
from app.models.file import File


class SearchStrategy(ABC):
    """Strategy interface for file-level search."""

    def __init__(self, db: Session, user_id: int) -> None:
        self._db = db
        self._user_id = user_id

    @abstractmethod
    def search(self, query: str) -> List[Dict[str, Any]]:
        """Return a list of file-level search results."""
        raise NotImplementedError


class TextSearchStrategy(SearchStrategy):
    """Pure text search on chunk_text aggregated at file level."""

    def search(self, query: str) -> List[Dict[str, Any]]:
        q = (query or "").strip()
        if not q:
            return []

        chunk_agg = (
            self._db.query(
                DocumentChunk.file_id,
                func.count(DocumentChunk.id).label("match_count"),
            )
            .filter(
                DocumentChunk.user_id == self._user_id,
                DocumentChunk.chunk_text.ilike(f"%{q}%"),
            )
            .group_by(DocumentChunk.file_id)
            .subquery()
        )

        rows = (
            self._db.query(
                File.id.label("file_id"),
                File.filename,
                File.status,
                File.size,
                chunk_agg.c.match_count,
            )
            .join(chunk_agg, chunk_agg.c.file_id == File.id)
            .filter(File.user_id == self._user_id)
            .order_by(chunk_agg.c.match_count.desc(), File.created_at.desc())
            .all()
        )

        return [
            {
                "file_id": r.file_id,
                "filename": r.filename,
                "status": r.status,
                "size": r.size,
                "match_count": r.match_count,
            }
            for r in rows
        ]


class SearchService:
    """High-level façade for performing file search.

    Today only text search is implemented, but additional strategies
    (semantic, hybrid) can be plugged in without changing callers.
    """

    def __init__(self, db: Session, user_id: int, strategy: SearchStrategy | None = None) -> None:
        self._db = db
        self._user_id = user_id
        self._strategy = strategy or TextSearchStrategy(db, user_id)

    def text_search(self, query: str) -> List[Dict[str, Any]]:
        return self._strategy.search(query)
