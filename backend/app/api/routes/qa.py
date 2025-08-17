from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.schemas.qa import QARequest, QAResponse, QASource
from app.services.qa_service import QAService

router = APIRouter()


@router.post("/query", response_model=QAResponse)
async def qa_query(
    body: QARequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> QAResponse:
    service = QAService(db, current_user.id)
    answer, docs = await service.ask(body.question, top_k=body.top_k)

    if not docs:
        return QAResponse(
            answer=answer,
            sources=[],
        )

    sources = [
        QASource(file_id=d.file_id, filename=f"File {d.file_id}", snippet=d.chunk_text[:200])
        for d in docs
    ]
    return QAResponse(answer=answer, sources=sources)
