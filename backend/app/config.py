"""Application configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE_PATH = BACKEND_DIR / ".env"
DEFAULT_SQLITE_PATH = BACKEND_DIR / "gappulse_dev.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "GapPulse API"
    app_version: str = "1.0.0"
    app_env: str = "development"
    app_secret_key: str = "dev-insecure-change-me"

    # You.com APIs (backend only - never exposed to frontend)
    ydc_api_key: str = ""  # Search + Extract key
    ydc_research_api_key: str = ""  # Dedicated Research API key; falls back to YDC_API_KEY
    you_search_url: str = "https://ydc-index.io/v1/search"
    you_extract_url: str = "https://ydc-index.io/v1/extract"
    you_research_url: str = "https://api.you.com/v1/research"
    you_timeout_seconds: float = 30.0
    you_research_timeout_seconds: float = 120.0

    # Supabase
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_storage_bucket: str = "gappulse-reports"

    # Database (SQLite fallback for zero-config local dev)
    database_url: str = ""
    redis_url: str = ""

    # Discovery & Cost control
    discovery_enabled: bool = False
    discovery_interval_hours: int = 24
    discovery_daily_search_limit: int = 40
    discovery_daily_research_limit: int = 10
    discovery_monthly_api_limit: int = 500
    default_country: str = "IN"
    default_language: str = "en"

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Demo seeding disabled — application displays only real saved records
    demo_mode: bool = False

    @field_validator("discovery_interval_hours")
    @classmethod
    def clamp_interval(cls, v: int) -> int:
        return max(1, min(v, 168))

    @property
    def effective_database_url(self) -> str:
        raw = self.database_url.strip()
        if raw:
            # Normalize Supabase / standard Postgres URIs to SQLAlchemy + psycopg v3
            if raw.startswith("postgres://"):
                return "postgresql+psycopg://" + raw[len("postgres://") :]
            if raw.startswith("postgresql://"):
                return "postgresql+psycopg://" + raw[len("postgresql://") :]
            return raw
        return f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"

    @property
    def is_postgres(self) -> bool:
        return self.effective_database_url.startswith("postgresql")

    @property
    def is_sqlite(self) -> bool:
        return self.effective_database_url.startswith("sqlite")

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def has_you_api_key(self) -> bool:
        return bool(self.ydc_api_key.strip())

    @property
    def effective_research_api_key(self) -> str:
        return (self.ydc_research_api_key or self.ydc_api_key).strip()

    @property
    def has_research_api_key(self) -> bool:
        return bool(self.effective_research_api_key)

    @property
    def has_supabase(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_publishable_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
