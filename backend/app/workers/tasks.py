import tempfile
from pathlib import Path

import boto3
from celery import shared_task
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.text_utils import extract_text
from app.core.chunking import chunk_text
from app.core.llm import LLMClient
from app.db.session import SessionLocal
from app.models.file import File
from app.models.document import DocumentChunk
from app.models.user import User 
from app.workers.celery_app import celery_app

s3_client = boto3.client(
    "s3",
    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
    region_name=settings.AWS_REGION,
)


@celery_app.task(name="app.workers.tasks.process_file_task")
def process_file_task(file_id: int) -> None:
    db: Session = SessionLocal()
    try:
        file_obj: File | None = db.query(File).filter(File.id == file_id).first()
        if not file_obj:
            return

        with tempfile.TemporaryDirectory() as tmpdir:
            local_path = Path(tmpdir) / Path(file_obj.s3_key).name
            s3_client.download_file(settings.AWS_S3_BUCKET, file_obj.s3_key, str(local_path))
            text = extract_text(local_path, file_obj.mime_type)
            if not text.strip():
                file_obj.status = "empty"
                db.commit()
                return

            chunks = chunk_text(text)
            if not chunks:
                file_obj.status = "empty"
                db.commit()
                return

            import asyncio
            client = LLMClient()

            async def embed_all(chunks_list: list[str]):
                embeddings = []
                for ch in chunks_list:
                    emb = await client.embed_text(ch)
                    embeddings.append(emb)
                return embeddings

            embeddings = asyncio.run(embed_all(chunks))

            for chunk_text_val, emb in zip(chunks, embeddings):
                doc = DocumentChunk(
                    file_id=file_obj.id,
                    user_id=file_obj.user_id,
                    chunk_text=chunk_text_val,
                    embedding=emb,
                )
                db.add(doc)

            file_obj.status = "ready"
            db.commit()
    except Exception as exc:  # noqa: BLE001
        file_obj = db.query(File).filter(File.id == file_id).first()
        if file_obj:
            file_obj.status = "failed"
            db.commit()
        print(f"Error processing file {file_id}: {exc}")
    finally:
        db.close()
