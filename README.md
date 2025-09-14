
# RAG File Q&A Platform — Detailed Developer README

> Comprehensive setup, configuration, architecture notes, troubleshooting, and usage for the refactored RAG File Q&A repository.
> Use this README as a single source of truth to get the project running locally, develop features, and debug common issues.

---
## Table of Contents

1. [Project Overview](#project-overview)
2. [Architecture Summary](#architecture-summary)
3. [Repository Layout](#repository-layout)
4. [Prerequisites](#prerequisites)
5. [Environment Configuration](#environment-configuration)
6. [Database: setup & migrations](#database-setup--migrations)
7. [Object Storage (S3) Setup](#object-storage-s3-setup)
8. [LLM (Ollama) Setup](#llm-ollama-setup)
9. [Run with Docker Compose (recommended)](#run-with-docker-compose-recommended)
10. [Run locally without Docker](#run-locally-without-docker)
11. [Starting Celery Worker](#starting-celery-worker)
12. [API: Endpoints & Examples](#api-endpoints--examples)
13. [Frontend: setup & run (Vite + React + TypeScript)](#frontend-setup--run-vite--react--typescript)
14. [Extensibility & maintenance tasks](#extensibility--maintenance-tasks)
15. [Common issues & troubleshooting](#common-issues--troubleshooting)

---

## Project Overview

This repository contains a **Retrieval-Augmented Generation (RAG)** application:
- Backend: FastAPI (Python) — handles auth, file presigns, file metadata, retrieval, and orchestration.
- Worker: Celery + Redis — background processing of uploaded files (text extraction, chunking, embeddings).
- Storage: PostgreSQL + `pgvector` for vector storage and similarity queries; object storage via S3-compatible bucket (file bodies live in S3).
- LLM/Embeddings: Ollama HTTP API (or substitute other providers by implementing small adapters).
- Frontend: React + TypeScript (Vite) — dashboard UI for upload, search, and Q&A.

This README documents everything you need to get the project running for development and basic production use.

---

## Architecture Summary

- **Routes** (FastAPI controllers): API layer; receive HTTP request, validate input, call services, return responses.
- **Services**: implement business logic / application use-cases (AuthService, FileService, QAService, SearchService).
- **Repositories**: encapsulate direct DB access (UserRepository, FileRepository, DocumentChunkRepository).
- **Core**: domain-level utilities (RAG orchestration, LLM clients, chunking, text extraction).
- **Workers**: background Celery tasks for heavy, long-running processing.
- **Frontend**: Centralized API client and Auth context; pages for Login, Signup, Dashboard (upload/search/QA).

This separation improves testability, maintainability, and extensibility (SOLID principles).

---

## Repository Layout (high level)

```
/backend
  /app
    /api
      /routes         # FastAPI routes (controllers)
      deps.py         # shared dependencies like get_db, get_current_user
    /core             # llm, rag, chunking, s3 helpers, security, text utils
    /db               # session, base, init SQL
    /models           # SQLAlchemy models (User, File, DocumentChunk)
    /repositories     # repository classes for DB access
    /schemas          # Pydantic schemas (request/response models)
    /services         # business logic
    /workers          # celery app & tasks
    main.py           # FastAPI app entrypoint
  Dockerfile
  requirements.txt

/frontend
  /src
    /api              # api client wrapper (apiFetch)
    /context          # AuthContext/provider & hooks
    /pages            # LoginPage, SignupPage, DashboardPage
    App.tsx
  Dockerfile
  package.json

docker-compose.yml
README.md
```

---

## Prerequisites

- Docker & Docker Compose v2+ (recommended for dev)
- Node 18+ (for frontend dev) if running frontend outside Docker
- Python 3.11 (for local backend runs)
- PostgreSQL with `pgvector` extension available (Docker compose includes an image with pgvector)
- Redis (for Celery)
- Ollama (if you plan to use the default LLM/embeddings local server), or alternative LLM endpoint credentials
- AWS S3 bucket or an S3-compatible storage (minio for local dev is an option)

---

## Environment Configuration

There are two places environment variables are used:
- Backend (`backend/.env`) — DB credentials, S3 credentials, JWT secret, Ollama base URL, models
- Frontend (`frontend/.env`) — `VITE_API_BASE_URL`

Sample backend `.env` (place in `/backend/.env` or set via docker-compose env file):

```env
# Database
POSTGRES_SERVER=db
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=rag_app
# OR specify DATABASE_URL directly:
DATABASE_URL=postgresql+psycopg2://postgres:postgres@db:5432/rag_app

# Redis for Celery
REDIS_URL=redis://redis:6379/0

# JWT / Security
SECRET_KEY=change_this_to_a_strong_random_value
ACCESS_TOKEN_EXPIRE_MINUTES=60
ALGORITHM=HS256

# AWS S3 / compatible storage
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_S3_BUCKET=your_bucket_name
AWS_REGION=ap-south-1

# Ollama / LLM configuration
OLLAMA_BASE_URL=http://host.docker.internal:11434
EMBEDDING_MODEL=nomic-embed-text
CHAT_MODEL=llama3.2

# CORS origins (frontend dev)
CORS_ORIGINS=["http://localhost:5173"]
```

Frontend `.env` (at `/frontend/.env`):

```env
VITE_API_BASE_URL=http://localhost:8000
```

> Note: `host.docker.internal` is used for Docker containers to reach services running on the host. On Linux Docker, you may need to configure this mapping or use the internal network hostname for the Ollama container if running inside Docker too.

---

## Database: setup & migrations

This repo currently initializes tables from SQLAlchemy models on startup. For production it is strongly recommended to add Alembic migrations; below are the steps for both approaches.

### Option A — Quick start: auto-create tables (development)
The backend `main.py` calls `Base.metadata.create_all(bind=engine)` to create tables when the app starts. Ensure your DB is reachable and run the backend. This is fine for rapid local development; do **not** rely on it for production.

### Option B — Proper migrations with Alembic (recommended)
1. Install alembic: `pip install alembic`
2. Initialize in `/backend`:
   ```bash
   cd backend
   alembic init alembic
   ```
3. Configure `alembic.ini` and `alembic/env.py` to use your project's `SQLALCHEMY_DATABASE_URL` and target metadata (import `app.db.base.Base.metadata`).
4. Generate a revision:
   ```bash
   alembic revision --autogenerate -m "Create initial tables"
   alembic upgrade head
   ```

### pgvector extension (required for vector column)
If your Postgres instance does not already have `pgvector`, create the extension in your DB once:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Example minimal SQL to create the expected tables (if you need to bootstrap manually):

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  hashed_password VARCHAR NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE files (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  filename TEXT NOT NULL,
  s3_key TEXT NOT NULL,
  mime_type TEXT,
  size BIGINT,
  status TEXT DEFAULT 'uploaded',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Uses pgvector vector type; adjust dimension (EMBEDDING_DIM) to your embedding size
CREATE TABLE documents (
  id SERIAL PRIMARY KEY,
  file_id INTEGER REFERENCES files(id),
  user_id INTEGER REFERENCES users(id),
  chunk_text TEXT NOT NULL,
  embedding VECTOR(768),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);
```

> Note: in the refactored repository the `DocumentChunk` model maps to the `documents` table by default; ensure table names match the models.

---

## Object Storage (S3) Setup

- Create or use an existing S3 bucket.
- Supply `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_S3_BUCKET` via environment variables.
- For local development, you may use MinIO. When using MinIO, set `AWS_ENDPOINT_URL` (or adapt S3 client creation) to point to your MinIO server, and ensure the bucket exists.

Presigned upload flow used by the app:
1. Client requests a presigned upload URL from backend (`POST /files/presign-upload` with filename/mime_type/size as query params).
2. Backend generates presigned PUT URL for S3 and returns `{ id, upload_url, s3_key }`.
3. Frontend PUTs the file bytes directly to the returned `upload_url`.
4. Frontend notifies backend to mark the file as uploaded / trigger processing (`POST /files/process/{file_id}`), which enqueues a Celery task to process the file.

---

## LLM (Ollama) Setup

The app uses an HTTP Ollama server by default for embeddings & chat. You can run Ollama locally and pull models. Example:

```bash
# start ollama server on host
ollama serve

# pull models used by default in config
ollama pull llama3.2
ollama pull nomic-embed-text
```

`OLLAMA_BASE_URL` should be set to the address reachable by backend (for Docker, `http://host.docker.internal:11434` is commonly used; if Ollama runs inside docker compose, expose appropriate service name/port).

If you use a different provider (OpenAI, etc.), implement the `EmbeddingClient` and `ChatClient` protocols in `app/core/llm.py` or adapt the service to use a new client adapter.

---

## Run with Docker Compose (recommended)

A provided `docker-compose.yml` spins up the following services:
- `db` (Postgres + pgvector)
- `redis`
- `backend` (FastAPI)
- `worker` (Celery worker)
- `frontend` (Vite dev server) — optional depending on compose configuration

Start everything:

```bash
docker compose up --build
```

By default you should get:
- Backend: `http://localhost:8000` (FastAPI docs: http://localhost:8000/docs)
- Frontend: `http://localhost:5173`

If you need to run only backend & worker:

```bash
docker compose up --build backend worker
```

To run detached:

```bash
docker compose up -d --build
```

Stop & remove containers:

```bash
docker compose down
```

> If you edit backend code and use Dockerfile that does not mount volumes, rebuild the image; otherwise use volume mounts to enable live reload with `uvicorn --reload`.

---

## Run locally without Docker (developer setup)

### Backend
1. Create a Python virtualenv:
   ```bash
   python -m venv .venv
   source .venv/bin/activate
   pip install -r backend/requirements.txt
   ```
2. Configure environment variables (see section above).
3. Ensure PostgreSQL and Redis are running and reachable.
4. Start backend:
   ```bash
   cd backend
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## Starting Celery Worker

Celery worker processes file processing tasks (extraction, chunking, embedding). Ensure Redis is running and `REDIS_URL` is configured.

Start worker from backend directory:

```bash
# example
celery -A app.workers.celery_app.celery_app worker --loglevel=info --concurrency=1
```

(If the project ships a convenience `scripts/start_celery.sh`, prefer using that script if it exists.)

---

## API: Endpoints & Examples

All requests that require authentication expect `Authorization: Bearer <access_token>` header.
Obtain token via `POST /auth/login` after registering at `/auth/signup`.

### Auth

- **Signup**

```bash
curl -X POST http://localhost:8000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"s3cret"}'
```

- **Login**

```bash
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"s3cret"}'
# returns {"access_token":"..."}
```

### Files

- **List files** (note: endpoint is `/files/list`):

```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/files/list
```

- **Get presigned upload URL** (backend expects filename, mime_type, size as query parameters):
```bash
curl -X POST "http://localhost:8000/files/presign-upload?filename=mydoc.pdf&mime_type=application/pdf&size=12345" \
  -H "Authorization: Bearer $TOKEN"
# Example response: { "id": 7, "upload_url": "https://...s3.amazonaws.com/...", "s3_key": "user_1/..." }
```

- **Upload file to S3** (client performs PUT to upload_url):
```bash
curl -X PUT "https://...presigned-url..." -T mydoc.pdf -H "Content-Type: application/pdf"
```

- **Trigger processing (mark uploaded & enqueue extract/index)**:
```bash
curl -X POST -H "Authorization: Bearer $TOKEN" http://localhost:8000/files/process/7
```

- **Delete file**:
```bash
curl -X DELETE -H "Authorization: Bearer $TOKEN" http://localhost:8000/files/7
```

### Search

- **Text search (aggregated by file)**

```bash
curl -G -H "Authorization: Bearer $TOKEN" --data-urlencode "q=invoice" http://localhost:8000/search/text
```

### Q&A (RAG)

- **Ask a question**

```bash
curl -X POST http://localhost:8000/qa/query \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"question":"Summarize my last two uploads","top_k":5}'
```

Response format:

```json
{
  "answer": "Answer text...",
  "sources": [
    { "file_id": 7, "filename": "file.pdf", "snippet": "chunk text..." }
  ]
}
```

---

## Frontend: setup & run (Vite + React + TypeScript)

From project root or the `frontend` folder:

```bash
cd frontend
npm install
# set VITE_API_BASE_URL in frontend/.env to http://localhost:8000 if needed
npm run dev
```

Pages:
- `LoginPage` — POST `/auth/login`
- `SignupPage` — POST `/auth/signup` then log in
- `DashboardPage` — lists files (`/files/list`), uses presign flow to upload, triggers `/files/process/{id}`, supports text search and QA

The frontend uses a shared `apiFetch` wrapper which automatically attaches `Authorization` header when the token is available in the Auth context.

---

## Extensibility & maintenance tasks

Suggested next steps to harden and extend the project:
- Add **Alembic migrations** and remove `Base.metadata.create_all` for production deployment.
- Add **unit tests** for repositories and services (use SQLite or test PostgreSQL).
- Add **integration tests** for API endpoints (pytest + HTTPX / TestClient).
- Implement a **HybridSearchStrategy** combining text-based ranking and vector similarity.
- Add **RBAC** and role-based permissions if you need multi-tenant or team access.
- Add **observability** (structured logging, OpenTelemetry traces, metrics).
- Add **rate limiting** to protect LLM endpoints from abuse.
- Add **retry logic** around external calls (S3, Ollama) where appropriate.

---

## Common issues & troubleshooting

Below are errors you may encounter while developing and how to fix them.

### `404 Not Found` for `GET /files`
- The route in this codebase is `GET /files/list`, not `GET /files`. Make sure frontend calls `/files/list` (the refactored frontend does this). If you previously used `/files`, update the client code to match `/files/list` or add a compatibility route on the backend.

### `relation "document_chunks" does not exist`
- The `DocumentChunk` model maps to the `documents` table in the refactored code. If your SQL references `document_chunks`, update it to `documents` or adjust the model/table names to match. Confirm migrations or `Base.metadata.create_all` created the expected table names.

### CORS issues (frontend blocked by browser)
- Configure `CORS_ORIGINS` in backend settings to include `http://localhost:5173` (or your dev host) and restart the backend. Example in config: `CORS_ORIGINS=["http://localhost:5173"]`

### Ollama unreachable / timeout errors
- Confirm Ollama server is running and the `OLLAMA_BASE_URL` is reachable from the backend container. For Dockerized backend and Ollama on host, `http://host.docker.internal:11434` often works. Alternatively run Ollama in Docker compose and reference the service name/port.

### `pgvector` missing
- Install `pgvector` extension in your PostgreSQL database:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### Celery tasks not executed
- Ensure Redis is up and `CELERY_BROKER_URL` / `REDIS_URL` are configured. Start worker using the same Python environment & installed dependencies as the backend — tasks import your `app` package.

---
