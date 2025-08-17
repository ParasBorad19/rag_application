from typing import List
from pydantic import BaseModel


class QARequest(BaseModel):
    question: str
    top_k: int = 5


class QASource(BaseModel):
    file_id: int
    filename: str
    snippet: str


class QAResponse(BaseModel):
    answer: str
    sources: List[QASource]
