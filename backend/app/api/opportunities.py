"""Opportunities, Search, Discovery, and Stats routes."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Optional

from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database.session import get_db
from app.models import (
    Category,
    DiscoveryJob,
    ExtractedContent,
    OpportunityScore,
    Problem,
    ProblemSource,
    Source,
)
from app.schemas import (
    CategoryOut,
    CompetitorOut,
    DiagnosticsStatusOut,
    DiscoveryJobOut,
    DiscoveryRunRequest,
    ExtractRequest,
    ExtractResponse,
    OpportunityDetailOut,
    PaginatedOpportunitiesOut,
    PlatformStatsOut,
    SearchPipelineRequest,
    SearchPipelineResponse,
    SearchProblemsRequest,
    SearchProblemsResponse,
    SourceOut,
)
from app.security import AuthUser, get_optional_user, validate_safe_external_url
from app.services.classification_service import normalize_category_slug
from app.services.diagnostics_service import get_current_diagnostics_status, run_connection_diagnostics
from app.services.discovery_service import run_discovery_job, run_search_pipeline
from app.services.opportunity_scoring import compute_and_save_score
from app.services.you_extract import extract_url
from app.services.you_search import YouAPIError, classify_source_type
from app.api.serializers import get_saved_problem_ids, serialize_card, serialize_detail

router = APIRouter(tags=["Opportunities & Discovery"])


def _problem_loader():
    return [
        selectinload(Problem.score),
        selectinload(Problem.competitors),
        selectinload(Problem.source_links)
        .selectinload(ProblemSource.source)
        .selectinload(Source.extracted),
        selectinload(Problem.analysis),
    ]


def _can_view_problem(problem: Problem, user: Optional[AuthUser]) -> bool:
    if problem.visibility == "public":
        return True
    if user is None:
        return False
    return user.role == "admin" or problem.owner_id == user.id


@router.get("/stats", response_model=PlatformStatsOut)
def get_platform_stats(db: Session = Depends(get_db)):
    settings = get_settings()
    cats = db.scalars(select(Category).order_by(Category.display_order)).all()
    counts_rows = db.execute(
        select(Problem.category_slug, func.count(Problem.id))
        .where(Problem.visibility == "public")
        .group_by(Problem.category_slug)
    ).all()
    count_map = {slug: cnt for slug, cnt in counts_rows}

    total = db.scalar(select(func.count(Problem.id)).where(Problem.visibility == "public")) or 0
    demo_cnt = db.scalar(
        select(func.count(Problem.id)).where(Problem.visibility == "public", Problem.is_demo.is_(True))
    ) or 0
    live_cnt = max(0, total - demo_cnt)
    validated_cnt = db.scalar(
        select(func.count(Problem.id)).where(
            Problem.visibility == "public", Problem.validation_status == "validated"
        )
    ) or 0
    last_job_time = db.scalar(
        select(func.max(DiscoveryJob.completed_at)).where(DiscoveryJob.status == "completed")
    )

    if live_cnt > 0 and demo_cnt > 0:
        data_mode = "mixed"
    elif demo_cnt > 0:
        data_mode = "demo"
    else:
        data_mode = "live"

    return PlatformStatsOut(
        total_opportunities=total,
        live_opportunities=live_cnt,
        demo_opportunities=demo_cnt,
        validated_opportunities=validated_cnt,
        categories=[
            CategoryOut(
                slug=c.slug,
                name=c.name,
                subtitle=c.subtitle,
                description=c.description,
                is_primary_hub=c.is_primary_hub,
                display_order=c.display_order,
                opportunity_count=count_map.get(c.slug, 0),
            )
            for c in cats
        ],
        you_api_configured=settings.has_you_api_key,
        supabase_configured=settings.has_supabase,
        database_type="postgresql" if settings.is_postgres else "sqlite",
        data_mode=data_mode,
        last_discovery_at=last_job_time,
    )


@router.get("/opportunities", response_model=PaginatedOpportunitiesOut)
def list_opportunities(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    recency: Optional[str] = Query(default=None),  # 24h | 7d | 30d
    priority: Optional[str] = Query(default=None),
    difficulty: Optional[str] = Query(default=None),
    demand: Optional[str] = Query(default=None),
    sort: str = Query(default="relevant"),  # relevant | latest | priority | easy
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    stmt = select(Problem).options(*_problem_loader())

    if user and user.role == "admin":
        pass
    elif user:
        stmt = stmt.where(or_(Problem.visibility == "public", Problem.owner_id == user.id))
    else:
        stmt = stmt.where(Problem.visibility == "public")

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Problem.title.ilike(pattern),
                Problem.summary.ilike(pattern),
                Problem.description.ilike(pattern),
                Problem.category_label.ilike(pattern),
            )
        )

    if category and category.lower() != "all":
        slug = normalize_category_slug(category)
        stmt = stmt.where(Problem.category_slug == slug)

    if recency:
        now = datetime.now(timezone.utc)
        deltas = {"24h": timedelta(hours=24), "7d": timedelta(days=7), "30d": timedelta(days=30)}
        delta = deltas.get(recency.lower())
        if delta:
            stmt = stmt.where(Problem.discovered_at >= now - delta)

    if priority and priority.lower() != "all":
        stmt = stmt.where(func.lower(Problem.priority) == priority.strip().lower())

    if difficulty and difficulty.lower() != "all":
        stmt = stmt.where(func.lower(Problem.difficulty) == difficulty.strip().lower())

    if demand and demand.lower() != "all":
        stmt = stmt.where(func.lower(Problem.demand_level) == demand.strip().lower())

    all_matching = db.scalars(stmt).all()

    # In-memory deterministic sorting across joined score attributes (keeps SQLite & Postgres identical)
    priority_rank = {"High": 3, "Medium": 2, "Low": 1}
    difficulty_rank = {"Easy": 3, "Moderate": 2, "Hard": 1}
    if sort == "latest":
        all_matching.sort(key=lambda p: p.discovered_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    elif sort == "priority":
        all_matching.sort(
            key=lambda p: (priority_rank.get(p.priority, 0), p.score.total_score if p.score else 0),
            reverse=True,
        )
    elif sort == "easy":
        all_matching.sort(
            key=lambda p: (difficulty_rank.get(p.difficulty, 0), p.score.total_score if p.score else 0),
            reverse=True,
        )
    else:
        all_matching.sort(
            key=lambda p: (p.score.total_score if p.score else 0, p.discovered_at or datetime.min.replace(tzinfo=timezone.utc)),
            reverse=True,
        )

    total = len(all_matching)
    total_pages = max(1, math.ceil(total / page_size))
    start = (page - 1) * page_size
    page_items = all_matching[start : start + page_size]

    saved_ids = get_saved_problem_ids(db, user.id if user else None)
    includes_demo = any(p.is_demo for p in all_matching)
    includes_live = any(not p.is_demo for p in all_matching)
    if includes_live and includes_demo:
        data_mode = "mixed"
    elif includes_demo:
        data_mode = "demo"
    else:
        data_mode = "live"

    last_updated = max((p.discovered_at for p in all_matching if p.discovered_at), default=None)

    return PaginatedOpportunitiesOut(
        items=[serialize_card(p, saved_ids) for p in page_items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        last_updated_at=last_updated,
        includes_demo_data=includes_demo,
        data_mode=data_mode,
    )


@router.get("/opportunities/{problem_id}", response_model=OpportunityDetailOut)
def get_opportunity_detail(
    problem_id: str,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    prob = db.scalar(select(Problem).options(*_problem_loader()).where(Problem.id == problem_id))
    if not prob:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")
    if not _can_view_problem(prob, user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this private problem.")
    saved_ids = get_saved_problem_ids(db, user.id if user else None)
    return serialize_detail(prob, saved_ids)


@router.get("/opportunities/{problem_id}/sources", response_model=list[SourceOut])
def get_opportunity_sources(
    problem_id: str,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    prob = db.scalar(select(Problem).options(*_problem_loader()).where(Problem.id == problem_id))
    if not prob or not _can_view_problem(prob, user):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")
    return serialize_detail(prob).sources


@router.get("/opportunities/{problem_id}/competitors", response_model=list[CompetitorOut])
def get_opportunity_competitors(
    problem_id: str,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    prob = db.scalar(select(Problem).options(*_problem_loader()).where(Problem.id == problem_id))
    if not prob or not _can_view_problem(prob, user):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")
    return [CompetitorOut.model_validate(c) for c in prob.competitors]


@router.post("/search-problems", response_model=SearchProblemsResponse)
async def search_problems(
    payload: SearchProblemsRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    settings = get_settings()
    pattern = f"%{payload.query.strip()}%"
    stmt = select(Problem).options(*_problem_loader()).where(Problem.visibility == "public")
    if payload.category and payload.category.lower() != "all":
        stmt = stmt.where(Problem.category_slug == normalize_category_slug(payload.category))
    stmt = stmt.where(
        or_(
            Problem.title.ilike(pattern),
            Problem.summary.ilike(pattern),
            Problem.description.ilike(pattern),
            Problem.category_label.ilike(pattern),
        )
    )
    stored = db.scalars(stmt).all()

    new_discovered = 0
    used_live = False
    msg = f"Found {len(stored)} stored matching opportunity(ies)."

    if payload.include_live_discovery:
        if settings.has_you_api_key:
            job = await run_discovery_job(
                db,
                category_slug=payload.category,
                trigger_type="search",
                custom_query=payload.query,
            )
            used_live = job.status == "completed"
            new_discovered = job.opportunities_created
            if job.status == "completed":
                stored = db.scalars(stmt).all()
                msg = f"Found {len(stored)} opportunity(ies) ({new_discovered} newly discovered via You.com Search)."
            else:
                msg = f"Showing {len(stored)} stored result(s). Live discovery note: {job.error_message}"
        else:
            msg = f"Showing {len(stored)} stored result(s). Configure YDC_API_KEY in backend/.env to enable live You.com discovery."

    saved_ids = get_saved_problem_ids(db, user.id if user else None)
    return SearchProblemsResponse(
        query=payload.query,
        total_stored=len(stored),
        new_discovered=new_discovered,
        used_live_api=used_live,
        message=msg,
        items=[serialize_card(p, saved_ids) for p in stored[:24]],
    )


@router.post("/discovery/run", response_model=DiscoveryJobOut)
async def trigger_discovery(
    payload: DiscoveryRunRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    """Simple manual discovery trigger.

    Note: Open in local development mode for the hackathon prototype.
    In non-development environments, admin authentication is required.
    """
    settings = get_settings()
    if settings.app_env != "development" and (user is None or user.role != "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required outside development mode.",
        )

    job = await run_discovery_job(
        db,
        category_slug=payload.category_slug,
        trigger_type="manual",
        max_queries=payload.max_queries,
        custom_query=payload.custom_query,
    )
    return DiscoveryJobOut.model_validate(job)


@router.post("/extract", response_model=ExtractResponse)
async def extract_source_content(
    payload: ExtractRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    """Retrieve clean text from a public URL using You.com Extract API.

    Retrieved content is stored strictly as untrusted text data and is never executed.
    """
    try:
        safe_url = validate_safe_external_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    target_problem: Optional[Problem] = None
    if payload.problem_id:
        target_problem = db.scalar(
            select(Problem).options(*_problem_loader()).where(Problem.id == payload.problem_id)
        )
        if not target_problem:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")
        if not _can_view_problem(target_problem, user):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this problem.")

    try:
        extracted = await extract_url(safe_url, db=db, timeout=payload.timeout)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except YouAPIError as exc:
        raise HTTPException(status_code=exc.status_code or 502, detail=str(exc))

    full_markdown = (extracted.markdown or "").strip()
    excerpt_text = full_markdown[:1500]
    src_type, _ = classify_source_type(extracted.url)
    domain = (urlparse(extracted.url).hostname or "").lower().removeprefix("www.")
    now = datetime.now(timezone.utc)

    # Save or update Source record so extracted content persists
    src = db.scalar(select(Source).where(Source.url == extracted.url))
    if src is None:
        src = Source(
            url=extracted.url,
            canonical_domain=domain,
            title=(extracted.title or domain or "Extracted Source")[:300],
            source_type=src_type,
            retrieved_at=now,
            excerpt=excerpt_text or None,
            is_direct_quote=True,
            verification_status="verified",
            is_demo=False,
        )
        db.add(src)
        db.flush()
    else:
        src.retrieved_at = now
        if extracted.title:
            src.title = extracted.title[:300]
        if excerpt_text:
            src.excerpt = excerpt_text
            src.is_direct_quote = True
            src.verification_status = "verified"

    # Explicitly persist full extracted markdown into extracted_contents table
    ext_row = db.scalar(select(ExtractedContent).where(ExtractedContent.source_id == src.id))
    if ext_row is None:
        ext_row = ExtractedContent(
            source_id=src.id,
            extraction_source=extracted.extraction_source,
            markdown_content=full_markdown or None,
            content_hash=extracted.content_hash,
            extracted_at=now,
        )
        db.add(ext_row)
    else:
        ext_row.extraction_source = extracted.extraction_source
        ext_row.markdown_content = full_markdown or ext_row.markdown_content
        ext_row.content_hash = extracted.content_hash
        ext_row.extracted_at = now

    link_relevance = 0.82
    if target_problem is not None:
        existing_link = db.scalar(
            select(ProblemSource).where(
                ProblemSource.problem_id == target_problem.id,
                ProblemSource.source_id == src.id,
            )
        )
        if existing_link is None:
            db.add(
                ProblemSource(
                    problem_id=target_problem.id,
                    source_id=src.id,
                    relevance_score=link_relevance,
                    is_independent=True,
                    supporting_excerpt=excerpt_text[:600] if excerpt_text else None,
                )
            )
        else:
            link_relevance = existing_link.relevance_score
            if excerpt_text:
                existing_link.supporting_excerpt = excerpt_text[:600]
        db.flush()
        db.refresh(target_problem)
        compute_and_save_score(db, target_problem)

    db.commit()
    db.refresh(src)
    db.refresh(ext_row)

    saved_source_out = SourceOut(
        id=src.id,
        url=src.url,
        canonical_domain=src.canonical_domain,
        title=src.title,
        source_type=src.source_type,
        author_handle=src.author_handle,
        published_at=src.published_at,
        retrieved_at=src.retrieved_at,
        excerpt=src.excerpt,
        extracted_content=ext_row.markdown_content,
        markdown_content=ext_row.markdown_content,
        extraction_source=ext_row.extraction_source,
        extracted_at=ext_row.extracted_at,
        is_direct_quote=src.is_direct_quote,
        verification_status=src.verification_status,
        is_demo=src.is_demo,
        relevance_score=link_relevance,
        is_independent=True,
    )

    return ExtractResponse(
        url=extracted.url,
        title=extracted.title or domain,
        extraction_source=extracted.extraction_source,
        site_name=extracted.site_name,
        excerpt=excerpt_text,
        extracted_content=ext_row.markdown_content,
        markdown_content=ext_row.markdown_content,
        content_hash=extracted.content_hash,
        saved_source_id=src.id,
        source=saved_source_out,
        used_live_api=True,
        message="Source content extracted via You.com Extract and saved to database.",
    )


@router.post("/pipeline/search", response_model=SearchPipelineResponse)
async def search_extract_research_pipeline(
    payload: SearchPipelineRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    """Complete live workflow: Search -> Extract -> Research -> Save in SQLite."""
    outcome = await run_search_pipeline(
        db,
        query=payload.query,
        category_slug=payload.category,
        max_extract_urls=payload.max_extract_urls,
        run_research=payload.run_research,
    )

    items = []
    if outcome["saved_problem_ids"]:
        probs = db.scalars(
            select(Problem).options(*_problem_loader()).where(Problem.id.in_(outcome["saved_problem_ids"]))
        ).all()
        saved_ids = get_saved_problem_ids(db, user.id if user else None)
        items = [serialize_card(p, saved_ids) for p in probs]

    return SearchPipelineResponse(
        query=outcome["query"],
        status=outcome["status"],
        search_status=outcome["search_status"],
        extract_status=outcome["extract_status"],
        research_status=outcome["research_status"],
        search_results_count=outcome["search_results_count"],
        extracted_count=outcome["extracted_count"],
        research_sources_count=outcome["research_sources_count"],
        competitors_count=outcome["competitors_count"],
        created_opportunity_id=outcome["created_opportunity_id"],
        error_category=outcome["error_category"],
        errors=outcome["errors"],
        message=outcome["message"],
        items=items,
    )


@router.get("/diagnostics/status", response_model=DiagnosticsStatusOut)
def diagnostics_status(db: Session = Depends(get_db)):
    """Development-only API connection status (never exposes YDC_API_KEY)."""
    settings = get_settings()
    if settings.app_env != "development":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Diagnostics are development-only.")
    return DiagnosticsStatusOut(**get_current_diagnostics_status(db))


@router.post("/diagnostics/test-connections", response_model=DiagnosticsStatusOut)
async def diagnostics_test(db: Session = Depends(get_db)):
    """Actively test You.com Search, Extract, Research, and SQLite individually."""
    settings = get_settings()
    if settings.app_env != "development":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Diagnostics are development-only.")
    return DiagnosticsStatusOut(**(await run_connection_diagnostics(db)))


@router.get("/discovery/jobs", response_model=list[DiscoveryJobOut])
def list_discovery_jobs(db: Session = Depends(get_db)):
    jobs = db.scalars(select(DiscoveryJob).order_by(desc(DiscoveryJob.created_at)).limit(30)).all()
    return [DiscoveryJobOut.model_validate(j) for j in jobs]


@router.get("/discovery/jobs/{job_id}", response_model=DiscoveryJobOut)
def get_discovery_job(job_id: str, db: Session = Depends(get_db)):
    job = db.get(DiscoveryJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Discovery job not found.")
    return DiscoveryJobOut.model_validate(job)
