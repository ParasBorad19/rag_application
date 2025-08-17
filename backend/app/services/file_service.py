"""
File domain service.

This module owns all business rules around files, but delegates
persistence to repositories and infrastructure details (like S3) to
separate components. API routes call into this service instead of
touching ORM models or S3 directly.
"""

from __future__ import annotations

from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.s3 import delete_s3_object
from app.models.file import File
from app.repositories import DocumentChunkRepository, FileRepository


class FileService:
    """High-level operations related to File entities."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._file_repo = FileRepository(db)
        self._chunk_repo = DocumentChunkRepository(db)

    # ------------------------------------------------------------------
    # Commands
    # ------------------------------------------------------------------
    def delete_file_for_user(self, *, user_id: int, file_id: int) -> None:
        """Delete a file and all of its related data for a user.

        Steps:
        * Ensure the file exists and belongs to the given user.
        * Delete all associated DocumentChunk rows.
        * Best-effort delete the S3 object.
        * Delete the File row.
        """
        file_obj: Optional[File] = self._file_repo.get_by_id_and_user(
            file_id=file_id,
            user_id=user_id,
        )
        if not file_obj:
            raise HTTPException(status_code=404, detail="File not found")

        # Delete associated chunks
        self._chunk_repo.delete_by_file_id(file_id=file_obj.id)

        # Best-effort delete S3 object
        if file_obj.s3_key:
            delete_s3_object(file_obj.s3_key)

        # Delete DB row
        self._file_repo.delete(file_obj)
        self._db.commit()


# ----------------------------------------------------------------------
# Backwards compatible functional façade
# ----------------------------------------------------------------------
def delete_file(db: Session, user_id: int, file_id: int) -> None:
    """Legacy wrapper kept to avoid touching all call sites at once."""
    service = FileService(db)
    service.delete_file_for_user(user_id=user_id, file_id=file_id)
