export type Priority = "High" | "Medium" | "Low";
export type Difficulty = "Easy" | "Moderate" | "Hard";
export type DemandLevel = "Very High" | "High" | "Moderate" | "Low";
export type DomainSlug =
  | "healthcare"
  | "education"
  | "agriculture"
  | "technology"
  | "political"
  | "other";

export interface Category {
  slug: string;
  name: string;
  subtitle: string;
  description?: string | null;
  is_primary_hub: boolean;
  display_order: number;
  opportunity_count: number;
}

export interface Score {
  total_score: number;
  evidence_score: number;
  demand_score: number;
  severity_score: number;
  market_gap_score: number;
  feasibility_score: number;
  explanations: Record<string, string>;
  implementation_difficulty: string;
  competition_level: string;
  evidence_confidence: string;
  is_provisional: boolean;
}

export interface SourceItem {
  id: string;
  url: string;
  canonical_domain: string;
  title: string;
  source_type: string;
  author_handle?: string | null;
  published_at?: string | null;
  retrieved_at: string;
  excerpt?: string | null;
  extracted_content?: string | null;
  markdown_content?: string | null;
  extraction_source?: string | null;
  extracted_at?: string | null;
  is_direct_quote: boolean;
  verification_status: string;
  is_demo: boolean;
  relevance_score: number;
  is_independent: boolean;
}

export interface CompetitorItem {
  id: string;
  name: string;
  website?: string | null;
  target_users?: string | null;
  strengths: string[];
  limitations: string[];
  pricing_verified: boolean;
  pricing_summary?: string | null;
  gap_rating?: number | null;
  action_status: string;
  source_urls: string[];
  is_demo: boolean;
}

export interface AnalysisData {
  id: string;
  problem_id: string;
  status: string;
  is_demo: boolean;
  is_ai_generated: boolean;
  research_provider: string;
  executive_summary: string;
  key_takeaways: string[];
  pain_points: string[];
  causes: string[];
  evidence_summary: string;
  demand_signals: string[];
  willingness_to_pay_notes?: string | null;
  tam_verified: boolean;
  tam_estimate_label?: string | null;
  tam_methodology?: string | null;
  market_breakdown: Array<{ label: string; value: number }>;
  evidence_backed_gaps: string[];
  hypotheses: string[];
  mvp_concept: string;
  mvp_core_features: string[];
  mvp_suggested_tech: string[];
  mvp_schedule?: string | null;
  mvp_risks: string[];
  feasibility_timeline: Array<{ phase: string; readiness: number }>;
  citations: Array<{ url: string; passages?: string[] }>;
  researched_at?: string | null;
}

export interface OpportunityCard {
  id: string;
  title: string;
  summary: string;
  category_slug: string;
  category_label: string;
  origin_type: string;
  visibility: string;
  is_demo: boolean;
  priority: Priority;
  difficulty: Difficulty;
  demand_level: DemandLevel;
  pain_level: string;
  validation_status: string;
  primary_source_name?: string | null;
  primary_source_type?: string | null;
  primary_source_url?: string | null;
  source_upvotes?: number | null;
  published_at?: string | null;
  discovered_at: string;
  thumbnail_key: string;
  tags: string[];
  required_skills: string[];
  suggested_tech: string[];
  estimated_budget_min?: number | null;
  estimated_budget_max?: number | null;
  score?: Score | null;
  sources_count: number;
  competitors_count: number;
  is_saved: boolean;
}

export interface OpportunityDetail extends OpportunityCard {
  description: string;
  affected_users?: string | null;
  target_location?: string | null;
  primary_author_handle?: string | null;
  owner_id?: string | null;
  research_consent_given: boolean;
  sources: SourceItem[];
  competitors: CompetitorItem[];
  analysis?: AnalysisData | null;
}

export interface PaginatedOpportunities {
  items: OpportunityCard[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  last_updated_at?: string | null;
  includes_demo_data: boolean;
  data_mode: "live" | "mixed" | "demo";
}

export interface PlatformStats {
  total_opportunities: number;
  live_opportunities: number;
  demo_opportunities: number;
  validated_opportunities: number;
  categories: Category[];
  you_api_configured: boolean;
  supabase_configured: boolean;
  database_type?: string;
  data_mode: string;
  last_discovery_at?: string | null;
}

export interface UserProfile {
  id: string;
  email?: string | null;
  full_name: string;
  avatar_url?: string | null;
  role: string;
  bio?: string | null;
  interests: string[];
  skills: string[];
}

export interface UserPreferences {
  interests: string[];
  skills: string[];
  preferred_technologies: string[];
  budget_min: number;
  budget_max: number;
  currency: string;
  preferred_country: string;
}

export interface RecommendationItem {
  opportunity: OpportunityCard;
  match_score: number;
  matching_interests: string[];
  matching_skills: string[];
  matching_technologies: string[];
  match_reason: string;
}

export interface CompareItem {
  id: string;
  title: string;
  category_label: string;
  primary_source_name?: string | null;
  primary_source_type?: string | null;
  priority: string;
  demand_level: string;
  difficulty: string;
  evidence_strength: string;
  feasibility_label: string;
  existing_solutions_label: string;
  competition_level: string;
  gap_score?: number | null;
  validation_status: string;
  is_demo: boolean;
  sources_count: number;
  is_provisional: boolean;
}

export interface CompareResponse {
  items: CompareItem[];
  recommended_id?: string | null;
  recommended_title?: string | null;
  recommendation_summary: string;
  trade_offs: string[];
}

export interface ReportData {
  id: string;
  problem_id: string;
  document_code: string;
  status: string;
  progress_message: string;
  visibility: string;
  error_message?: string | null;
  generated_at?: string | null;
  pdf_ready: boolean;
  opportunity?: OpportunityDetail | null;
}
