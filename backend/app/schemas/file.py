from typing import Optional
from pydantic import BaseModel


class FileBase(BaseModel):
    id: int
    filename: str
    status: str
    size: Optional[int] = None

    class Config:
        from_attributes = True


class FilePresignResponse(BaseModel):
    id: int
    upload_url: str
    s3_key: str


class FileDownloadPresignResponse(BaseModel):
    download_url: str
