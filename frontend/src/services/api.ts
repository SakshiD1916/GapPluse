import type {
  AnalysisData,
  CompareResponse,
  OpportunityCard,
  OpportunityDetail,
  PaginatedOpportunities,
  PlatformStats,
  RecommendationItem,
  ReportData,
  SourceItem,
  UserPreferences,
  UserProfile,
} from "@/types/gappulse";
import { getValidAccessToken } from "@/lib/supabase";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000/api/v1";

export type ApiErrorKind =
  | "backend_unavailable"
  | "database_error"
  | "auth_missing"
  | "auth_invalid"
  | "forbidden"
  | "not_found"
  | "http_error";

export class ApiError extends Error {
  kind: ApiErrorKind;
  status: number | null;
  errorCode?: string;

  constructor(message: string, kind: ApiErrorKind, status: number | null = null, errorCode?: string) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.errorCode = errorCode;
  }
}

export function isOfflineError(err: unknown): boolean {
  return err instanceof ApiError && err.kind === "backend_unavailable";
}

function classifyHttpError(status: number, detail: string, errorCode?: string): ApiError {
  if (status === 503 && errorCode === "database_unavailable") {
    return new ApiError(detail || "Database connection failure.", "database_error", status, errorCode);
  }
  if (status === 401) {
    const lower = (detail || "").toLowerCase();
    const isMissing = lower.includes("sign in required") || lower.includes("missing");
    return new ApiError(
      detail || (isMissing ? "Sign in required to access this resource." : "Invalid or expired access token."),
      isMissing ? "auth_missing" : "auth_invalid",
      status,
      errorCode
    );
  }
  if (status === 403) {
    return new ApiError(detail || "You do not have permission to perform this action.", "forbidden", status, errorCode);
  }
  if (status === 404) {
    return new ApiError(detail || "Requested resource was not found.", "not_found", status, errorCode);
  }
  return new ApiError(detail || `Request failed (${status})`, "http_error", status, errorCode);
}

async function request<T>(path: string, init: RequestInit = {}, retryAfterRefresh = true): Promise<T> {
  const token = await getValidAccessToken(false);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  } else {
    delete headers["Authorization"];
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Could not reach the FastAPI backend API on port 8000.",
      "backend_unavailable",
      null
    );
  }

  // If an access token was sent and rejected as 401, attempt one Supabase session refresh and retry
  if (res.status === 401 && token && !token.startsWith("dev:") && retryAfterRefresh) {
    const refreshedToken = await getValidAccessToken(true);
    if (refreshedToken && refreshedToken !== token) {
      return request<T>(
        path,
        {
          ...init,
          headers: {
            ...(init.headers as Record<string, string> | undefined),
            Authorization: `Bearer ${refreshedToken}`,
          },
        },
        false
      );
    }
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    let errorCode: string | undefined;
    try {
      const body = await res.json();
      detail = body.detail || detail;
      errorCode = body.error_code;
    } catch {
      // ignore json parse failure
    }
    throw classifyHttpError(res.status, detail, errorCode);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function fetchStats(): Promise<{
  data: PlatformStats | null;
  offline: boolean;
  error?: string;
  errorKind?: ApiErrorKind;
}> {
  try {
    const data = await request<PlatformStats>("/stats");
    return { data, offline: false };
  } catch (err) {
    const kind = err instanceof ApiError ? err.kind : "backend_unavailable";
    return {
      data: null,
      offline: kind === "backend_unavailable",
      errorKind: kind,
      error: err instanceof Error ? err.message : "Could not reach backend API.",
    };
  }
}

export interface OpportunityQueryParams {
  q?: string;
  category?: string;
  recency?: string;
  priority?: string;
  difficulty?: string;
  demand?: string;
  sort?: string;
  page?: number;
  page_size?: number;
}

export async function fetchOpportunities(
  params: OpportunityQueryParams
): Promise<{
  data: PaginatedOpportunities;
  offline: boolean;
  error?: string;
  errorKind?: ApiErrorKind;
}> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "" && v !== "all") {
      qs.set(k, String(v));
    }
  });
  try {
    const data = await request<PaginatedOpportunities>(`/opportunities?${qs.toString()}`);
    return { data, offline: false };
  } catch (err) {
    const kind = err instanceof ApiError ? err.kind : "backend_unavailable";
    return {
      offline: kind === "backend_unavailable",
      errorKind: kind,
      error: err instanceof Error ? err.message : "Backend API is unreachable.",
      data: {
        items: [],
        total: 0,
        page: 1,
        page_size: params.page_size || 12,
        total_pages: 1,
        includes_demo_data: false,
        data_mode: "live",
      },
    };
  }
}

export async function fetchOpportunityDetail(
  id: string
): Promise<{
  data: OpportunityDetail | null;
  offline: boolean;
  error?: string;
  errorKind?: ApiErrorKind;
}> {
  try {
    const data = await request<OpportunityDetail>(`/opportunities/${encodeURIComponent(id)}`);
    return { data, offline: false };
  } catch (err) {
    const kind = err instanceof ApiError ? err.kind : "backend_unavailable";
    return {
      data: null,
      offline: kind === "backend_unavailable",
      errorKind: kind,
      error: err instanceof Error ? err.message : "Could not load opportunity.",
    };
  }
}

export interface SearchPipelineResponse {
  query: string;
  status: string;
  search_status: string;
  extract_status: string;
  research_status: string;
  search_results_count: number;
  extracted_count: number;
  research_sources_count: number;
  competitors_count: number;
  created_opportunity_id?: string | null;
  error_category?: string | null;
  errors: Record<string, string>;
  message: string;
  items: OpportunityCard[];
}

export async function searchProblems(payload: {
  query: string;
  category?: string;
  include_live_discovery?: boolean;
}) {
  return request<{
    query: string;
    total_stored: number;
    new_discovered: number;
    used_live_api: boolean;
    message: string;
    items: OpportunityCard[];
  }>("/search-problems", { method: "POST", body: JSON.stringify(payload) });
}

export async function runSearchPipeline(payload: {
  query: string;
  category?: string;
  max_extract_urls?: number;
  run_research?: boolean;
}): Promise<SearchPipelineResponse> {
  return request<SearchPipelineResponse>("/pipeline/search", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createProblem(payload: {
  title: string;
  description: string;
  category_slug: string;
  priority: "High" | "Medium" | "Low";
  difficulty: "Easy" | "Moderate" | "Hard";
  affected_users?: string;
  target_location?: string;
  source_urls?: string[];
  visibility: "public" | "private";
  research_consent_given: boolean;
}): Promise<OpportunityDetail> {
  return request<OpportunityDetail>("/problems", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchRecommendations(): Promise<{
  items: RecommendationItem[];
  total_matches: number;
  preferences: UserPreferences;
  offline: boolean;
  error?: string;
  errorKind?: ApiErrorKind;
}> {
  try {
    const res = await request<{
      items: RecommendationItem[];
      total_matches: number;
      preferences: UserPreferences;
    }>("/recommendations");
    return { ...res, offline: false };
  } catch (err) {
    const kind = err instanceof ApiError ? err.kind : "backend_unavailable";
    return {
      items: [],
      total_matches: 0,
      preferences: {
        interests: [],
        skills: [],
        preferred_technologies: [],
        budget_min: 500,
        budget_max: 5000,
        currency: "USD",
        preferred_country: "IN",
      },
      offline: kind === "backend_unavailable",
      errorKind: kind,
      error: err instanceof Error ? err.message : "Could not load recommendations.",
    };
  }
}

export async function updatePreferences(prefs: UserPreferences): Promise<UserPreferences> {
  return request<UserPreferences>("/preferences", {
    method: "PUT",
    body: JSON.stringify(prefs),
  });
}

export async function compareOpportunities(ids: string[]): Promise<CompareResponse> {
  return request<CompareResponse>("/compare", {
    method: "POST",
    body: JSON.stringify({ opportunity_ids: ids }),
  });
}

export async function fetchSaved(): Promise<OpportunityCard[]> {
  return request<OpportunityCard[]>("/saved");
}

export async function addSaved(problemId: string): Promise<void> {
  await request(`/saved/${encodeURIComponent(problemId)}`, { method: "POST" });
}

export async function removeSaved(problemId: string): Promise<void> {
  await request(`/saved/${encodeURIComponent(problemId)}`, { method: "DELETE" });
}

export async function fetchReport(
  problemId: string
): Promise<{
  data: ReportData | null;
  offline: boolean;
  error?: string;
  errorKind?: ApiErrorKind;
}> {
  try {
    const data = await request<ReportData>(`/reports/${encodeURIComponent(problemId)}`);
    return { data, offline: false };
  } catch (err) {
    const kind = err instanceof ApiError ? err.kind : "backend_unavailable";
    return {
      data: null,
      offline: kind === "backend_unavailable",
      errorKind: kind,
      error: err instanceof Error ? err.message : "Could not load report.",
    };
  }
}

export async function generateReport(problemId: string): Promise<ReportData> {
  return request<ReportData>(`/reports/${encodeURIComponent(problemId)}`, { method: "POST" });
}

export function getReportPdfDownloadUrl(problemId: string): string {
  return `${API_BASE_URL}/reports/${encodeURIComponent(problemId)}/download`;
}

export async function fetchProfile(): Promise<UserProfile> {
  return request<UserProfile>("/profile");
}

export async function updateProfile(payload: {
  full_name?: string;
  bio?: string;
  interests?: string[];
  skills?: string[];
}): Promise<UserProfile> {
  return request<UserProfile>("/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function triggerResearch(problemId: string): Promise<AnalysisData> {
  return request<AnalysisData>(`/analysis/${encodeURIComponent(problemId)}/refresh`, {
    method: "POST",
  });
}

export async function runManualDiscovery(payload: {
  category_slug?: string;
  custom_query?: string;
  max_queries?: number;
}) {
  return request<{
    id: string;
    category_slug: string;
    status: string;
    queries_run: number;
    sources_found: number;
    opportunities_created: number;
    duplicates_merged: number;
    error_message?: string | null;
  }>("/discovery/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function extractSourceUrl(payload: {
  url: string;
  problem_id?: string;
  timeout?: number;
}) {
  return request<{
    url: string;
    title: string;
    extraction_source: string;
    site_name?: string | null;
    excerpt: string;
    extracted_content?: string | null;
    markdown_content?: string | null;
    content_hash: string;
    saved_source_id?: string | null;
    source?: SourceItem | null;
    used_live_api: boolean;
    message: string;
  }>("/extract", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface ApiServiceCheck {
  service: string;
  status: "Connected" | "Failed" | "Not Tested";
  error_category?: string | null;
  http_status?: number | null;
  latency_ms?: number | null;
  message: string;
}

export interface DiagnosticsStatusResponse {
  environment: string;
  key_configured: boolean;
  sqlite_status: "Connected" | "Failed";
  services: ApiServiceCheck[];
  tested_at?: string | null;
}

export async function fetchDiagnosticsStatus(): Promise<DiagnosticsStatusResponse> {
  return request<DiagnosticsStatusResponse>("/diagnostics/status");
}

export async function runDiagnosticsTest(): Promise<DiagnosticsStatusResponse> {
  return request<DiagnosticsStatusResponse>("/diagnostics/test-connections", {
    method: "POST",
  });
}

export async function fetchNotifications(): Promise<
  Array<{ id: string; title: string; message: string; kind: string; link_url?: string; is_read: boolean }>
> {
  try {
    return await request("/notifications");
  } catch {
    return [];
  }
}
