"""User-submitted problems, AI research trigger, and solution proposal foundation."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, status

logger = logging.getLogger(__name__)
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.serializers import get_saved_problem_ids, serialize_card, serialize_detail
from app.config import get_settings
from app.database.session import get_db
from app.models import (
    AuditLog,
    Competitor,
    OpportunityAnalysis,
    Problem,
    ProblemSource,
    ResearchHistory,
    SolutionProposal,
    Source,
)
from app.schemas import (
    AnalysisOut,
    OpportunityCardOut,
    OpportunityDetailOut,
    ProblemCreateRequest,
    ProblemUpdateRequest,
    ProposalCreateRequest,
    ProposalOut,
    ProposalStatusUpdateRequest,
)
from app.security import AuthUser, get_current_user, sanitize_text_for_ai, validate_safe_external_url
from app.services.classification_service import CATEGORY_META, normalize_category_slug, pick_thumbnail
from app.services.deduplication_service import normalize_title
from app.services.opportunity_scoring import compute_and_save_score
from app.services.you_search import YouAPIError
from app.services.you_research import run_opportunity_research

router = APIRouter(tags=["Problems & Analysis"])


def _load_problem(db: Session, problem_id: str) -> Problem | None:
    return db.scalar(
        select(Problem)
        .options(
            selectinload(Problem.score),
            selectinload(Problem.competitors),
            selectinload(Problem.source_links).selectinload(ProblemSource.source),
            selectinload(Problem.analysis),
        )
        .where(Problem.id == problem_id)
    )


@router.post("/problems", response_model=OpportunityDetailOut, status_code=status.HTTP_201_CREATED)
def create_problem(
    payload: ProblemCreateRequest,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    cat_slug = normalize_category_slug(payload.category_slug)
    cat_label = CATEGORY_META[cat_slug]["name"]

    # Validate optional source URLs safely (blocks SSRF/localhost)
    valid_urls: list[str] = []
    for raw in payload.source_urls:
        raw = raw.strip()
        if not raw:
            continue
        try:
            valid_urls.append(validate_safe_external_url(raw))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid source URL '{raw}': {exc}")

    prob = Problem(
        owner_id=user.id,
        title=payload.title.strip(),
        normalized_title=normalize_title(payload.title),
        summary=payload.description.strip()[:360],
        description=payload.description.strip(),
        category_slug=cat_slug,
        category_label=cat_label,
        origin_type="user_submitted",
        visibility=payload.visibility,
        is_demo=False,
        research_consent_given=payload.research_consent_given,
        priority=payload.priority,
        difficulty=payload.difficulty,
        demand_level="Moderate",
        pain_level=payload.priority,
        validation_status="user_submitted",
        affected_users=payload.affected_users.strip() if payload.affected_users else None,
        target_location=payload.target_location.strip() if payload.target_location else None,
        primary_source_name="User Submission",
        primary_source_type="user_submission",
        primary_source_url=valid_urls[0] if valid_urls else None,
        thumbnail_key=pick_thumbnail(cat_slug, payload.title),
        tags=[cat_label, "User Submitted"],
        required_skills=["Fullstack"],
        suggested_tech=["Next.js", "Python", "FastAPI", "PostgreSQL"],
        estimated_budget_min=500,
        estimated_budget_max=3000,
    )
    db.add(prob)
    db.flush()

    for u in valid_urls:
        existing_src = db.scalar(select(Source).where(Source.url == u))
        if existing_src is None:
            existing_src = Source(
                url=u,
                canonical_domain=(urlparse(u).hostname or "").lower().removeprefix("www."),
                title=f"User-provided reference ({urlparse(u).hostname})",
                source_type="user_submission",
                verification_status="unverified",
                is_direct_quote=False,
                is_demo=False,
            )
            db.add(existing_src)
            db.flush()
        db.add(
            ProblemSource(
                problem_id=prob.id,
                source_id=existing_src.id,
                relevance_score=0.75,
                is_independent=True,
            )
        )

    db.add(
        AuditLog(
            actor_id=user.id,
            action="problem.created",
            resource_type="problem",
            resource_id=prob.id,
            details={"visibility": prob.visibility, "consent": prob.research_consent_given},
        )
    )
    db.flush()
    db.refresh(prob)
    compute_and_save_score(db, prob)
    db.commit()

    full = _load_problem(db, prob.id)
    assert full is not None
    return serialize_detail(full)


@router.get("/problems", response_model=list[OpportunityCardOut])
def list_my_problems(
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    stmt = (
        select(Problem)
        .options(
            selectinload(Problem.score),
            selectinload(Problem.competitors),
            selectinload(Problem.source_links),
        )
        .where(Problem.owner_id == user.id)
        .order_by(desc(Problem.created_at))
    )
    rows = db.scalars(stmt).all()
    saved = get_saved_problem_ids(db, user.id)
    return [serialize_card(p, saved) for p in rows]


@router.get("/problems/{problem_id}", response_model=OpportunityDetailOut)
def get_problem(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = _load_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found.")
    if prob.visibility == "private" and prob.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized to view this private problem.")
    return serialize_detail(prob, get_saved_problem_ids(db, user.id))


@router.patch("/problems/{problem_id}", response_model=OpportunityDetailOut)
def update_problem(
    problem_id: str,
    payload: ProblemUpdateRequest,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = _load_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found.")
    if prob.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="You can only edit your own submissions.")
    if payload.title is not None:
        prob.title = payload.title.strip()
        prob.normalized_title = normalize_title(prob.title)
    if payload.description is not None:
        prob.description = payload.description.strip()
        prob.summary = payload.description.strip()[:360]
    if payload.category_slug is not None:
        slug = normalize_category_slug(payload.category_slug)
        prob.category_slug = slug
        prob.category_label = CATEGORY_META[slug]["name"]
    if payload.priority is not None:
        prob.priority = payload.priority
        prob.pain_level = payload.priority
    if payload.difficulty is not None:
        prob.difficulty = payload.difficulty
    if payload.affected_users is not None:
        prob.affected_users = payload.affected_users.strip()
    if payload.target_location is not None:
        prob.target_location = payload.target_location.strip()
    if payload.visibility is not None:
        prob.visibility = payload.visibility

    compute_and_save_score(db, prob)
    db.commit()
    db.refresh(prob)
    return serialize_detail(prob, get_saved_problem_ids(db, user.id))


@router.delete("/problems/{problem_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_problem(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = db.get(Problem, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found.")
    if prob.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="You can only delete your own submissions.")
    db.delete(prob)
    db.commit()


# ---------------------------------------------------------------------------
# Analysis / Deep Research (You.com Research API)
# ---------------------------------------------------------------------------
async def _execute_research(db: Session, prob: Problem, requested_by: str | None = None) -> OpportunityAnalysis:
    settings = get_settings()
    if prob.visibility == "private" and not prob.research_consent_given:
        raise HTTPException(
            status_code=400,
            detail="Explicit user consent is required before sending a private problem description to You.com Research.",
        )

    analysis = prob.analysis
    if analysis is None:
        analysis = OpportunityAnalysis(problem_id=prob.id, status="pending")
        db.add(analysis)
        db.flush()

    if not settings.has_you_api_key:
        if prob.is_demo and analysis.executive_summary:
            return analysis
        raise HTTPException(
            status_code=503,
            detail="YDC_API_KEY is not configured in backend/.env. Add your You.com API key with Research permissions to run deep research.",
        )

    analysis.status = "researching"
    db.commit()

    sanitized_desc = sanitize_text_for_ai(prob.description or prob.summary)
    prompt = (
        f"Problem title: {prob.title}\n"
        f"Category: {prob.category_label}\n"
        f"Affected users: {prob.affected_users or 'Not specified'}\n"
        f"Location/market: {prob.target_location or 'Not specified'}\n"
        f"Description: {sanitized_desc}\n\n"
        "Analyze real-world evidence, existing competitors and their evidence-backed limitations, "
        "underserved market gaps, and a realistic MVP recommendation."
    )

    try:
        structured, citations = await run_opportunity_research(prompt, db=db, effort="standard")
        analysis.status = "completed"
        analysis.is_demo = False
        analysis.is_ai_generated = True
        analysis.research_provider = "you_research"
        analysis.executive_summary = structured.executive_summary
        analysis.key_takeaways = structured.key_takeaways
        analysis.pain_points = structured.pain_points
        analysis.causes = structured.causes
        analysis.demand_signals = structured.demand_signals
        analysis.willingness_to_pay_notes = structured.willingness_to_pay_notes
        analysis.tam_verified = structured.tam_verified and bool(structured.tam_estimate_label)
        analysis.tam_estimate_label = structured.tam_estimate_label if analysis.tam_verified else None
        analysis.tam_methodology = structured.tam_methodology if analysis.tam_verified else None
        analysis.evidence_backed_gaps = structured.evidence_backed_gaps
        analysis.hypotheses = structured.hypotheses
        analysis.mvp_concept = structured.mvp_concept
        analysis.mvp_core_features = structured.mvp_core_features
        analysis.mvp_suggested_tech = structured.mvp_suggested_tech
        analysis.mvp_schedule = structured.mvp_schedule
        analysis.mvp_risks = structured.mvp_risks
        analysis.citations = citations
        analysis.evidence_summary = f"Backed by {len(citations)} citation(s) retrieved from You.com Research API."
        analysis.researched_at = datetime.now(timezone.utc)

        # Persist verified citations as Source records
        for c in citations[:12]:
            url = (c.get("url") or "").strip()
            if not url:
                continue
            src = db.scalar(select(Source).where(Source.url == url))
            passages = c.get("passages") or []
            excerpt = passages[0][:800] if passages else None
            c_title = (c.get("title") or "").strip()
            if src is None:
                src = Source(
                    url=url,
                    canonical_domain=(urlparse(url).hostname or "").lower().removeprefix("www."),
                    title=(c_title or urlparse(url).hostname or url)[:300],
                    source_type="research",
                    excerpt=excerpt,
                    is_direct_quote=bool(excerpt),
                    verification_status="verified",
                    is_demo=False,
                )
                db.add(src)
                db.flush()
            existing_link = db.scalar(
                select(ProblemSource).where(
                    ProblemSource.problem_id == prob.id, ProblemSource.source_id == src.id
                )
            )
            if not existing_link:
                db.add(
                    ProblemSource(
                        problem_id=prob.id,
                        source_id=src.id,
                        relevance_score=0.85,
                        is_independent=True,
                        supporting_excerpt=excerpt,
                    )
                )

        # Replace prior researched/demo competitors cleanly to avoid duplicates on re-run
        for old_c in list(prob.competitors):
            if old_c.is_demo or old_c.action_status == "Researched":
                db.delete(old_c)
        for comp in structured.competitors[:8]:
            db.add(
                Competitor(
                    problem_id=prob.id,
                    name=comp.name,
                    website=comp.website,
                    target_users=comp.target_users,
                    strengths=comp.strengths,
                    limitations=comp.limitations,
                    pricing_verified=comp.pricing_verified,
                    pricing_summary=comp.pricing_summary if comp.pricing_verified else None,
                    action_status="Researched",
                    is_demo=False,
                )
            )

        prob.validation_status = "validated" if citations else "preliminary"
        prob.is_demo = False if citations else prob.is_demo
        db.add(
            ResearchHistory(
                problem_id=prob.id,
                requested_by=requested_by,
                provider="you_research",
                effort="standard",
                status="completed",
                sources_count=len(citations),
            )
        )
        db.flush()
        db.refresh(prob)
        compute_and_save_score(db, prob)
        db.commit()
        db.refresh(analysis)
        db.refresh(prob)
        return analysis
    except YouAPIError as exc:
        logger.warning("Research failed for problem %s: HTTP %s (%s)", prob.id, exc.status_code, exc.error_category)
        analysis.status = "failed"
        db.add(
            ResearchHistory(
                problem_id=prob.id,
                requested_by=requested_by,
                provider="you_research",
                effort="standard",
                status="failed",
                error_message=str(exc),
            )
        )
        db.commit()
        raise HTTPException(status_code=exc.status_code or 502, detail=str(exc))
    except Exception as exc:
        logger.exception("Unexpected error during AI research for problem %s", prob.id)
        db.rollback()
        failed_analysis = db.scalar(select(OpportunityAnalysis).where(OpportunityAnalysis.problem_id == prob.id))
        if failed_analysis is not None:
            failed_analysis.status = "failed"
            db.commit()
        raise HTTPException(
            status_code=500,
            detail="AI research failed while processing the response. Check backend logs for details.",
        )


@router.post("/problems/{problem_id}/research", response_model=AnalysisOut)
async def research_problem(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = _load_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found.")
    if prob.visibility == "private" and prob.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized.")
    analysis = await _execute_research(db, prob, requested_by=user.id)
    return AnalysisOut.model_validate(analysis)


@router.get("/analysis/{problem_id}", response_model=AnalysisOut)
def get_analysis(problem_id: str, db: Session = Depends(get_db)):
    prob = _load_problem(db, problem_id)
    if not prob or prob.visibility != "public":
        raise HTTPException(status_code=404, detail="Analysis not found.")
    if not prob.analysis:
        raise HTTPException(status_code=404, detail="Analysis has not been generated yet.")
    return AnalysisOut.model_validate(prob.analysis)


@router.post("/analysis/{problem_id}", response_model=AnalysisOut)
@router.post("/analysis/{problem_id}/refresh", response_model=AnalysisOut)
async def run_or_refresh_analysis(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = _load_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    if prob.visibility == "private" and prob.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized.")
    analysis = await _execute_research(db, prob, requested_by=user.id)
    return AnalysisOut.model_validate(analysis)


# ---------------------------------------------------------------------------
# Solution Proposals (Backend foundation — NO Marketplace page in UI)
# ---------------------------------------------------------------------------
@router.post("/problems/{problem_id}/proposals", response_model=ProposalOut, status_code=201)
def create_proposal(
    problem_id: str,
    payload: ProposalCreateRequest,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = db.get(Problem, problem_id)
    if not prob or (prob.visibility == "private" and prob.owner_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=404, detail="Problem not found.")
    prop = SolutionProposal(
        problem_id=problem_id,
        proposer_id=user.id,
        title=payload.title.strip(),
        approach=payload.approach.strip(),
        estimated_timeline=payload.estimated_timeline,
        tech_stack=payload.tech_stack,
        status="submitted",
    )
    db.add(prop)
    db.commit()
    db.refresh(prop)
    return ProposalOut.model_validate(prop)


@router.get("/problems/{problem_id}/proposals", response_model=list[ProposalOut])
def list_problem_proposals(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = db.get(Problem, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Problem not found.")
    stmt = select(SolutionProposal).where(SolutionProposal.problem_id == problem_id)
    if prob.owner_id != user.id and user.role != "admin":
        stmt = stmt.where(SolutionProposal.proposer_id == user.id)
    rows = db.scalars(stmt.order_by(desc(SolutionProposal.created_at))).all()
    return [ProposalOut.model_validate(r) for r in rows]


@router.get("/my-proposals", response_model=list[ProposalOut])
def my_proposals(db: Session = Depends(get_db), user: AuthUser = Depends(get_current_user)):
    rows = db.scalars(
        select(SolutionProposal)
        .where(SolutionProposal.proposer_id == user.id)
        .order_by(desc(SolutionProposal.created_at))
    ).all()
    return [ProposalOut.model_validate(r) for r in rows]


@router.patch("/proposals/{proposal_id}/status", response_model=ProposalOut)
def update_proposal_status(
    proposal_id: str,
    payload: ProposalStatusUpdateRequest,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prop = db.get(SolutionProposal, proposal_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    prob = db.get(Problem, prop.problem_id)
    if user.role != "admin" and (prob is None or prob.owner_id != user.id):
        raise HTTPException(status_code=403, detail="Only the problem owner or admin can update proposal status.")
    prop.status = payload.status
    db.commit()
    db.refresh(prop)
    return ProposalOut.model_validate(prop)
