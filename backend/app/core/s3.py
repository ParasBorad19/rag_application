import boto3
from botocore.exceptions import ClientError

from app.core.config import settings

def get_s3_client() -> boto3.client:
    """Return a configured S3 client.

    Kept simple for now; could be extended with caching, retries, etc.
    """
    return boto3.client(
        "s3",
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_REGION,
    )

def delete_s3_object(key: str) -> None:
    """Delete an object from S3 in a best-effort manner.

    Any failure is logged to stdout but not raised to the caller.
    """
    if not key:
        return
    client = get_s3_client()
    try:
        client.delete_object(Bucket=settings.AWS_S3_BUCKET, Key=key)
    except ClientError as exc:
        # In production you would use proper logging
        print(f"[WARNING] Failed to delete S3 object {key}: {exc}")
