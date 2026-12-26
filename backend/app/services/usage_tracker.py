"""Shared HTTP usage logging and cost-control checks for You.com APIs."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import ApiUsageLog


def check_api_quota(db: Session, service: str) -> tuple[bool, str]:
    """Enforce daily and monthly API usage caps to prevent runaway credit spend."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(days=1)
    month_ago = now - timedelta(days=30)

    monthly_count = db.scalar(
        select(func.count(ApiUsageLog.id)).where(ApiUsageLog.created_at >= month_ago)
    ) or 0
    if monthly_count >= settings.discovery_monthly_api_limit:
        return False, f"Monthly You.com API limit reached ({settings.discovery_monthly_api_limit})."

    daily_count = db.scalar(
        select(func.count(ApiUsageLog.id)).where(
            ApiUsageLog.service == service, ApiUsageLog.created_at >= day_ago
        )
    ) or 0
    if service == "you_search" and daily_count >= settings.discovery_daily_search_limit:
        return False, f"Daily Search API limit reached ({settings.discovery_daily_search_limit})."
    if service == "you_research" and daily_count >= settings.discovery_daily_research_limit:
        return False, f"Daily Research API limit reached ({settings.discovery_daily_research_limit})."

    return True, ""


def log_api_usage(
    db: Session,
    *,
    service: str,
    endpoint: str,
    status_code: Optional[int],
    success: bool,
    latency_ms: Optional[int],
    query_summary: Optional[str] = None,
    error_message: Optional[str] = None,
) -> None:
    try:
        db.add(
            ApiUsageLog(
                service=service,
                endpoint=endpoint,
                status_code=status_code,
                success=success,
                latency_ms=latency_ms,
                query_summary=(query_summary or "")[:250],
                error_message=(error_message or "")[:1000] if error_message else None,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
