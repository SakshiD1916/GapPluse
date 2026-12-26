"""You.com Search API client (POST https://ydc-index.io/v1/search).

Docs: https://you.com/docs/guides/search
Auth: X-API-Key header (backend-only env var YDC_API_KEY).
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional
from urllib.parse import urlparse

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.services.usage_tracker import check_api_quota, log_api_usage

logger = logging.getLogger(__name__)


class YouAPIError(Exception):
    def __init__(
        self,
        message: str,
        status_code: Optional[int] = None,
        error_category: str = "http_error",
    ):
        super().__init__(message)
        self.status_code = status_code
        self.error_category = error_category


def classify_http_error(status_code: int) -> tuple[str, str]:
    """Map an HTTP status code to a safe error category and clear explanation."""
    if status_code == 401:
        return "unauthorized", "Unauthorized (401). Check that YDC_API_KEY in backend/.env is valid."
    if status_code == 402:
        return "insufficient_credits", "Insufficient API credits (402). Check your You.com account balance/plan."
    if status_code == 403:
        return "forbidden_permission", "Access forbidden (403). Verify your You.com API key has permission for this product."
    if status_code == 429:
        return "rate_limited", "Rate limit or quota exceeded (429). Please wait before trying again."
    if status_code == 400:
        return "bad_request", "Invalid request parameters (400)."
    if status_code == 422:
        return "validation_error", "Request schema validation failed (422)."
    if status_code >= 500:
        return "upstream_error", f"You.com service error ({status_code}). Please try again later."
    return "http_error", f"You.com API returned HTTP {status_code}."


@dataclass
class NormalizedSearchResult:
    url: str
    title: str
    description: str
    snippets: list[str] = field(default_factory=list)
    canonical_domain: str = ""
    source_type: str = "web"
    published_at: Optional[datetime] = None
    is_news: bool = False


def classify_source_type(url: str) -> tuple[str, str]:
    domain = (urlparse(url).hostname or "").lower().removeprefix("www.")
    if "reddit.com" in domain:
        return "reddit", "Reddit"
    if "github.com" in domain:
        return "github", "GitHub Issues"
    if "news.ycombinator.com" in domain:
        return "hackernews", "Hacker News"
    if "stackoverflow.com" in domain or "stackexchange.com" in domain:
        return "forum", "StackOverflow"
    if "g2.com" in domain or "capterra.com" in domain or "trustpilot.com" in domain:
        return "reviews", "Product Reviews"
    if any(k in domain for k in ("arxiv.org", "nih.gov", "pubmed", "scholar", ".edu", "nature.com", "researchgate")):
        return "research", "Research"
    if any(k in domain for k in ("reuters", "bbc", "techcrunch", "thehindu", "indianexpress", "news", "timesofindia", "livemint")):
        return "news", "News"
    return "web", domain or "Web Source"


def _parse_page_age(raw: Optional[str]) -> Optional[datetime]:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


async def search_web(
    query: str,
    *,
    db: Optional[Session] = None,
    count: int = 10,
    offset: int = 0,
    freshness: Optional[str] = None,
    country: Optional[str] = None,
    language: Optional[str] = None,
    include_domains: Optional[list[str]] = None,
    exclude_domains: Optional[list[str]] = None,
    safesearch: str = "moderate",
) -> list[NormalizedSearchResult]:
    """Call You.com Search API (single request, no blind retries on failures)."""
    settings = get_settings()
    if not settings.has_you_api_key:
        raise YouAPIError(
            "YDC_API_KEY is not configured in backend/.env.",
            status_code=503,
            error_category="not_configured",
        )

    if db is not None:
        allowed, reason = check_api_quota(db, "you_search")
        if not allowed:
            raise YouAPIError(reason, status_code=429, error_category="rate_limited")

    payload: dict[str, Any] = {
        "query": query.strip(),
        "count": max(1, min(count, 25)),
        "offset": max(0, offset),
        "safesearch": safesearch,
    }
    if freshness in ("day", "week", "month", "year"):
        payload["freshness"] = freshness
    if country or settings.default_country:
        payload["country"] = (country or settings.default_country).upper()
    if language or settings.default_language:
        # You.com Search expects lowercase BCP 47 language code (e.g. "en")
        payload["language"] = (language or settings.default_language).lower()
    if include_domains:
        payload["include_domains"] = include_domains
    if exclude_domains:
        payload["exclude_domains"] = exclude_domains

    headers = {
        "X-API-Key": settings.ydc_api_key.strip(),
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    start = time.monotonic()
    async with httpx.AsyncClient(timeout=settings.you_timeout_seconds) as client:
        try:
            resp = await client.post(settings.you_search_url, json=payload, headers=headers)
            latency_ms = int((time.monotonic() - start) * 1000)

            if resp.status_code >= 400:
                cat, msg = classify_http_error(resp.status_code)
                logger.warning("You.com Search API HTTP %s (%s)", resp.status_code, cat)
                if db is not None:
                    log_api_usage(
                        db,
                        service="you_search",
                        endpoint=settings.you_search_url,
                        status_code=resp.status_code,
                        success=False,
                        latency_ms=latency_ms,
                        query_summary=query,
                        error_message=cat,
                    )
                raise YouAPIError(f"You.com Search API: {msg}", status_code=resp.status_code, error_category=cat)

            data = resp.json()
            results_block = data.get("results") or {}
            normalized: list[NormalizedSearchResult] = []

            for bucket, is_news in (("web", False), ("news", True)):
                for item in results_block.get(bucket) or []:
                    url = (item.get("url") or "").strip()
                    title = (item.get("title") or "").strip()
                    if not url or not title:
                        continue
                    src_type, _ = classify_source_type(url)
                    if is_news and src_type == "web":
                        src_type = "news"
                    snippets = [
                        s.strip()
                        for s in (item.get("snippets") or item.get("highlights") or [])
                        if isinstance(s, str) and s.strip()
                    ]
                    normalized.append(
                        NormalizedSearchResult(
                            url=url,
                            title=title,
                            description=(item.get("description") or (snippets[0] if snippets else "")).strip(),
                            snippets=snippets,
                            canonical_domain=(urlparse(url).hostname or "").lower().removeprefix("www."),
                            source_type=src_type,
                            published_at=_parse_page_age(item.get("page_age")),
                            is_news=is_news,
                        )
                    )

            if db is not None:
                log_api_usage(
                    db,
                    service="you_search",
                    endpoint=settings.you_search_url,
                    status_code=resp.status_code,
                    success=True,
                    latency_ms=latency_ms,
                    query_summary=query,
                )
            return normalized
        except YouAPIError:
            raise
        except httpx.TimeoutException:
            latency_ms = int((time.monotonic() - start) * 1000)
            logger.warning("You.com Search API timed out")
            if db is not None:
                log_api_usage(
                    db,
                    service="you_search",
                    endpoint=settings.you_search_url,
                    status_code=None,
                    success=False,
                    latency_ms=latency_ms,
                    query_summary=query,
                    error_message="timeout",
                )
            raise YouAPIError(
                "You.com Search API timed out.",
                status_code=504,
                error_category="timeout",
            )
        except httpx.HTTPError:
            latency_ms = int((time.monotonic() - start) * 1000)
            logger.warning("You.com Search API network error")
            if db is not None:
                log_api_usage(
                    db,
                    service="you_search",
                    endpoint=settings.you_search_url,
                    status_code=None,
                    success=False,
                    latency_ms=latency_ms,
                    query_summary=query,
                    error_message="network_error",
                )
            raise YouAPIError(
                "Unable to connect to You.com Search API.",
                status_code=502,
                error_category="network_error",
            )
