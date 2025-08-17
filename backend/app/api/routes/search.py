from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.services.search_service import SearchService

router = APIRouter()


@router.get("/text")
def text_search(q: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Pure text search on chunk_text, aggregated per file.

    This endpoint is intentionally thin and delegates its work to the
    SearchService so that search behavior can evolve independently from
    the transport layer.
    """
    service = SearchService(db, current_user.id)
    return service.text_search(q)
