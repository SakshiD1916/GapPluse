"""SQLAlchemy ORM models for GapPulse (normalized modular monolith schema)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


# ---------------------------------------------------------------------------
# Users & Preferences
# ---------------------------------------------------------------------------
class Profile(Base, TimestampMixin):
    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160), default="GapPulse Explorer", nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    role: Mapped[str] = mapped_column(String(32), default="user", nullable=False)  # user | admin
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    interests: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    preferences: Mapped["UserPreference | None"] = relationship(
        back_populates="profile", uselist=False, cascade="all, delete-orphan"
    )


class UserPreference(Base, TimestampMixin):
    __tablename__ = "user_preferences"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("profiles.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    interests: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    preferred_technologies: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    budget_min: Mapped[int] = mapped_column(Integer, default=500, nullable=False)
    budget_max: Mapped[int] = mapped_column(Integer, default=5000, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="USD", nullable=False)
    preferred_country: Mapped[str] = mapped_column(String(10), default="IN", nullable=False)

    profile: Mapped[Profile] = relationship(back_populates="preferences")


# ---------------------------------------------------------------------------
# Categories & Discovery
# ---------------------------------------------------------------------------
class Category(Base, TimestampMixin):
    __tablename__ = "categories"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    subtitle: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_primary_hub: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    discovery_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class DiscoveryJob(Base, TimestampMixin):
    __tablename__ = "discovery_jobs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    category_slug: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    trigger_type: Mapped[str] = mapped_column(String(32), default="manual", nullable=False)  # scheduled | manual
    status: Mapped[str] = mapped_column(String(32), default="queued", nullable=False)  # queued|running|completed|failed
    queries_run: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sources_found: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    opportunities_created: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duplicates_merged: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class DiscoveryQuery(Base, TimestampMixin):
    __tablename__ = "discovery_queries"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    job_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("discovery_jobs.id", ondelete="SET NULL"), nullable=True
    )
    category_slug: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    query_text: Mapped[str] = mapped_column(String(512), nullable=False)
    query_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    results_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_run_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


# ---------------------------------------------------------------------------
# Problems & Opportunities
# ---------------------------------------------------------------------------
class Problem(Base, TimestampMixin):
    __tablename__ = "problems"
    __table_args__ = (
        Index("ix_problems_category_visibility", "category_slug", "visibility"),
        Index("ix_problems_origin_status", "origin_type", "validation_status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    owner_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(240), nullable=False, index=True)
    normalized_title: Mapped[str] = mapped_column(String(260), nullable=False, index=True)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category_slug: Mapped[str] = mapped_column(String(64), default="other", nullable=False, index=True)
    category_label: Mapped[str] = mapped_column(String(120), default="Other", nullable=False)

    # Origin & Visibility
    origin_type: Mapped[str] = mapped_column(String(32), default="discovered", nullable=False)  # discovered | user_submitted
    visibility: Mapped[str] = mapped_column(String(24), default="public", nullable=False)  # public | private
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    research_consent_given: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Classification & Signals
    priority: Mapped[str] = mapped_column(String(24), default="Medium", nullable=False)  # High | Medium | Low
    difficulty: Mapped[str] = mapped_column(String(24), default="Moderate", nullable=False)  # Easy | Moderate | Hard
    demand_level: Mapped[str] = mapped_column(String(32), default="Moderate", nullable=False)  # Very High|High|Moderate|Low
    pain_level: Mapped[str] = mapped_column(String(24), default="Moderate", nullable=False)
    validation_status: Mapped[str] = mapped_column(
        String(32), default="preliminary", nullable=False
    )  # demo | preliminary | researching | validated | user_submitted

    # Context & Metadata
    affected_users: Mapped[str | None] = mapped_column(String(240), nullable=True)
    target_location: Mapped[str | None] = mapped_column(String(160), nullable=True)
    primary_source_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    primary_source_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    primary_source_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    primary_author_handle: Mapped[str | None] = mapped_column(String(160), nullable=True)
    source_upvotes: Mapped[int | None] = mapped_column(Integer, nullable=True)  # Only if genuinely from source
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    discovered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    thumbnail_key: Mapped[str] = mapped_column(String(120), default="thumb-tech", nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    required_skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    suggested_tech: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    estimated_budget_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    estimated_budget_max: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Relationships
    source_links: Mapped[list["ProblemSource"]] = relationship(
        back_populates="problem", cascade="all, delete-orphan"
    )
    analysis: Mapped["OpportunityAnalysis | None"] = relationship(
        back_populates="problem", uselist=False, cascade="all, delete-orphan"
    )
    score: Mapped["OpportunityScore | None"] = relationship(
        back_populates="problem", uselist=False, cascade="all, delete-orphan"
    )
    competitors: Mapped[list["Competitor"]] = relationship(
        back_populates="problem", cascade="all, delete-orphan"
    )


# ---------------------------------------------------------------------------
# Evidence & Sources
# ---------------------------------------------------------------------------
class Source(Base, TimestampMixin):
    __tablename__ = "sources"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    url: Mapped[str] = mapped_column(String(1024), unique=True, nullable=False, index=True)
    canonical_domain: Mapped[str] = mapped_column(String(255), default="", nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(320), default="", nullable=False)
    source_type: Mapped[str] = mapped_column(String(64), default="web", nullable=False)  # reddit|github|hn|news|research|web|user_submission
    author_handle: Mapped[str | None] = mapped_column(String(160), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    excerpt: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_direct_quote: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    origin_reference: Mapped[str | None] = mapped_column(String(512), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(32), default="unverified", nullable=False)  # verified|unverified|demo
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    problem_links: Mapped[list["ProblemSource"]] = relationship(back_populates="source", cascade="all, delete-orphan")
    extracted: Mapped["ExtractedContent | None"] = relationship(
        back_populates="source", uselist=False, cascade="all, delete-orphan"
    )


class ProblemSource(Base):
    __tablename__ = "problem_sources"
    __table_args__ = (UniqueConstraint("problem_id", "source_id", name="uq_problem_source"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("sources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    relevance_score: Mapped[float] = mapped_column(Float, default=0.5, nullable=False)
    is_independent: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    supporting_excerpt: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    problem: Mapped[Problem] = relationship(back_populates="source_links")
    source: Mapped[Source] = relationship(back_populates="problem_links")


class ExtractedContent(Base, TimestampMixin):
    __tablename__ = "extracted_contents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    source_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("sources.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    extraction_source: Mapped[str] = mapped_column(String(32), default="blend", nullable=False)
    markdown_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    content_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    extracted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    source: Mapped[Source] = relationship(back_populates="extracted")


# ---------------------------------------------------------------------------
# AI Research, Competitors & Scoring
# ---------------------------------------------------------------------------
class OpportunityAnalysis(Base, TimestampMixin):
    __tablename__ = "opportunity_analyses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)  # pending|researching|completed|failed
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    research_provider: Mapped[str] = mapped_column(String(64), default="you_research", nullable=False)

    executive_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    key_takeaways: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    pain_points: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    causes: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    evidence_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    demand_signals: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    willingness_to_pay_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Market size strictly gated by verified sources
    tam_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    tam_estimate_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    tam_methodology: Mapped[str | None] = mapped_column(Text, nullable=True)
    market_breakdown: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)

    # Market gaps & hypotheses
    evidence_backed_gaps: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    hypotheses: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    # MVP recommendations (always labeled AI-generated recommendations)
    mvp_concept: Mapped[str] = mapped_column(Text, default="", nullable=False)
    mvp_core_features: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    mvp_suggested_tech: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    mvp_schedule: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mvp_risks: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    feasibility_timeline: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)

    # Citation list preserved separately from structured output
    citations: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    researched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    problem: Mapped[Problem] = relationship(back_populates="analysis")


class Competitor(Base, TimestampMixin):
    __tablename__ = "competitors"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    website: Mapped[str | None] = mapped_column(String(512), nullable=True)
    target_users: Mapped[str | None] = mapped_column(String(240), nullable=True)
    strengths: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    limitations: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    pricing_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pricing_summary: Mapped[str | None] = mapped_column(String(160), nullable=True)
    gap_rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    action_status: Mapped[str] = mapped_column(String(64), default="Reviewed", nullable=False)
    source_urls: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    problem: Mapped[Problem] = relationship(back_populates="competitors")
    features: Mapped[list["CompetitorFeature"]] = relationship(
        back_populates="competitor", cascade="all, delete-orphan"
    )


class CompetitorFeature(Base):
    __tablename__ = "competitor_features"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    competitor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("competitors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    feature_name: Mapped[str] = mapped_column(String(200), nullable=False)
    support_level: Mapped[str] = mapped_column(String(32), default="partial", nullable=False)  # full|partial|missing|unknown
    evidence_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    competitor: Mapped[Competitor] = relationship(back_populates="features")


class OpportunityScore(Base, TimestampMixin):
    __tablename__ = "opportunity_scores"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    # 0-100 transparent weighted formula: 0.25E + 0.20D + 0.20S + 0.20G + 0.15F
    total_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    evidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    demand_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    severity_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    market_gap_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    feasibility_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    explanations: Mapped[dict[str, str]] = mapped_column(JSON, default=dict, nullable=False)
    implementation_difficulty: Mapped[str] = mapped_column(String(32), default="Moderate", nullable=False)
    competition_level: Mapped[str] = mapped_column(String(32), default="Moderate", nullable=False)
    evidence_confidence: Mapped[str] = mapped_column(String(32), default="Low", nullable=False)  # Low|Medium|High|Provisional
    is_provisional: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    problem: Mapped[Problem] = relationship(back_populates="score")


class ResearchHistory(Base):
    __tablename__ = "research_history"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    requested_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    provider: Mapped[str] = mapped_column(String(64), default="you_research", nullable=False)
    effort: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="completed", nullable=False)
    sources_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


# ---------------------------------------------------------------------------
# Workspace: Saved, Reports, Notifications
# ---------------------------------------------------------------------------
class SavedOpportunity(Base):
    __tablename__ = "saved_opportunities"
    __table_args__ = (UniqueConstraint("user_id", "problem_id", name="uq_saved_user_problem"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Report(Base, TimestampMixin):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    owner_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    visibility: Mapped[str] = mapped_column(String(24), default="public", nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="preparing", nullable=False
    )  # preparing|researching|analyzing|generating_pdf|completed|failed
    progress_message: Mapped[str] = mapped_column(String(240), default="Preparing report...", nullable=False)
    pdf_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    document_code: Mapped[str] = mapped_column(String(64), default="GP-REPORT", nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), default="info", nullable=False)  # info|success|warning
    link_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


# ---------------------------------------------------------------------------
# Solution Proposals Foundation (Backend only — no Marketplace UI page)
# ---------------------------------------------------------------------------
class Solution(Base, TimestampMixin):
    __tablename__ = "solutions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tech_stack: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False)


class SolutionProposal(Base, TimestampMixin):
    __tablename__ = "solution_proposals"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    problem_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    proposer_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    approach: Mapped[str] = mapped_column(Text, nullable=False)
    estimated_timeline: Mapped[str | None] = mapped_column(String(120), nullable=True)
    tech_stack: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="submitted", nullable=False)  # submitted|reviewed|accepted|declined


# ---------------------------------------------------------------------------
# Administration, Audit & API Usage Tracking
# ---------------------------------------------------------------------------
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    actor_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ApiUsageLog(Base):
    __tablename__ = "api_usage_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    service: Mapped[str] = mapped_column(String(64), nullable=False, index=True)  # you_search|you_extract|you_research
    endpoint: Mapped[str] = mapped_column(String(255), nullable=False)
    status_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    success: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    query_summary: Mapped[str | None] = mapped_column(String(255), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class SystemSetting(Base, TimestampMixin):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    value: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
