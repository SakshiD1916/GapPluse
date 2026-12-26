"""Shared ORM -> Pydantic serialization helpers."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Problem, SavedOpportunity
from app.schemas import (
    AnalysisOut,
    CompetitorOut,
    OpportunityCardOut,
    OpportunityDetailOut,
    ScoreOut,
    SourceOut,
)


def get_saved_problem_ids(db: Session, user_id: str | None) -> set[str]:
    if not user_id:
        return set()
    rows = db.scalars(
        select(SavedOpportunity.problem_id).where(SavedOpportunity.user_id == user_id)
    ).all()
    return set(rows)


def serialize_card(problem: Problem, saved_ids: set[str] | None = None) -> OpportunityCardOut:
    return OpportunityCardOut(
        id=problem.id,
        title=problem.title,
        summary=problem.summary,
        category_slug=problem.category_slug,
        category_label=problem.category_label,
        origin_type=problem.origin_type,
        visibility=problem.visibility,
        is_demo=problem.is_demo,
        priority=problem.priority,
        difficulty=problem.difficulty,
        demand_level=problem.demand_level,
        pain_level=problem.pain_level,
        validation_status=problem.validation_status,
        primary_source_name=problem.primary_source_name,
        primary_source_type=problem.primary_source_type,
        primary_source_url=problem.primary_source_url,
        source_upvotes=problem.source_upvotes,
        published_at=problem.published_at,
        discovered_at=problem.discovered_at,
        thumbnail_key=problem.thumbnail_key,
        tags=problem.tags or [],
        required_skills=problem.required_skills or [],
        suggested_tech=problem.suggested_tech or [],
        estimated_budget_min=problem.estimated_budget_min,
        estimated_budget_max=problem.estimated_budget_max,
        score=ScoreOut.model_validate(problem.score) if problem.score else None,
        sources_count=len(problem.source_links),
        competitors_count=len(problem.competitors),
        is_saved=(problem.id in saved_ids) if saved_ids else False,
    )


def serialize_detail(problem: Problem, saved_ids: set[str] | None = None) -> OpportunityDetailOut:
    base = serialize_card(problem, saved_ids=saved_ids)
    sources = []
    for link in problem.source_links:
        src = link.source
        if src is None:
            continue
        ext = src.extracted
        extracted_md = ext.markdown_content if ext and ext.markdown_content else None
        sources.append(
            SourceOut(
                id=src.id,
                url=src.url,
                canonical_domain=src.canonical_domain,
                title=src.title,
                source_type=src.source_type,
                author_handle=src.author_handle,
                published_at=src.published_at,
                retrieved_at=src.retrieved_at,
                excerpt=link.supporting_excerpt or src.excerpt,
                extracted_content=extracted_md,
                markdown_content=extracted_md,
                extraction_source=ext.extraction_source if ext else None,
                extracted_at=ext.extracted_at if ext else None,
                is_direct_quote=src.is_direct_quote,
                verification_status=src.verification_status,
                is_demo=src.is_demo,
                relevance_score=link.relevance_score,
                is_independent=link.is_independent,
            )
        )
    return OpportunityDetailOut(
        **base.model_dump(),
        description=problem.description,
        affected_users=problem.affected_users,
        target_location=problem.target_location,
        primary_author_handle=problem.primary_author_handle,
        owner_id=problem.owner_id,
        research_consent_given=problem.research_consent_given,
        sources=sources,
        competitors=[CompetitorOut.model_validate(c) for c in problem.competitors],
        analysis=AnalysisOut.model_validate(problem.analysis) if problem.analysis else None,
    )
