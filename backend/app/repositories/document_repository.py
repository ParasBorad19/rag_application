"""
Repository layer for DocumentChunk model.
"""

from typing import List

from sqlalchemy.orm import Session

from app.models.document import DocumentChunk


class DocumentChunkRepository:
    """Data access methods related to DocumentChunk objects."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def delete_by_file_id(self, *, file_id: int) -> int:
        """Delete all chunks belonging to a file.

        Returns the number of rows deleted.
        """
        return (
            self._db.query(DocumentChunk)
            .filter(DocumentChunk.file_id == file_id)
            .delete(synchronize_session=False)
        )

    def list_for_file(self, *, file_id: int) -> List[DocumentChunk]:
        return (
            self._db.query(DocumentChunk)
            .filter(DocumentChunk.file_id == file_id)
            .order_by(DocumentChunk.id.asc())
            .all()
        )
