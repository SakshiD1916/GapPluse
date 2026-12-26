"""SQLAlchemy database engine, session factory, and declarative base.

Supports Supabase PostgreSQL via DATABASE_URL (recommended, SSL + PgBouncer-safe
pooling) and keeps SQLite only as an isolated local fallback when DATABASE_URL
is empty or during unit tests.
"""

from __future__ import annotations

from collections.abc import Generator
from urllib.parse import urlparse

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

settings = get_settings()
db_url = settings.effective_database_url

connect_args: dict = {}
engine_kwargs: dict = {
    "pool_pre_ping": True,
    "future": True,
}

if settings.is_sqlite:
    connect_args["check_same_thread"] = False
elif settings.is_postgres:
    parsed = urlparse(db_url)
    host = (parsed.hostname or "").lower()
    # Require SSL for Supabase and other remote PostgreSQL hosts unless already set in URI
    if host not in ("localhost", "127.0.0.1", "::1") and "sslmode=" not in (parsed.query or ""):
        connect_args["sslmode"] = "require"
    # Compatible with Supabase Transaction Pooler (PgBouncer port 6543) using psycopg3
    if parsed.port == 6543 or "pooler.supabase.com" in host:
        connect_args["prepare_threshold"] = None
    engine_kwargs.update(
        {
            "pool_size": 5,
            "max_overflow": 10,
            "pool_recycle": 300,
        }
    )

engine = create_engine(
    db_url,
    connect_args=connect_args,
    **engine_kwargs,
)

# Enable SQLite foreign keys for referential integrity when SQLite is used
if settings.is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""
    pass


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
