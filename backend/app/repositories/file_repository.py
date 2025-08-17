"""
Repository layer for File model.

Encapsulates all direct database access for File entities so that
higher layers (services, API routes) do not depend on ORM details.
"""

from typing import List, Optional

from sqlalchemy.orm import Session

from app.models.file import File


class FileRepository:
    """Data access methods related to File objects."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def get_by_id_and_user(self, *, file_id: int, user_id: int) -> Optional[File]:
        return (
            self._db.query(File)
            .filter(File.id == file_id, File.user_id == user_id)
            .first()
        )

    def list_for_user(self, *, user_id: int) -> List[File]:
        return (
            self._db.query(File)
            .filter(File.user_id == user_id)
            .order_by(File.created_at.desc())
            .all()
        )

    def add(self, file: File) -> File:
        self._db.add(file)
        self._db.flush()
        self._db.refresh(file)
        return file

    def delete(self, file: File) -> None:
        self._db.delete(file)
