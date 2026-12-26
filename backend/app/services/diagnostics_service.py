"""Development-only API connection diagnostics.

Tests each You.com API and SQLite independently with minimal requests and NO retries.
NEVER returns, logs, or prints the actual YDC_API_KEY value.
"""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.services.you_extract import extract_url
from app.services.you_research import run_opportunity_research
from app.services.you_search import YouAPIError, search_web

# In-memory cache of the most recent diagnostic run (development status page only)
_LAST_RESULTS: dict[str, Any] = {
    "services": None,
    "tested_at": None,
}


def _check_database(db: Session) -> dict[str, Any]:
    settings = get_settings()
    db_label = "Supabase PostgreSQL" if settings.is_postgres else "SQLite Database"
    start = time.monotonic()
    try:
        db.execute(text("SELECT 1"))
        return {
            "service": db_label,
            "status": "Connected",
            "error_category": None,
            "http_status": None,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "message": f"{db_label} connection succeeded.",
        }
    except Exception:
        return {
            "service": db_label,
            "status": "Failed",
            "error_category": "database_error",
            "http_status": None,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "message": f"{db_label} query failed.",
        }


def _check_sqlite(db: Session) -> dict[str, Any]:
    return _check_database(db)


def get_current_diagnostics_status(db: Session) -> dict[str, Any]:
    """Return last known status without calling external APIs."""
    settings = get_settings()
    sqlite_check = _check_sqlite(db)

    if _LAST_RESULTS["services"] is not None:
        services = list(_LAST_RESULTS["services"])
        # Always report fresh SQLite check
        services = [
            s for s in services if s["service"] not in ("SQLite Database", "Supabase PostgreSQL")
        ] + [sqlite_check]
    else:
        key_note = (
            "Key detected in backend/.env. Click 'Test Connection' to verify."
            if settings.has_you_api_key
            else "YDC_API_KEY is missing in backend/.env."
        )
        services = [
            {
                "service": "You.com Search",
                "status": "Not Tested",
                "error_category": None if settings.has_you_api_key else "not_configured",
                "http_status": None,
                "latency_ms": None,
                "message": key_note,
            },
            {
                "service": "You.com Extract",
                "status": "Not Tested",
                "error_category": None if settings.has_you_api_key else "not_configured",
                "http_status": None,
                "latency_ms": None,
                "message": key_note,
            },
            {
                "service": "You.com Research",
                "status": "Not Tested",
                "error_category": None if settings.has_research_api_key else "not_configured",
                "http_status": None,
                "latency_ms": None,
                "message": (
                    "Research key detected. Click 'Test Connection' to verify."
                    if settings.has_research_api_key
                    else "YDC_RESEARCH_API_KEY (or YDC_API_KEY fallback) is missing in backend/.env."
                ),
            },
            sqlite_check,
        ]

    return {
        "environment": settings.app_env,
        "key_configured": settings.has_you_api_key,
        "sqlite_status": sqlite_check["status"],
        "services": services,
        "tested_at": _LAST_RESULTS["tested_at"],
    }


async def run_connection_diagnostics(db: Session) -> dict[str, Any]:
    """Actively verify Search, Extract, Research, and SQLite with small single calls."""
    settings = get_settings()
    sqlite_check = _check_sqlite(db)
    checks: list[dict[str, Any]] = []

    if not settings.has_you_api_key:
        for name in ("You.com Search", "You.com Extract"):
            checks.append(
                {
                    "service": name,
                    "status": "Failed",
                    "error_category": "not_configured",
                    "http_status": None,
                    "latency_ms": 0,
                    "message": "YDC_API_KEY is not configured in backend/.env.",
                }
            )
    else:
        # 1. Search API (minimal query, 1 result)
        t0 = time.monotonic()
        try:
            res = await search_web("India agriculture irrigation", db=db, count=1)
            checks.append(
                {
                    "service": "You.com Search",
                    "status": "Connected",
                    "error_category": None,
                    "http_status": 200,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": f"Connected ({len(res)} result returned).",
                }
            )
        except YouAPIError as exc:
            checks.append(
                {
                    "service": "You.com Search",
                    "status": "Failed",
                    "error_category": exc.error_category,
                    "http_status": exc.status_code,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": str(exc),
                }
            )

        # 2. Extract API (lightweight public test URL)
        t0 = time.monotonic()
        try:
            ext = await extract_url("https://example.com", db=db, timeout=15)
            md_len = len(ext.markdown or "")
            checks.append(
                {
                    "service": "You.com Extract",
                    "status": "Connected",
                    "error_category": None,
                    "http_status": 200,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": f"Connected ({md_len} chars extracted).",
                }
            )
        except YouAPIError as exc:
            checks.append(
                {
                    "service": "You.com Extract",
                    "status": "Failed",
                    "error_category": exc.error_category,
                    "http_status": exc.status_code,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": str(exc),
                }
            )
        except ValueError as exc:
            checks.append(
                {
                    "service": "You.com Extract",
                    "status": "Failed",
                    "error_category": "validation_error",
                    "http_status": None,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": str(exc),
                }
            )

    # Research can use its own key, independent of Search/Extract.
    if not settings.has_research_api_key:
        checks.append(
            {
                "service": "You.com Research",
                "status": "Failed",
                "error_category": "not_configured",
                "http_status": None,
                "latency_ms": 0,
                "message": "Set YDC_RESEARCH_API_KEY (or YDC_API_KEY fallback) in backend/.env.",
            }
        )
    else:
        t0 = time.monotonic()
        try:
            structured, citations = await run_opportunity_research(
                "List one major irrigation challenge faced by small farmers in India in 2 sentences.",
                db=db,
                effort="lite",
                use_schema=False,
            )
            summary_len = len(structured.executive_summary or "")
            checks.append(
                {
                    "service": "You.com Research",
                    "status": "Connected",
                    "error_category": None,
                    "http_status": 200,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": f"Connected ({summary_len} chars, {len(citations)} citation(s)).",
                }
            )
        except YouAPIError as exc:
            checks.append(
                {
                    "service": "You.com Research",
                    "status": "Failed",
                    "error_category": exc.error_category,
                    "http_status": exc.status_code,
                    "latency_ms": int((time.monotonic() - t0) * 1000),
                    "message": str(exc),
                }
            )

    checks.append(sqlite_check)
    now_iso = datetime.now(timezone.utc).isoformat()
    _LAST_RESULTS["services"] = checks
    _LAST_RESULTS["tested_at"] = now_iso

    return {
        "environment": settings.app_env,
        "key_configured": settings.has_you_api_key,
        "sqlite_status": sqlite_check["status"],
        "services": checks,
        "tested_at": now_iso,
    }
