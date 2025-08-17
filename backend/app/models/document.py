from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, func
from pgvector.sqlalchemy import Vector
from app.db.base import Base


EMBEDDING_DIM = 768  # adjust to your Gemini embedding size


class DocumentChunk(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, ForeignKey("files.id"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    chunk_text = Column(String, nullable=False)
    embedding = Column(Vector(EMBEDDING_DIM))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
