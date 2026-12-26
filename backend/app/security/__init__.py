"""Security helpers: Supabase JWT validation, URL/SSRF validation, sanitization."""

from __future__ import annotations

import ipaddress
import logging
import re
import socket
import threading
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

import httpx
import jwt
from fastapi import Depends, Header, HTTPException, status
from jwt import PyJWKClient
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database.session import get_db
from app.models import Profile

logger = logging.getLogger(__name__)

_ASYMMETRIC_ALGS = {"ES256", "ES384", "ES512", "RS256", "RS384", "RS512", "EdDSA"}
_JWKS_CLIENTS: dict[str, PyJWKClient] = {}
_JWKS_LOCK = threading.Lock()


def _get_jwks_client(supabase_url: str) -> PyJWKClient:
    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    with _JWKS_LOCK:
        client = _JWKS_CLIENTS.get(jwks_url)
        if client is None:
            client = PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)
            _JWKS_CLIENTS[jwks_url] = client
        return client


@dataclass
class AuthUser:
    id: str
    email: Optional[str]
    role: str = "user"
    is_dev_fallback: bool = False


def _ensure_profile(db: Session, user: AuthUser) -> Profile:
    profile = db.get(Profile, user.id)
    if profile is None:
        profile = Profile(
            id=user.id,
            email=user.email,
            full_name=(user.email.split("@")[0].replace(".", " ").title() if user.email else "GapPulse Explorer"),
            role=user.role if user.role in ("user", "admin") else "user",
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _verify_hs256_via_supabase_auth(token: str, supabase_url: str, publishable_key: str) -> AuthUser:
    """Verify legacy HS256 Supabase access tokens directly against Supabase Auth /auth/v1/user."""
    if not supabase_url or not publishable_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Supabase Auth verification is not configured on the backend.",
        )
    user_url = f"{supabase_url.rstrip('/')}/auth/v1/user"
    try:
        resp = httpx.get(
            user_url,
            headers={
                "Authorization": f"Bearer {token}",
                "apikey": publishable_key,
            },
            timeout=10.0,
        )
    except httpx.HTTPError:
        logger.exception("Failed to contact Supabase Auth /auth/v1/user")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unreachable.",
        )

    if resp.status_code in (401, 403):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        )
    if resp.status_code != 200:
        logger.warning("Unexpected response from Supabase Auth /auth/v1/user: HTTP %s", resp.status_code)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        )

    data = resp.json()
    sub = str(data.get("id") or "").strip()
    if not sub:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")
    app_meta = data.get("app_metadata") or {}
    role = "admin" if app_meta.get("role") == "admin" else "user"
    return AuthUser(id=sub, email=data.get("email"), role=role)


def _decode_supabase_token(token: str) -> AuthUser:
    settings = get_settings()

    # Explicitly reject Supabase API keys mistakenly sent as user bearer tokens
    if token.startswith(("sb_publishable_", "sb_secret_")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A Supabase API key cannot be used as a user access token. Please sign in.",
        )

    # Dev-only unsigned demo token format: "dev:<user_id>:<email>" (NEVER accepted in production)
    if settings.app_env == "development" and token.startswith("dev:"):
        parts = token.split(":", 2)
        uid = re.sub(r"[^a-zA-Z0-9_-]", "", parts[1]) if len(parts) > 1 else "demo-user"
        email = parts[2] if len(parts) > 2 else "student@gappulse.dev"
        if uid:
            return AuthUser(id=uid, email=email, role="user", is_dev_fallback=True)

    supabase_url = settings.supabase_url.strip().rstrip("/")
    if not supabase_url:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication is not configured. Set SUPABASE_URL on the backend.",
        )

    # Inspect JWT header to select the right verification method without trusting it
    try:
        header = jwt.get_unverified_header(token)
        alg = str(header.get("alg") or "").strip()
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        )

    # Legacy HS256: verify directly via Supabase Auth /auth/v1/user (never invent a secret)
    if alg == "HS256":
        return _verify_hs256_via_supabase_auth(
            token,
            supabase_url=supabase_url,
            publishable_key=settings.supabase_publishable_key.strip(),
        )

    # Modern asymmetric signing (ES256 / RS256 / etc.): verify via JWKS endpoint
    if alg in _ASYMMETRIC_ALGS:
        expected_issuer = f"{supabase_url}/auth/v1"
        try:
            jwks_client = _get_jwks_client(supabase_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                issuer=expected_issuer,
                audience="authenticated",
                options={"require": ["exp", "sub", "iss", "aud"]},
            )
        except jwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Access token has expired. Please refresh your session or sign in again.",
            )
        except jwt.PyJWKClientError:
            logger.exception("Failed to fetch Supabase JWKS from %s", expected_issuer)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unable to verify token signing key.",
            )
        except jwt.PyJWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired access token.",
            )

        sub = str(payload.get("sub") or "").strip()
        if not sub:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")
        app_meta = payload.get("app_metadata") or {}
        role = "admin" if app_meta.get("role") == "admin" else "user"
        return AuthUser(id=sub, email=payload.get("email"), role=role)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Unsupported access token signing algorithm.",
    )


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[AuthUser]:
    """Return authenticated user if Bearer token is provided, else None."""
    if not authorization:
        return None
    if not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    user = _decode_supabase_token(token)
    profile = _ensure_profile(db, user)
    user.role = profile.role
    return user


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthUser:
    """Require a valid authenticated user."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in required to perform this action.",
        )
    token = authorization.split(" ", 1)[1].strip()
    user = _decode_supabase_token(token)
    profile = _ensure_profile(db, user)
    user.role = profile.role
    return user


def require_admin(user: AuthUser = Depends(get_current_user)) -> AuthUser:
    """Require admin role."""
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")
    return user


# ---------------------------------------------------------------------------
# SSRF & Safe URL Validation (for You.com Extract & user source URLs)
# ---------------------------------------------------------------------------
_BLOCKED_HOSTNAMES = {"localhost", "127.0.0.1", "0.0.0.0", "::1", "metadata.google.internal"}


def validate_safe_external_url(raw_url: str, resolve_dns: bool = False) -> str:
    """Validate that a URL is http(s) and does not point to private/internal networks."""
    url = (raw_url or "").strip()
    if not url or len(url) > 1024:
        raise ValueError("URL must be non-empty and under 1024 characters.")

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are allowed.")
    host = (parsed.hostname or "").lower().strip()
    if not host or host in _BLOCKED_HOSTNAMES or host.endswith(".local") or host.endswith(".internal"):
        raise ValueError("Internal or localhost URLs are blocked for security.")

    # Direct IP literal check
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValueError("Private or reserved IP addresses are blocked.")
    except ValueError as exc:
        if "blocked" in str(exc):
            raise

    if resolve_dns:
        try:
            for info in socket.getaddrinfo(host, None):
                addr = info[4][0]
                ip = ipaddress.ip_address(addr)
                if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                    raise ValueError("URL resolves to a blocked internal IP address.")
        except socket.gaierror:
            pass

    return url


def sanitize_text_for_ai(text: str, max_len: int = 2000) -> str:
    """Strip control characters and common PII patterns before sending user text to You.com."""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", text or "")
    cleaned = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[email removed]", cleaned)
    cleaned = re.sub(r"\b\+?\d[\d\s\-()]{8,}\d\b", "[phone removed]", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_len]
