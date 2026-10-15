from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import router
from app.core.config import settings
from app.db.session import Base, engine

def create_app() -> FastAPI:
    app = FastAPI(
        title="TraceForge API",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins or ["http://localhost:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(router)

    @app.get("/health", tags=["system"])
    def health():
        return {"status": "ok"}

    return app

# For deterministic local/test setup. In production, Alembic migrations remain the source of truth.
if settings.auto_create_tables:
    Base.metadata.create_all(bind=engine)

app = create_app()
