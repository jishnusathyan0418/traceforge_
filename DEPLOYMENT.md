# TraceForge Production Deployment

## Recommended topology

- Frontend: Vercel, Netlify, Cloudflare Pages, or the included Nginx container
- API: container platform such as Render, Railway, Fly.io, ECS, GKE, or Kubernetes
- Worker: same container image as API, different command
- PostgreSQL: managed PostgreSQL
- Redis: managed Redis

## Required environment variables

```text
ENVIRONMENT=production
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DBNAME
REDIS_URL=redis://HOST:6379/0
JWT_SECRET=<strong-random-secret>
ACCESS_TOKEN_MINUTES=60
ASYNC_INGESTION=true
AUTO_CREATE_TABLES=false
CORS_ORIGINS=https://your-frontend.example.com
```

Render's internal PostgreSQL URL can be pasted as provided. The application converts `postgres://` and `postgresql://` URLs to the installed psycopg 3 driver automatically.

## Optional AI incident triage

AI triage is disabled unless you configure a Google Gemini API key on the **backend API service**:

```text
GEMINI_API_KEY=<key from https://aistudio.google.com/apikey>
GEMINI_MODEL=gemini-4-hydrogen
```

In Render, open the TraceForge API service, choose **Environment**, add these variables, and redeploy. Do not add the key to Vercel, a `VITE_` variable, the Python app being monitored, or committed source code. The key is used only by the backend; leaving it unset keeps the rest of TraceForge working and disables AI triage.

An authenticated project member must explicitly confirm before each analysis. Only a redacted exception message, exception type, up to eight stack frames (file names only), and aggregate counts are sent; user IDs, release metadata, full file paths, and event context are excluded. Redaction cannot guarantee removal of all sensitive data. Google states that [free-tier prompts may be used to improve its products](https://ai.google.dev/gemini-api/docs/pricing). Do not analyze production incidents containing data you are not willing to share with Google. AI output is a suggestion, not a confirmed root cause. Each API process limits a user to five analysis requests per minute; provider quotas may be lower.

Generate `JWT_SECRET` locally:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

## API release command

Before starting the new API version:

```bash
alembic upgrade head
```

Start API:

```bash
uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
```

## Worker command

```bash
celery -A app.workers.celery_app.celery_app worker --loglevel=INFO
```

## Frontend

Set:

```text
VITE_API_URL=https://api.yourdomain.com
```

Then:

```bash
npm install
npm run build
```

Deploy `frontend/dist`.

## Production checklist

- Use managed PostgreSQL with backups enabled.
- Use managed Redis with authentication/TLS when supported.
- Keep secrets only in the hosting platform's secret store.
- Run Alembic migrations before API rollout.
- Restrict CORS to your real frontend origin.
- Put API behind HTTPS.
- Configure container health checks against `/health`.
- Enable log collection and alerting.
- Add database/Redis monitoring.
- Load test staging before increasing worker concurrency.
