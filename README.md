# TraceForge

TraceForge is a full-stack incident intelligence platform for software teams.

It captures application exceptions through an SDK/API, authenticates and rate-limits ingestion, groups equivalent failures using deterministic fingerprinting, tracks affected users and occurrences, and exposes incidents through a FastAPI backend and React dashboard.

## Stack

- Python 3.12
- FastAPI
- Pydantic v2
- SQLAlchemy 2
- Alembic
- PostgreSQL
- Redis
- Celery
- React + TypeScript + Vite
- Pytest + HTTPX
- Locust
- Docker Compose
- GitHub Actions

## Architecture

```text
Application / SDK
       |
       v
FastAPI ingestion API
       |
API-key auth + rate limit
       |
       v
Redis / Celery
       |
       v
Worker
 | fingerprint
 | idempotency
 | aggregation
 v
PostgreSQL
       |
       v
FastAPI query API
       |
       v
React dashboard
```

## Fastest local run

Prerequisites:
- Docker
- Docker Compose

Run:

```bash
docker compose up --build
```

Open:

- Dashboard: http://localhost:8080
- API: http://localhost:8000
- Swagger: http://localhost:8000/docs

Stop:

```bash
docker compose down
```

## Local backend-only development

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -q
uvicorn app.main:app --reload
```

## Frontend development

```bash
cd frontend
npm install
npm run dev
```

## Database migrations

```bash
cd backend
alembic upgrade head
```

## Seed demo data

For the deterministic local SQLite profile:

```bash
cd backend
PYTHONPATH=. python ../scripts/seed_demo.py
```

The script prints the login, project ID and API key.
Re-running it resets an existing `demo@example.com` account to `password123`.

## Core features

- Account registration and login
- Signed access tokens
- Organizations and project tenancy
- Cross-tenant authorization protection
- Project-scoped ingestion API keys
- API-key revocation
- Event ingestion
- Idempotent external event IDs
- Sliding-window rate limiting
- Error message normalization
- SHA-256 incident fingerprinting
- Incident deduplication
- Occurrence counting
- Affected-user aggregation
- Incident resolution workflow
- Python SDK
- Public integration guide with a safe sample-event flow
- Optional, consent-gated Gemini incident triage with minimal redacted event data
- PostgreSQL schema + Alembic migration
- Redis/Celery asynchronous production path
- Retry/backoff for worker failures
- React incident dashboard
- Docker Compose full stack
- GitHub Actions CI
- Pytest test suite
- Locust load-test scenario

## Tests

```bash
cd backend
pytest -q
```

The test suite verifies authentication, duplicate registration, organization/project setup, API keys, revocation, tenant isolation, event ingestion, incident grouping, idempotency, and fingerprint normalization.

## Production

Read [DEPLOYMENT.md](DEPLOYMENT.md).

AI triage is optional. Configure `GEMINI_API_KEY` on the backend only; see [DEPLOYMENT.md](DEPLOYMENT.md#optional-ai-incident-triage) for setup and the free-tier privacy notice.

Before claiming performance numbers on a resume, deploy a staging environment and run the Locust suite against that real deployment. Do not invent throughput or latency metrics.

## Resume framing

**TraceForge — Incident Intelligence Platform | Python, FastAPI, PostgreSQL, Redis, React**

Built a full-stack error monitoring platform with tenant-aware authorization, hashed ingestion API keys, deterministic exception fingerprinting, idempotent event processing, PostgreSQL persistence, Redis/Celery workers, containerized infrastructure, automated tests, CI, and a React incident dashboard.
