"""You.com Extract API client (POST https://ydc-index.io/v1/extract).

Docs: https://you.com/docs/guides/extract
Security: Blocks localhost and private IPs before sending URL to Extract API.
"""

from __future__ import annotations

import hashlib
import logging
import time
from dataclasses import dataclass
from typing import Optional

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.security import validate_safe_external_url
from app.services.usage_tracker import check_api_quota, log_api_usage
from app.services.you_search import YouAPIError, classify_http_error

logger = logging.getLogger(__name__)


@dataclass
class ExtractedPage:
    url: str
    title: str
    extraction_source: str
    markdown: Optional[str]
    html: Optional[str]
    content_hash: str
    site_name: Optional[str] = None


async def extract_url(
    raw_url: str,
    *,
    db: Optional[Session] = None,
    formats: Optional[list[str]] = None,
    extraction_source: str = "blend",
    timeout: int = 30,
) -> ExtractedPage:
    """Safely extract clean Markdown/HTML content from a public webpage or PDF."""
    settings = get_settings()
    if not settings.has_you_api_key:
        raise YouAPIError(
            "YDC_API_KEY is not configured in backend/.env.",
            status_code=503,
            error_category="not_configured",
        )

    safe_url = validate_safe_external_url(raw_url)

    if db is not None:
        allowed, reason = check_api_quota(db, "you_extract")
        if not allowed:
            raise YouAPIError(reason, status_code=429, error_category="rate_limited")

    payload = {
        "url": safe_url,
        "full_page": {"extraction_formats": formats or ["markdown"]},
        "extraction_source": extraction_source if extraction_source in ("blend", "cache", "fetch") else "blend",
        "timeout": max(2, min(timeout, 100)),
    }
    headers = {
        "X-API-Key": settings.ydc_api_key.strip(),
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    start = time.monotonic()
    async with httpx.AsyncClient(timeout=max(timeout + 5, 35)) as client:
        try:
            resp = await client.post(settings.you_extract_url, json=payload, headers=headers)
            latency_ms = int((time.monotonic() - start) * 1000)
            if resp.status_code >= 400:
                cat, msg = classify_http_error(resp.status_code)
                logger.warning("You.com Extract API HTTP %s (%s)", resp.status_code, cat)
                if db is not None:
                    log_api_usage(
                        db,
                        service="you_extract",
                        endpoint=settings.you_extract_url,
                        status_code=resp.status_code,
                        success=False,
                        latency_ms=latency_ms,
                        query_summary=safe_url,
                        error_message=cat,
                    )
                raise YouAPIError(f"You.com Extract API: {msg}", status_code=resp.status_code, error_category=cat)

            data = resp.json()
            full_page = ((data.get("contents") or {}).get("full_page")) or {}
            md = full_page.get("markdown")
            html = full_page.get("html")
            meta = data.get("metadata") or {}
            digest = hashlib.sha256((md or html or "").encode("utf-8", errors="ignore")).hexdigest()

            if db is not None:
                log_api_usage(
                    db,
                    service="you_extract",
                    endpoint=settings.you_extract_url,
                    status_code=resp.status_code,
                    success=True,
                    latency_ms=latency_ms,
                    query_summary=safe_url,
                )

            return ExtractedPage(
                url=data.get("url") or safe_url,
                title=data.get("title") or "",
                extraction_source=data.get("extraction_source") or extraction_source,
                markdown=md,
                html=html,
                content_hash=digest,
                site_name=meta.get("site_name"),
            )
        except YouAPIError:
            raise
        except httpx.TimeoutException:
            latency_ms = int((time.monotonic() - start) * 1000)
            logger.warning("You.com Extract API timed out")
            if db is not None:
                log_api_usage(
                    db,
                    service="you_extract",
                    endpoint=settings.you_extract_url,
                    status_code=None,
                    success=False,
                    latency_ms=latency_ms,
                    query_summary=safe_url,
                    error_message="timeout",
                )
            raise YouAPIError(
                "You.com Extract API timed out.",
                status_code=504,
                error_category="timeout",
            )
        except httpx.HTTPError:
            latency_ms = int((time.monotonic() - start) * 1000)
            logger.warning("You.com Extract API network error")
            if db is not None:
                log_api_usage(
                    db,
                    service="you_extract",
                    endpoint=settings.you_extract_url,
                    status_code=None,
                    success=False,
                    latency_ms=latency_ms,
                    query_summary=safe_url,
                    error_message="network_error",
                )
            raise YouAPIError(
                "Unable to connect to You.com Extract API.",
                status_code=502,
                error_category="network_error",
            )
