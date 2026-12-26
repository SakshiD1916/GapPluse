"""Profile, Preferences, Recommendations, Compare, Saved, Reports, and Admin routes."""

from __future__ import annotations

import logging
import os
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status

logger = logging.getLogger(__name__)
from fastapi.responses import FileResponse
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session, selectinload

from app.api.serializers import get_saved_problem_ids, serialize_card, serialize_detail
from app.database.session import get_db
from app.models import (
    ApiUsageLog,
    DiscoveryJob,
    Notification,
    Problem,
    ProblemSource,
    Profile,
    Report,
    SavedOpportunity,
    UserPreference,
)
from app.schemas import (
    CompareItemOut,
    CompareRequest,
    CompareResponse,
    OpportunityCardOut,
    PreferencesOut,
    PreferencesUpdateRequest,
    ProfileOut,
    ProfileUpdateRequest,
    RecommendationItemOut,
    RecommendationsResponse,
    ReportOut,
)
from app.security import AuthUser, get_current_user, get_optional_user, require_admin
from app.services.matching_service import score_match
from app.services.pdf_generator import generate_opportunity_pdf

router = APIRouter(tags=["Workspace & Reports"])


def _get_or_create_prefs(db: Session, user_id: str) -> UserPreference:
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
    if prefs is None:
        profile = db.get(Profile, user_id)
        prefs = UserPreference(
            user_id=user_id,
            interests=profile.interests if profile and profile.interests else ["EdTech", "HealthTech", "SaaS"],
            skills=profile.skills if profile and profile.skills else ["Fullstack", "AI / ML"],
            preferred_technologies=["Python", "React", "TypeScript", "Next.js", "FastAPI"],
            budget_min=500,
            budget_max=5000,
            currency="USD",
        )
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


# ---------------------------------------------------------------------------
# Profile & Preferences
# ---------------------------------------------------------------------------
@router.get("/profile", response_model=ProfileOut)
def get_profile(db: Session = Depends(get_db), user: AuthUser = Depends(get_current_user)):
    profile = db.get(Profile, user.id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return ProfileOut.model_validate(profile)


@router.patch("/profile", response_model=ProfileOut)
def update_profile(
    payload: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    profile = db.get(Profile, user.id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found.")
    if payload.full_name is not None:
        profile.full_name = payload.full_name.strip()
    if payload.bio is not None:
        profile.bio = payload.bio.strip()
    if payload.interests is not None:
        profile.interests = [i.strip() for i in payload.interests if i.strip()]
    if payload.skills is not None:
        profile.skills = [s.strip() for s in payload.skills if s.strip()]
    db.commit()
    db.refresh(profile)
    return ProfileOut.model_validate(profile)


@router.get("/preferences", response_model=PreferencesOut)
def get_preferences(db: Session = Depends(get_db), user: AuthUser = Depends(get_current_user)):
    prefs = _get_or_create_prefs(db, user.id)
    return PreferencesOut(
        interests=prefs.interests or [],
        skills=prefs.skills or [],
        preferred_technologies=prefs.preferred_technologies or [],
        budget_min=prefs.budget_min,
        budget_max=prefs.budget_max,
        currency=prefs.currency,
        preferred_country=prefs.preferred_country,
    )


@router.put("/preferences", response_model=PreferencesOut)
def update_preferences(
    payload: PreferencesUpdateRequest,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prefs = _get_or_create_prefs(db, user.id)
    prefs.interests = [x.strip() for x in payload.interests if x.strip()]
    prefs.skills = [x.strip() for x in payload.skills if x.strip()]
    prefs.preferred_technologies = [x.strip() for x in payload.preferred_technologies if x.strip()]
    prefs.budget_min = min(payload.budget_min, payload.budget_max)
    prefs.budget_max = max(payload.budget_min, payload.budget_max)
    prefs.currency = payload.currency.upper()
    prefs.preferred_country = payload.preferred_country.upper()
    db.commit()
    db.refresh(prefs)
    return PreferencesOut(
        interests=prefs.interests,
        skills=prefs.skills,
        preferred_technologies=prefs.preferred_technologies,
        budget_min=prefs.budget_min,
        budget_max=prefs.budget_max,
        currency=prefs.currency,
        preferred_country=prefs.preferred_country,
    )


# ---------------------------------------------------------------------------
# Recommendations
# ---------------------------------------------------------------------------
@router.get("/recommendations", response_model=RecommendationsResponse)
def get_recommendations(
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    if user:
        prefs = _get_or_create_prefs(db, user.id)
        saved_ids = get_saved_problem_ids(db, user.id)
    else:
        prefs = UserPreference(
            user_id="guest",
            interests=["EdTech", "HealthTech", "SaaS"],
            skills=["Fullstack", "AI / ML", "UI / UX"],
            preferred_technologies=["Python", "React", "TypeScript"],
            budget_min=500,
            budget_max=5000,
            currency="USD",
            preferred_country="IN",
        )
        saved_ids = set()

    problems = db.scalars(
        select(Problem)
        .options(
            selectinload(Problem.score),
            selectinload(Problem.competitors),
            selectinload(Problem.source_links),
        )
        .where(Problem.visibility == "public")
    ).all()

    scored_items: list[RecommendationItemOut] = []
    for p in problems:
        ms, mi, msk, mt, reason = score_match(p, prefs)
        scored_items.append(
            RecommendationItemOut(
                opportunity=serialize_card(p, saved_ids),
                match_score=ms,
                matching_interests=mi,
                matching_skills=msk,
                matching_technologies=mt,
                match_reason=reason,
            )
        )

    scored_items.sort(key=lambda r: r.match_score, reverse=True)
    relevant_count = sum(
        1 for r in scored_items if r.matching_interests or r.matching_skills or r.matching_technologies
    )

    return RecommendationsResponse(
        items=scored_items,
        total_matches=relevant_count,
        preferences=PreferencesOut(
            interests=prefs.interests or [],
            skills=prefs.skills or [],
            preferred_technologies=prefs.preferred_technologies or [],
            budget_min=prefs.budget_min,
            budget_max=prefs.budget_max,
            currency=prefs.currency,
            preferred_country=prefs.preferred_country,
        ),
    )


# ---------------------------------------------------------------------------
# Compare Opportunities (up to 3)
# ---------------------------------------------------------------------------
@router.post("/compare", response_model=CompareResponse)
def compare_opportunities(
    payload: CompareRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    unique_ids = list(dict.fromkeys(payload.opportunity_ids))[:3]
    problems = db.scalars(
        select(Problem)
        .options(
            selectinload(Problem.score),
            selectinload(Problem.competitors),
            selectinload(Problem.source_links).selectinload(ProblemSource.source),
        )
        .where(Problem.id.in_(unique_ids))
    ).all()
    by_id = {p.id: p for p in problems}
    ordered = [by_id[i] for i in unique_ids if i in by_id]

    # Security filter
    ordered = [
        p for p in ordered if p.visibility == "public" or (user and (p.owner_id == user.id or user.role == "admin"))
    ]
    if not ordered:
        raise HTTPException(status_code=404, detail="No accessible opportunities found for comparison.")

    items: list[CompareItemOut] = []
    for p in ordered:
        comp_cnt = len(p.competitors)
        sol_label = f"{comp_cnt} ({p.score.competition_level if p.score else 'Reviewed'})" if comp_cnt else "Not yet researched"
        items.append(
            CompareItemOut(
                id=p.id,
                title=p.title,
                category_label=p.category_label,
                primary_source_name=p.primary_source_name,
                primary_source_type=p.primary_source_type,
                priority=p.priority,
                demand_level=p.demand_level,
                difficulty=p.difficulty,
                evidence_strength=p.score.evidence_confidence if p.score else "Provisional",
                feasibility_label=p.difficulty,
                existing_solutions_label=sol_label,
                competition_level=p.score.competition_level if p.score else "Unknown",
                gap_score=p.score.total_score if p.score else None,
                validation_status=p.validation_status,
                is_demo=p.is_demo,
                sources_count=len(p.source_links),
                is_provisional=p.score.is_provisional if p.score else True,
            )
        )

    # Smart recommendation weighing score, evidence confidence, AND feasibility (not raw score alone)
    def rank_key(it: CompareItemOut) -> float:
        base = it.gap_score or 0.0
        ev_bonus = {"High": 8.0, "Medium": 4.0, "Low": 0.0, "Provisional": -6.0}.get(it.evidence_strength, 0.0)
        diff_bonus = {"Easy": 6.0, "Moderate": 2.0, "Hard": -4.0}.get(it.difficulty, 0.0)
        return base + ev_bonus + diff_bonus

    best = max(items, key=rank_key)
    trade_offs = []
    if best.is_provisional or best.is_demo:
        trade_offs.append("Evidence is still provisional/demo — validate with live You.com Research before committing.")
    if best.difficulty == "Hard":
        trade_offs.append("Higher implementation complexity despite strong problem severity.")
    for other in items:
        if other.id != best.id and other.difficulty == "Easy" and best.difficulty != "Easy":
            trade_offs.append(f"'{other.title[:48]}...' may be faster to ship as a first MVP.")

    summary = (
        f"'{best.title}' currently balances gap score ({best.gap_score or 'N/A'}/100), "
        f"demand ({best.demand_level}), difficulty ({best.difficulty}), and evidence status ({best.evidence_strength}) best among your selection."
    )

    return CompareResponse(
        items=items,
        recommended_id=best.id,
        recommended_title=best.title,
        recommendation_summary=summary,
        trade_offs=trade_offs,
    )


# ---------------------------------------------------------------------------
# Saved Opportunities (Auth required)
# ---------------------------------------------------------------------------
@router.get("/saved", response_model=list[OpportunityCardOut])
def list_saved(db: Session = Depends(get_db), user: AuthUser = Depends(get_current_user)):
    rows = db.scalars(
        select(SavedOpportunity)
        .where(SavedOpportunity.user_id == user.id)
        .order_by(desc(SavedOpportunity.created_at))
    ).all()
    pids = [r.problem_id for r in rows]
    if not pids:
        return []
    probs = db.scalars(
        select(Problem)
        .options(selectinload(Problem.score), selectinload(Problem.competitors), selectinload(Problem.source_links))
        .where(Problem.id.in_(pids))
    ).all()
    by_id = {p.id: p for p in probs}
    saved_set = set(pids)
    return [serialize_card(by_id[i], saved_set) for i in pids if i in by_id]


@router.post("/saved/{problem_id}", status_code=status.HTTP_201_CREATED)
def save_opportunity(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    prob = db.get(Problem, problem_id)
    if not prob or (prob.visibility == "private" and prob.owner_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    existing = db.scalar(
        select(SavedOpportunity).where(
            SavedOpportunity.user_id == user.id, SavedOpportunity.problem_id == problem_id
        )
    )
    if not existing:
        db.add(SavedOpportunity(user_id=user.id, problem_id=problem_id))
        db.commit()
    return {"saved": True, "problem_id": problem_id}


@router.delete("/saved/{problem_id}")
def remove_saved(
    problem_id: str,
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    existing = db.scalar(
        select(SavedOpportunity).where(
            SavedOpportunity.user_id == user.id, SavedOpportunity.problem_id == problem_id
        )
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"saved": False, "problem_id": problem_id}


# ---------------------------------------------------------------------------
# Reports & ReportLab PDF Download
# ---------------------------------------------------------------------------
def _load_full_problem(db: Session, problem_id: str) -> Problem | None:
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


@router.post("/reports/{problem_id}", response_model=ReportOut)
def generate_report(
    problem_id: str,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    prob = _load_full_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    if prob.visibility == "private" and (not user or (prob.owner_id != user.id and user.role != "admin")):
        raise HTTPException(status_code=403, detail="Not authorized to generate a report for this private problem.")

    report = Report(
        problem_id=prob.id,
        owner_id=user.id if user else prob.owner_id,
        visibility=prob.visibility,
        status="generating_pdf",
        progress_message="Generating structured ReportLab PDF...",
        document_code=f"GP-{datetime.now(timezone.utc).strftime('%Y')}-{prob.id[:6].upper()}",
    )
    db.add(report)
    db.flush()

    try:
        pdf_path = generate_opportunity_pdf(prob, report)
        report.pdf_path = pdf_path
        report.status = "completed"
        report.progress_message = "Report completed and ready for download."
        report.generated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(report)
    except Exception:
        logger.exception("PDF generation failed for problem %s", problem_id)
        report.status = "failed"
        report.error_message = "PDF generation failed. Check backend logs."
        report.progress_message = "PDF generation failed."
        db.commit()
        raise HTTPException(status_code=500, detail="PDF generation failed. Please try again.")

    saved_ids = get_saved_problem_ids(db, user.id if user else None)
    return ReportOut(
        id=report.id,
        problem_id=report.problem_id,
        document_code=report.document_code,
        status=report.status,
        progress_message=report.progress_message,
        visibility=report.visibility,
        error_message=report.error_message,
        generated_at=report.generated_at,
        pdf_ready=bool(report.pdf_path and os.path.exists(report.pdf_path)),
        opportunity=serialize_detail(prob, saved_ids),
    )


@router.get("/reports/{problem_id}", response_model=ReportOut)
def get_latest_report(
    problem_id: str,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    prob = _load_full_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    if prob.visibility == "private" and (not user or (prob.owner_id != user.id and user.role != "admin")):
        raise HTTPException(status_code=403, detail="Not authorized to view this private report.")

    report = db.scalar(
        select(Report)
        .where(Report.problem_id == problem_id)
        .order_by(desc(Report.created_at))
        .limit(1)
    )
    saved_ids = get_saved_problem_ids(db, user.id if user else None)
    if not report:
        return ReportOut(
            id="",
            problem_id=problem_id,
            document_code=f"GP-{datetime.now(timezone.utc).strftime('%Y')}-{problem_id[:6].upper()}",
            status="preparing",
            progress_message="Click Generate / Download PDF to compile the latest report.",
            visibility=prob.visibility,
            pdf_ready=False,
            opportunity=serialize_detail(prob, saved_ids),
        )
    return ReportOut(
        id=report.id,
        problem_id=report.problem_id,
        document_code=report.document_code,
        status=report.status,
        progress_message=report.progress_message,
        visibility=report.visibility,
        error_message=report.error_message,
        generated_at=report.generated_at,
        pdf_ready=bool(report.pdf_path and os.path.exists(report.pdf_path)),
        opportunity=serialize_detail(prob, saved_ids),
    )


@router.get("/reports/{problem_id}/download")
def download_report_pdf(
    problem_id: str,
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    prob = _load_full_problem(db, problem_id)
    if not prob:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    if prob.visibility == "private" and (not user or (prob.owner_id != user.id and user.role != "admin")):
        raise HTTPException(status_code=403, detail="Not authorized to download this private report.")

    report = db.scalar(
        select(Report)
        .where(Report.problem_id == problem_id, Report.status == "completed")
        .order_by(desc(Report.created_at))
        .limit(1)
    )
    if not report or not report.pdf_path or not os.path.exists(report.pdf_path):
        # Generate on-demand immediately so download button always returns a real PDF
        report = Report(
            problem_id=prob.id,
            owner_id=user.id if user else prob.owner_id,
            visibility=prob.visibility,
            status="generating_pdf",
            progress_message="Generating PDF report...",
            document_code=f"GP-{datetime.now(timezone.utc).strftime('%Y')}-{prob.id[:6].upper()}",
        )
        db.add(report)
        db.flush()
        pdf_path = generate_opportunity_pdf(prob, report)
        report.pdf_path = pdf_path
        report.status = "completed"
        report.generated_at = datetime.now(timezone.utc)
        db.commit()

    filename = f"GapPulse-Report-{report.document_code}.pdf"
    return FileResponse(path=report.pdf_path, media_type="application/pdf", filename=filename)


# ---------------------------------------------------------------------------
# Notifications & Admin
# ---------------------------------------------------------------------------
@router.get("/notifications")
def list_notifications(
    db: Session = Depends(get_db),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    stmt = select(Notification).where(
        (Notification.user_id.is_(None)) | (Notification.user_id == (user.id if user else ""))
    ).order_by(desc(Notification.created_at)).limit(20)
    rows = db.scalars(stmt).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "kind": n.kind,
            "link_url": n.link_url,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]


@router.get("/admin/overview")
def admin_overview(db: Session = Depends(get_db), _admin: AuthUser = Depends(require_admin)):
    return {
        "total_problems": db.scalar(select(func.count(Problem.id))) or 0,
        "total_profiles": db.scalar(select(func.count(Profile.id))) or 0,
        "total_reports": db.scalar(select(func.count(Report.id))) or 0,
        "total_api_calls": db.scalar(select(func.count(ApiUsageLog.id))) or 0,
    }


@router.get("/admin/api-usage")
def admin_api_usage(db: Session = Depends(get_db), _admin: AuthUser = Depends(require_admin)):
    logs = db.scalars(select(ApiUsageLog).order_by(desc(ApiUsageLog.created_at)).limit(50)).all()
    return [
        {
            "id": l.id,
            "service": l.service,
            "status_code": l.status_code,
            "success": l.success,
            "latency_ms": l.latency_ms,
            "query_summary": l.query_summary,
            "error_message": l.error_message,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.get("/admin/discovery-jobs")
def admin_discovery_jobs(db: Session = Depends(get_db), _admin: AuthUser = Depends(require_admin)):
    jobs = db.scalars(select(DiscoveryJob).order_by(desc(DiscoveryJob.created_at)).limit(50)).all()
    return [
        {
            "id": j.id,
            "category_slug": j.category_slug,
            "status": j.status,
            "queries_run": j.queries_run,
            "opportunities_created": j.opportunities_created,
            "duplicates_merged": j.duplicates_merged,
            "error_message": j.error_message,
            "created_at": j.created_at.isoformat(),
        }
        for j in jobs
    ]
