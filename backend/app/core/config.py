from typing import Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "TraceForge"
    environment: str = "development"
    database_url: str = "sqlite:///./traceforge.db"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = "change-me-in-production"
    access_token_minutes: int = 60
    async_ingestion: bool = False
    auto_create_tables: bool = True
    cors_origins: str = "http://localhost:5173,http://localhost:8080"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-4-hydrogen"

    @field_validator("database_url", mode="before")
    @classmethod
    def use_psycopg_driver(cls, value: Any) -> Any:
        if isinstance(value, str):
            for prefix in (
                "postgres://",
                "postgresql://",
                "postgresql+psycopg2://",
            ):
                if value.startswith(prefix):
                    return "postgresql+psycopg://" + value[len(prefix):]
        return value

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        case_sensitive=False,
    )

settings = Settings()
