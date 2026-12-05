import pytest
from sqlalchemy import create_engine

from app.core.config import Settings


@pytest.mark.parametrize(
    ("database_url", "expected_url"),
    [
        (
            "postgresql://user:password@db.example.com:5432/traceforge",
            "postgresql+psycopg://user:password@db.example.com:5432/traceforge",
        ),
        (
            "postgres://user:password@db.example.com:5432/traceforge",
            "postgresql+psycopg://user:password@db.example.com:5432/traceforge",
        ),
        (
            "postgresql+psycopg2://user:password@db.example.com:5432/traceforge",
            "postgresql+psycopg://user:password@db.example.com:5432/traceforge",
        ),
        (
            "postgresql+psycopg://user:password@db.example.com:5432/traceforge",
            "postgresql+psycopg://user:password@db.example.com:5432/traceforge",
        ),
        ("sqlite:///./traceforge.db", "sqlite:///./traceforge.db"),
    ],
)
def test_database_url_uses_psycopg_for_postgres(database_url, expected_url):
    assert Settings(database_url=database_url).database_url == expected_url


def test_render_postgres_url_loads_psycopg_driver():
    settings = Settings(
        database_url="postgresql://user:password@db.example.com:5432/traceforge"
    )

    engine = create_engine(settings.database_url)
    try:
        assert engine.dialect.driver == "psycopg"
    finally:
        engine.dispose()
