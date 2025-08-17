import uuid
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session
import boto3

from app.api.deps import get_db, get_current_user
from app.core.config import settings
from app.models.file import File
from app.schemas.file import FilePresignResponse, FileDownloadPresignResponse, FileBase
from app.workers.tasks import process_file_task
from app.services.file_service import delete_file as delete_file_service

router = APIRouter()

s3_client = boto3.client(
    "s3",
    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
    region_name=settings.AWS_REGION,
)


@router.post("/presign-upload", response_model=FilePresignResponse)
def presign_upload(
    filename: str,
    mime_type: str | None = None,
    size: int | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    s3_key = f"user_{current_user.id}/{uuid.uuid4()}_{filename}"
    try:
        upload_url = s3_client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": settings.AWS_S3_BUCKET,
                "Key": s3_key,
                "ContentType": mime_type or "application/octet-stream",
            },
            ExpiresIn=3600,
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Failed to create presigned URL: {e}")

    file_db = File(
        user_id=current_user.id,
        filename=filename,
        s3_key=s3_key,
        mime_type=mime_type,
        size=size,
        status="processing",
    )
    db.add(file_db)
    db.commit()
    db.refresh(file_db)

    return FilePresignResponse(id=file_db.id, upload_url=upload_url, s3_key=s3_key)


@router.get("/list", response_model=list[FileBase])
def list_files(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    files = (
        db.query(File)
        .filter(File.user_id == current_user.id)
        .order_by(File.created_at.desc())
        .all()
    )
    return files


@router.get("/presign-download/{file_id}", response_model=FileDownloadPresignResponse)
def presign_download(file_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    file_obj = db.query(File).filter(File.id == file_id, File.user_id == current_user.id).first()
    if not file_obj:
        raise HTTPException(status_code=404, detail="File not found")

    try:
        download_url = s3_client.generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.AWS_S3_BUCKET, "Key": file_obj.s3_key},
            ExpiresIn=3600,
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Failed to create presigned URL: {e}")

    return FileDownloadPresignResponse(download_url=download_url)

@router.post("/process/{file_id}")
def trigger_process(
    file_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    file_obj = (
        db.query(File)
        .filter(File.id == file_id, File.user_id == current_user.id)
        .first()
    )
    if not file_obj:
        raise HTTPException(status_code=404, detail="File not found")

    # Enqueue Celery task now that upload is done
    process_file_task.delay(file_obj.id)
    return {"status": "queued"}

@router.delete("/{file_id}", status_code=204)
def delete_file(
    file_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> Response:
    """Delete a file, its chunks, and S3 object for the current user."""
    delete_file_service(db, current_user.id, file_id)
    return Response(status_code=204)


