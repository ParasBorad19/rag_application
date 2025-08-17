from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.api.routes import auth, files, search, qa
from app.core.config import settings
from app.db.session import engine
from app.db.base import Base

# In production, use Alembic migrations instead.
Base.metadata.create_all(bind=engine)

app = FastAPI(title="RAG File Q&A App")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(files.router, prefix="/files", tags=["files"])
app.include_router(search.router, prefix="/search", tags=["search"])
app.include_router(qa.router, prefix="/qa", tags=["qa"])


@app.get("/health")
def health_check():
    return {"status": "ok"}
