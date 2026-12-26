"""Pydantic request and response schemas for GapPulse API v1."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Shared / Common
# ---------------------------------------------------------------------------
class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    slug: str
    name: str
    subtitle: str
    description: Optional[str] = None
    is_primary_hub: bool = True
    display_order: int = 0
    opportunity_count: int = 0


class SourceOut(BaseModel):
    id: str
    url: str
    canonical_domain: str
    title: str
    source_type: str
    author_handle: Optional[str] = None
    published_at: Optional[datetime] = None
    retrieved_at: datetime
    excerpt: Optional[str] = None
    extracted_content: Optional[str] = None
    markdown_content: Optional[str] = None
    extraction_source: Optional[str] = None
    extracted_at: Optional[datetime] = None
    is_direct_quote: bool = True
    verification_status: str
    is_demo: bool = False
    relevance_score: float = 0.5
    is_independent: bool = True


class ScoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    total_score: float
    evidence_score: float
    demand_score: float
    severity_score: float
    market_gap_score: float
    feasibility_score: float
    explanations: dict[str, str] = Field(default_factory=dict)
    implementation_difficulty: str
    competition_level: str
    evidence_confidence: str
    is_provisional: bool


class CompetitorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    website: Optional[str] = None
    target_users: Optional[str] = None
    strengths: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    pricing_verified: bool = False
    pricing_summary: Optional[str] = None
    gap_rating: Optional[float] = None
    action_status: str = "Reviewed"
    source_urls: list[str] = Field(default_factory=list)
    is_demo: bool = False


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    problem_id: str
    status: str
    is_demo: bool
    is_ai_generated: bool
    research_provider: str
    executive_summary: str
    key_takeaways: list[str] = Field(default_factory=list)
    pain_points: list[str] = Field(default_factory=list)
    causes: list[str] = Field(default_factory=list)
    evidence_summary: str
    demand_signals: list[str] = Field(default_factory=list)
    willingness_to_pay_notes: Optional[str] = None
    tam_verified: bool = False
    tam_estimate_label: Optional[str] = None
    tam_methodology: Optional[str] = None
    market_breakdown: list[dict[str, Any]] = Field(default_factory=list)
    evidence_backed_gaps: list[str] = Field(default_factory=list)
    hypotheses: list[str] = Field(default_factory=list)
    mvp_concept: str = ""
    mvp_core_features: list[str] = Field(default_factory=list)
    mvp_suggested_tech: list[str] = Field(default_factory=list)
    mvp_schedule: Optional[str] = None
    mvp_risks: list[str] = Field(default_factory=list)
    feasibility_timeline: list[dict[str, Any]] = Field(default_factory=list)
    citations: list[dict[str, Any]] = Field(default_factory=list)
    researched_at: Optional[datetime] = None


class OpportunityCardOut(BaseModel):
    id: str
    title: str
    summary: str
    category_slug: str
    category_label: str
    origin_type: str
    visibility: str
    is_demo: bool
    priority: str
    difficulty: str
    demand_level: str
    pain_level: str
    validation_status: str
    primary_source_name: Optional[str] = None
    primary_source_type: Optional[str] = None
    primary_source_url: Optional[str] = None
    source_upvotes: Optional[int] = None
    published_at: Optional[datetime] = None
    discovered_at: datetime
    thumbnail_key: str
    tags: list[str] = Field(default_factory=list)
    required_skills: list[str] = Field(default_factory=list)
    suggested_tech: list[str] = Field(default_factory=list)
    estimated_budget_min: Optional[int] = None
    estimated_budget_max: Optional[int] = None
    score: Optional[ScoreOut] = None
    sources_count: int = 0
    competitors_count: int = 0
    is_saved: bool = False


class OpportunityDetailOut(OpportunityCardOut):
    description: str
    affected_users: Optional[str] = None
    target_location: Optional[str] = None
    primary_author_handle: Optional[str] = None
    owner_id: Optional[str] = None
    research_consent_given: bool = False
    sources: list[SourceOut] = Field(default_factory=list)
    competitors: list[CompetitorOut] = Field(default_factory=list)
    analysis: Optional[AnalysisOut] = None


class PaginatedOpportunitiesOut(BaseModel):
    items: list[OpportunityCardOut]
    total: int
    page: int
    page_size: int
    total_pages: int
    last_updated_at: Optional[datetime] = None
    includes_demo_data: bool = False
    data_mode: str = "demo"  # live | mixed | demo


# ---------------------------------------------------------------------------
# Search & Discovery
# ---------------------------------------------------------------------------
class SearchProblemsRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=240)
    category: Optional[str] = None
    include_live_discovery: bool = False
    country: Optional[str] = None
    freshness: Optional[str] = None


class SearchProblemsResponse(BaseModel):
    query: str
    total_stored: int
    new_discovered: int = 0
    used_live_api: bool = False
    message: str
    items: list[OpportunityCardOut]


class DiscoveryRunRequest(BaseModel):
    category_slug: Optional[str] = None
    custom_query: Optional[str] = Field(default=None, max_length=240)
    max_queries: int = Field(default=3, ge=1, le=8)


class ExtractRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=1024)
    problem_id: Optional[str] = None
    timeout: int = Field(default=30, ge=5, le=60)


class ExtractResponse(BaseModel):
    url: str
    title: str
    extraction_source: str
    site_name: Optional[str] = None
    excerpt: str
    extracted_content: Optional[str] = None
    markdown_content: Optional[str] = None
    content_hash: str
    saved_source_id: Optional[str] = None
    source: Optional[SourceOut] = None
    used_live_api: bool = True
    message: str


class SearchPipelineRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=300)
    category: Optional[str] = None
    max_extract_urls: int = Field(default=2, ge=0, le=3)
    run_research: bool = True


class SearchPipelineResponse(BaseModel):
    query: str
    status: str  # completed | search_only | empty | failed
    search_status: str
    extract_status: str
    research_status: str
    search_results_count: int = 0
    extracted_count: int = 0
    research_sources_count: int = 0
    competitors_count: int = 0
    created_opportunity_id: Optional[str] = None
    error_category: Optional[str] = None
    errors: dict[str, str] = Field(default_factory=dict)
    message: str
    items: list[OpportunityCardOut] = Field(default_factory=list)


class ApiServiceCheckOut(BaseModel):
    service: str
    status: str  # Connected | Failed | Not Tested
    error_category: Optional[str] = None
    http_status: Optional[int] = None
    latency_ms: Optional[int] = None
    message: str


class DiagnosticsStatusOut(BaseModel):
    environment: str
    key_configured: bool
    sqlite_status: str
    services: list[ApiServiceCheckOut]
    tested_at: Optional[str] = None


class DiscoveryJobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    category_slug: str
    trigger_type: str
    status: str
    queries_run: int
    sources_found: int
    opportunities_created: int
    duplicates_merged: int
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# User Problem Submissions
# ---------------------------------------------------------------------------
class ProblemCreateRequest(BaseModel):
    title: str = Field(..., min_length=5, max_length=220)
    description: str = Field(..., min_length=20, max_length=5000)
    category_slug: str = Field(..., min_length=2, max_length=64)
    priority: str = Field(default="Medium", pattern="^(High|Medium|Low)$")
    difficulty: str = Field(default="Moderate", pattern="^(Easy|Moderate|Hard)$")
    affected_users: Optional[str] = Field(default=None, max_length=240)
    target_location: Optional[str] = Field(default=None, max_length=160)
    source_urls: list[str] = Field(default_factory=list, max_length=5)
    visibility: str = Field(default="public", pattern="^(public|private)$")
    research_consent_given: bool = False


class ProblemUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=5, max_length=220)
    description: Optional[str] = Field(default=None, min_length=20, max_length=5000)
    category_slug: Optional[str] = None
    priority: Optional[str] = Field(default=None, pattern="^(High|Medium|Low)$")
    difficulty: Optional[str] = Field(default=None, pattern="^(Easy|Moderate|Hard)$")
    affected_users: Optional[str] = None
    target_location: Optional[str] = None
    visibility: Optional[str] = Field(default=None, pattern="^(public|private)$")


# ---------------------------------------------------------------------------
# Profile, Preferences & Recommendations
# ---------------------------------------------------------------------------
class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: Optional[str] = None
    full_name: str
    avatar_url: Optional[str] = None
    role: str
    bio: Optional[str] = None
    interests: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=600)
    interests: Optional[list[str]] = None
    skills: Optional[list[str]] = None


class PreferencesOut(BaseModel):
    interests: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    preferred_technologies: list[str] = Field(default_factory=list)
    budget_min: int = 500
    budget_max: int = 5000
    currency: str = "USD"
    preferred_country: str = "IN"


class PreferencesUpdateRequest(BaseModel):
    interests: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    preferred_technologies: list[str] = Field(default_factory=list)
    budget_min: int = Field(default=500, ge=0, le=500000)
    budget_max: int = Field(default=5000, ge=0, le=1000000)
    currency: str = Field(default="USD", min_length=3, max_length=6)
    preferred_country: str = Field(default="IN", min_length=2, max_length=6)


class RecommendationItemOut(BaseModel):
    opportunity: OpportunityCardOut
    match_score: int
    matching_interests: list[str] = Field(default_factory=list)
    matching_skills: list[str] = Field(default_factory=list)
    matching_technologies: list[str] = Field(default_factory=list)
    match_reason: str


class RecommendationsResponse(BaseModel):
    items: list[RecommendationItemOut]
    total_matches: int
    preferences: PreferencesOut


# ---------------------------------------------------------------------------
# Compare
# ---------------------------------------------------------------------------
class CompareRequest(BaseModel):
    opportunity_ids: list[str] = Field(..., min_length=1, max_length=3)


class CompareItemOut(BaseModel):
    id: str
    title: str
    category_label: str
    primary_source_name: Optional[str] = None
    primary_source_type: Optional[str] = None
    priority: str
    demand_level: str
    difficulty: str
    evidence_strength: str
    feasibility_label: str
    existing_solutions_label: str
    competition_level: str
    gap_score: Optional[float] = None
    validation_status: str
    is_demo: bool
    sources_count: int
    is_provisional: bool


class CompareResponse(BaseModel):
    items: list[CompareItemOut]
    recommended_id: Optional[str] = None
    recommended_title: Optional[str] = None
    recommendation_summary: str
    trade_offs: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------
class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    problem_id: str
    document_code: str
    status: str
    progress_message: str
    visibility: str
    error_message: Optional[str] = None
    generated_at: Optional[datetime] = None
    pdf_ready: bool = False
    opportunity: Optional[OpportunityDetailOut] = None


# ---------------------------------------------------------------------------
# Solution Proposals (Backend foundation)
# ---------------------------------------------------------------------------
class ProposalCreateRequest(BaseModel):
    title: str = Field(..., min_length=4, max_length=200)
    approach: str = Field(..., min_length=20, max_length=4000)
    estimated_timeline: Optional[str] = Field(default=None, max_length=120)
    tech_stack: list[str] = Field(default_factory=list)


class ProposalStatusUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(submitted|reviewed|accepted|declined)$")


class ProposalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    problem_id: str
    proposer_id: str
    title: str
    approach: str
    estimated_timeline: Optional[str] = None
    tech_stack: list[str] = Field(default_factory=list)
    status: str
    created_at: datetime


# ---------------------------------------------------------------------------
# Stats / Admin
# ---------------------------------------------------------------------------
class PlatformStatsOut(BaseModel):
    total_opportunities: int
    live_opportunities: int
    demo_opportunities: int
    validated_opportunities: int
    categories: list[CategoryOut]
    you_api_configured: bool
    supabase_configured: bool
    database_type: str = "postgresql"
    data_mode: str
    last_discovery_at: Optional[datetime] = None
