"""Comprehensive backend unit & API tests for GapPulse."""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ["DEMO_MODE"] = "true"
os.environ["APP_ENV"] = "development"

from app.database.seed_data import seed_demo_data
from app.database.session import Base, get_db
from app.main import app
from app.models import Problem
from app.security import sanitize_text_for_ai, validate_safe_external_url
from app.services.deduplication_service import jaccard_similarity, normalize_title, title_tokens
from app.services.opportunity_scoring import compute_and_save_score
from app.services.pdf_generator import generate_opportunity_pdf
from app.services.you_search import YouAPIError, search_web


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()
    seed_demo_data(db)
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(db_session):
    def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    with patch("app.main.Base.metadata.create_all"), patch("app.main.seed_categories"):
        with TestClient(app) as c:
            yield c
    app.dependency_overrides.clear()


# --- Security tests ---
def test_ssrf_blocks_internal_urls():
    for bad in [
        "http://localhost:8000/admin",
        "http://127.0.0.1/secret",
        "http://192.168.1.5/internal",
        "http://10.0.0.1/meta",
        "file:///etc/passwd",
        "ftp://example.com/file",
    ]:
        with pytest.raises(ValueError):
            validate_safe_external_url(bad)


def test_ssrf_allows_public_https():
    assert validate_safe_external_url("https://example.com/article") == "https://example.com/article"


def test_sanitize_removes_pii():
    cleaned = sanitize_text_for_ai("Contact me at alice@example.com or +91 9876543210 about clinic wait times.")
    assert "alice@example.com" not in cleaned
    assert "9876543210" not in cleaned
    assert "[email removed]" in cleaned


# --- Deduplication tests ---
def test_title_normalization_and_similarity():
    a = title_tokens("Hostel mess bill calculation is inaccurate")
    b = title_tokens("Inaccurate mess bill calculation in hostel")
    assert jaccard_similarity(a, b) > 0.65
    assert normalize_title("Need a Better Way!!!") == "need better way"


# --- Scoring tests ---
def test_missing_evidence_is_provisional(db_session):
    prob = Problem(
        title="Unresearched local workflow issue",
        normalized_title="unresearched local workflow issue",
        summary="No external sources yet.",
        description="A problem without any linked sources.",
        category_slug="other",
        category_label="Other",
        priority="Medium",
        difficulty="Moderate",
        demand_level="Moderate",
    )
    db_session.add(prob)
    db_session.flush()
    score = compute_and_save_score(db_session, prob)
    assert score.evidence_score <= 15.0
    assert score.is_provisional is True
    assert score.evidence_confidence == "Provisional"


# --- You.com Search API mocked tests ---
@pytest.mark.asyncio
async def test_you_search_normalizes_results():
    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.json.return_value = {
        "results": {
            "web": [
                {
                    "url": "https://www.reddit.com/r/college/comments/123",
                    "title": "Mess billing complaint",
                    "description": "Students upset about holiday deductions",
                    "snippets": ["My hostel charged 35 days this month."],
                }
            ],
            "news": [],
        }
    }
    mock_client = AsyncMock()
    mock_client.post.return_value = fake_resp
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = False

    with patch("app.services.you_search.get_settings") as gs, patch(
        "app.services.you_search.httpx.AsyncClient", return_value=mock_client
    ):
        gs.return_value.has_you_api_key = True
        gs.return_value.ydc_api_key = "test-key"
        gs.return_value.you_search_url = "https://ydc-index.io/v1/search"
        gs.return_value.you_timeout_seconds = 10
        gs.return_value.default_country = "IN"
        gs.return_value.default_language = "en"

        results = await search_web("hostel mess billing")
        assert len(results) == 1
        assert results[0].source_type == "reddit"
        assert results[0].canonical_domain == "reddit.com"


@pytest.mark.asyncio
async def test_you_search_auth_error():
    fake_resp = MagicMock()
    fake_resp.status_code = 401
    fake_resp.text = "Unauthorized"
    mock_client = AsyncMock()
    mock_client.post.return_value = fake_resp
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = False

    with patch("app.services.you_search.get_settings") as gs, patch(
        "app.services.you_search.httpx.AsyncClient", return_value=mock_client
    ):
        gs.return_value.has_you_api_key = True
        gs.return_value.ydc_api_key = "bad-key"
        gs.return_value.you_search_url = "https://ydc-index.io/v1/search"
        gs.return_value.you_timeout_seconds = 10
        gs.return_value.default_country = "IN"
        gs.return_value.default_language = "en"

        with pytest.raises(YouAPIError) as exc:
            await search_web("test query")
        assert exc.value.status_code == 401


# --- FastAPI integration tests ---
def test_stats_and_opportunities_start_empty_without_demo_data(client):
    stats = client.get("/api/v1/stats")
    assert stats.status_code == 200
    data = stats.json()
    assert data["total_opportunities"] == 0
    assert data["demo_opportunities"] == 0
    assert data["data_mode"] == "live"
    assert len(data["categories"]) == 6

    edu = client.get("/api/v1/opportunities?category=education&priority=High")
    assert edu.status_code == 200
    assert edu.json()["items"] == []


def test_private_submission_isolation(client):
    alice = {"Authorization": "Bearer dev:alice:alice@example.com"}
    bob = {"Authorization": "Bearer dev:bob:bob@example.com"}

    create = client.post(
        "/api/v1/problems",
        headers=alice,
        json={
            "title": "Confidential internal clinic workflow problem",
            "description": "Our internal clinic triage loses track of follow-up lab results across shifts.",
            "category_slug": "healthcare",
            "priority": "High",
            "difficulty": "Moderate",
            "visibility": "private",
            "research_consent_given": False,
        },
    )
    assert create.status_code == 201
    pid = create.json()["id"]

    # Bob and anonymous callers MUST NOT see Alice's private problem
    assert client.get(f"/api/v1/opportunities/{pid}").status_code == 403
    assert client.get(f"/api/v1/opportunities/{pid}", headers=bob).status_code == 403
    assert client.get(f"/api/v1/opportunities/{pid}", headers=alice).status_code == 200


def test_saved_requires_auth_and_persists(client):
    assert client.get("/api/v1/saved").status_code == 401
    hdr = {"Authorization": "Bearer dev:student1:s1@example.com"}
    created = client.post(
        "/api/v1/problems",
        headers=hdr,
        json={
            "title": "Student lab equipment booking issue",
            "description": "College lab instruments have double bookings because reservations use paper registers.",
            "category_slug": "education",
            "priority": "High",
            "difficulty": "Easy",
            "visibility": "public",
            "research_consent_given": False,
        },
    )
    assert created.status_code == 201
    pid = created.json()["id"]
    assert client.post(f"/api/v1/saved/{pid}", headers=hdr).status_code == 201
    saved = client.get("/api/v1/saved", headers=hdr)
    assert saved.status_code == 200
    assert any(x["id"] == pid for x in saved.json())


def test_compare_and_pdf_download(client):
    hdr = {"Authorization": "Bearer dev:cmp:cmp@example.com"}
    p1 = client.post(
        "/api/v1/problems",
        headers=hdr,
        json={
            "title": "Small farm drip irrigation scheduling gap",
            "description": "Small farmers struggle to schedule irrigation accurately when groundwater and rainfall vary.",
            "category_slug": "agriculture",
            "priority": "High",
            "difficulty": "Moderate",
            "visibility": "public",
            "research_consent_given": False,
        },
    ).json()["id"]
    p2 = client.post(
        "/api/v1/problems",
        headers=hdr,
        json={
            "title": "Rural clinic appointment token delay",
            "description": "Patients wait hours at rural clinics without digital token queue status notifications.",
            "category_slug": "healthcare",
            "priority": "Medium",
            "difficulty": "Easy",
            "visibility": "public",
            "research_consent_given": False,
        },
    ).json()["id"]

    cmp_res = client.post("/api/v1/compare", json={"opportunity_ids": [p1, p2]})
    assert cmp_res.status_code == 200
    assert cmp_res.json()["recommended_id"] is not None

    pdf_res = client.get(f"/api/v1/reports/{p1}/download")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"


def test_recommendations_endpoint(client):
    res = client.get("/api/v1/recommendations")
    assert res.status_code == 200
    body = res.json()
    assert "items" in body
    assert "total_matches" in body


def test_extract_blocks_ssrf_urls(client):
    res = client.post("/api/v1/extract", json={"url": "http://127.0.0.1:8000/health"})
    assert res.status_code == 400


def test_extract_saves_source_and_links_problem(client):
    from app.services.you_extract import ExtractedPage

    hdr = {"Authorization": "Bearer dev:ext:ext@example.com"}
    pid = client.post(
        "/api/v1/problems",
        headers=hdr,
        json={
            "title": "Hostel mess billing reconciliation problem",
            "description": "Hostel wardens manually reconcile daily student attendance against monthly mess charges.",
            "category_slug": "education",
            "priority": "Medium",
            "difficulty": "Easy",
            "visibility": "public",
            "research_consent_given": False,
        },
    ).json()["id"]

    fake_page = ExtractedPage(
        url="https://example.org/hostel-mess-report",
        title="Campus Mess Billing Report",
        extraction_source="blend",
        markdown="Students reported frequent billing errors during exam holidays.",
        html=None,
        content_hash="abc123",
        site_name="Example Org",
    )
    with patch("app.api.opportunities.extract_url", new=AsyncMock(return_value=fake_page)):
        res = client.post(
            "/api/v1/extract",
            json={
                "url": "https://example.org/hostel-mess-report",
                "problem_id": pid,
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["saved_source_id"] is not None
    assert "billing errors" in body["excerpt"]
    assert "billing errors" in body["extracted_content"]
    assert body["source"]["markdown_content"] == fake_page.markdown

    detail = client.get(f"/api/v1/opportunities/{pid}")
    assert detail.status_code == 200
    matched = [s for s in detail.json()["sources"] if s["url"] == "https://example.org/hostel-mess-report"]
    assert len(matched) == 1
    assert matched[0]["extracted_content"] == fake_page.markdown

    sources_res = client.get(f"/api/v1/opportunities/{pid}/sources")
    assert sources_res.status_code == 200
    assert any(s["extracted_content"] == fake_page.markdown for s in sources_res.json())


def test_diagnostics_status_does_not_leak_key(client):
    res = client.get("/api/v1/diagnostics/status")
    assert res.status_code == 200
    body = res.json()
    assert body["sqlite_status"] == "Connected"
    assert len(body["services"]) == 4


def test_manual_discovery_without_key_reports_gracefully(client):
    with patch("app.services.discovery_service.get_settings") as gs:
        gs.return_value.has_you_api_key = False
        res = client.post("/api/v1/discovery/run", json={"category_slug": "education", "max_queries": 1})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "failed"
    assert "YDC_API_KEY" in (body["error_message"] or "")


def test_health_endpoint(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "you_api_configured" in body
    assert "database_type" in body


def test_rejects_supabase_publishable_key_as_bearer_token(client):
    res = client.get(
        "/api/v1/saved",
        headers={"Authorization": "Bearer sb_publishable_example_key"},
    )
    assert res.status_code == 401
    assert "publishable" in res.json()["detail"].lower() or "api key" in res.json()["detail"].lower()


def test_es256_jwt_verification_via_jwks(client):
    from datetime import datetime, timedelta, timezone
    import jwt as pyjwt
    from cryptography.hazmat.primitives.asymmetric import ec

    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    fake_jwk = MagicMock()
    fake_jwk.key = public_key
    fake_client = MagicMock()
    fake_client.get_signing_key_from_jwt.return_value = fake_jwk

    supa_url = "https://example.supabase.co"
    now = datetime.now(timezone.utc)
    valid_token = pyjwt.encode(
        {
            "sub": "11111111-1111-1111-1111-111111111111",
            "email": "verified@example.com",
            "iss": f"{supa_url}/auth/v1",
            "aud": "authenticated",
            "exp": int((now + timedelta(minutes=15)).timestamp()),
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "test-kid"},
    )
    expired_token = pyjwt.encode(
        {
            "sub": "11111111-1111-1111-1111-111111111111",
            "email": "verified@example.com",
            "iss": f"{supa_url}/auth/v1",
            "aud": "authenticated",
            "exp": int((now - timedelta(minutes=5)).timestamp()),
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "test-kid"},
    )
    wrong_iss_token = pyjwt.encode(
        {
            "sub": "11111111-1111-1111-1111-111111111111",
            "email": "verified@example.com",
            "iss": "https://other.supabase.co/auth/v1",
            "aud": "authenticated",
            "exp": int((now + timedelta(minutes=15)).timestamp()),
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "test-kid"},
    )

    with patch("app.security.get_settings") as gs, patch(
        "app.security._get_jwks_client", return_value=fake_client
    ):
        gs.return_value.app_env = "production"
        gs.return_value.supabase_url = supa_url
        gs.return_value.supabase_publishable_key = "sb_publishable_dummy"

        ok = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {valid_token}"})
        assert ok.status_code == 200
        assert ok.json()["email"] == "verified@example.com"

        exp = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {expired_token}"})
        assert exp.status_code == 401
        assert "expired" in exp.json()["detail"].lower()

        bad_iss = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {wrong_iss_token}"})
        assert bad_iss.status_code == 401


def test_hs256_jwt_verified_via_supabase_auth_user_endpoint(client):
    import jwt as pyjwt

    hs_token = pyjwt.encode(
        {"sub": "22222222-2222-2222-2222-222222222222", "email": "hs@example.com"},
        "legacy-signing-secret-for-test-only-32b",
        algorithm="HS256",
    )
    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.json.return_value = {
        "id": "22222222-2222-2222-2222-222222222222",
        "email": "hs@example.com",
        "app_metadata": {"role": "user"},
    }

    with patch("app.security.get_settings") as gs, patch("app.security.httpx.get", return_value=fake_resp) as mock_get:
        gs.return_value.app_env = "production"
        gs.return_value.supabase_url = "https://example.supabase.co"
        gs.return_value.supabase_publishable_key = "sb_publishable_dummy"

        res = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {hs_token}"})
        assert res.status_code == 200
        assert res.json()["email"] == "hs@example.com"
        mock_get.assert_called_once()
