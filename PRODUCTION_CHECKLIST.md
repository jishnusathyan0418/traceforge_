# Production Release Checklist

1. Create managed PostgreSQL and Redis instances.
2. Generate a strong `JWT_SECRET`.
3. Set `AUTO_CREATE_TABLES=false` and `ASYNC_INGESTION=true`.
4. Set `CORS_ORIGINS` to only the real frontend origin.
5. Run `alembic upgrade head` before API rollout.
6. Start API and Celery worker as separate processes/services.
7. Deploy the frontend with `VITE_API_URL` pointing to the public HTTPS API.
8. Verify `/health`, registration/login, project/API-key creation, event ingestion, worker consumption, and incident display.
9. Enable PostgreSQL backups and Redis persistence/HA according to provider needs.
10. Configure HTTPS, logs, metrics, alerts, secret rotation, and resource limits.
11. Run the Locust suite against staging.
12. Put only measured performance numbers on the resume/README.
