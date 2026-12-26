"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock,
  Download,
  ExternalLink,
  Flame,
  GitCompareArrows,
  Globe,
  Quote,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import {
  DataStatusBadge,
  DemandBadge,
  DifficultyBadge,
  formatRelativeTime,
  PriorityBadge,
  SourceIcon,
  thumbnailPath,
} from "@/components/shared/Badges";
import { useApp } from "@/components/providers/AppProvider";
import {
  extractSourceUrl,
  fetchOpportunityDetail,
  getReportPdfDownloadUrl,
  triggerResearch,
} from "@/services/api";
import type { OpportunityDetail } from "@/types/gappulse";

type Tab = "overview" | "discussions" | "evidence" | "competitors";

export default function ProblemDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";
  const { compareIds, toggleCompareId, savedIds, toggleSaved, isAuthenticated, setAuthModalOpen, toast } = useApp();

  const [tab, setTab] = useState<Tab>("overview");
  const [item, setItem] = useState<OpportunityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [extractUrlInput, setExtractUrlInput] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [researching, setResearching] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function reloadItem() {
    if (!id) return;
    const { data, offline: isOff } = await fetchOpportunityDetail(id);
    if (data) {
      setItem(data);
    }
    setOffline(isOff);
  }

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    if (!extractUrlInput.trim()) return;
    setExtracting(true);
    setActionError(null);
    try {
      const res = await extractSourceUrl({
        url: extractUrlInput.trim(),
        problem_id: id,
      });
      // Immediately reflect extracted source in React state before refetching
      if (res.source) {
        const savedSource = res.source;
        setItem((prev) => {
          if (!prev) return prev;
          const exists = prev.sources.some((s) => s.id === savedSource.id || s.url === savedSource.url);
          const nextSources = exists
            ? prev.sources.map((s) =>
                s.id === savedSource.id || s.url === savedSource.url ? savedSource : s
              )
            : [savedSource, ...prev.sources];
          return {
            ...prev,
            sources: nextSources,
            sources_count: nextSources.length,
          };
        });
      }
      toast("Source extracted", res.message, "success");
      setExtractUrlInput("");
      await reloadItem();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not extract URL content.";
      setActionError(msg);
      toast("Extract failed", msg, "error");
    } finally {
      setExtracting(false);
    }
  }

  async function handleRunResearch() {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      toast("Sign in required", "Use Development Sign-In to run AI Research.", "info");
      return;
    }
    setResearching(true);
    setActionError(null);
    try {
      const analysis = await triggerResearch(id);
      setItem((prev) => (prev ? { ...prev, analysis } : prev));
      toast("Research complete", "Updated analysis, competitors, and score from You.com Research.", "success");
      await reloadItem();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "AI Research request failed.";
      setActionError(msg);
      toast("AI Research failed", msg, "error");
    } finally {
      setResearching(false);
    }
  }

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetchOpportunityDetail(id).then(({ data, offline: isOff }) => {
      setItem(data);
      setOffline(isOff);
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="glass-card rounded-3xl px-8 py-6 font-display text-lg font-semibold text-brand-navy">
          Loading opportunity details...
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        <div className="glass-card-strong max-w-md rounded-3xl p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-brand-navy">Opportunity not found</h1>
          <p className="mt-2 text-sm text-brand-muted">
            This opportunity may have been removed or is private.
          </p>
          <Link href="/explore" className="btn-primary mt-5">
            Back to Explore
          </Link>
        </div>
      </div>
    );
  }

  const primarySource = item.sources[0];
  const isSaved = item.is_saved || savedIds.includes(item.id);
  const inCompare = compareIds.includes(item.id);
  const safeExternalUrl =
    item.primary_source_url && item.primary_source_url.startsWith("http")
      ? item.primary_source_url
      : primarySource?.url?.startsWith("http")
      ? primarySource.url
      : null;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navbar */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <GapPulseLogo showBadge />

          <nav className="hidden items-center gap-6 text-sm font-semibold md:flex">
            {(
              [
                ["overview", "Overview"],
                ["discussions", "User Discussions"],
                ["evidence", "Evidence"],
                ["competitors", "Competitors"],
              ] as Array<[Tab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`border-b-2 py-5 transition ${
                  tab === k
                    ? "border-brand-primary text-brand-primary"
                    : "border-transparent text-brand-slate hover:text-brand-navy"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <HeaderUserControls />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href="/explore" className="btn-glass text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back to Explore
          </Link>

          <div className="flex gap-2 md:hidden">
            {(["overview", "evidence", "competitors"] as Tab[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                  tab === k ? "bg-white text-brand-primary" : "bg-white/25 text-white"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        {/* 3-Column Desktop Layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column — Visual Topic Card */}
          <div className="lg:col-span-3">
            <div className="glass-card-strong overflow-hidden rounded-3xl p-3">
              <div className="relative overflow-hidden rounded-2xl bg-sky-50">
                <img
                  src={thumbnailPath(item.thumbnail_key)}
                  alt={item.title}
                  className="aspect-square w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 to-transparent p-3">
                  <p className="text-xs font-bold text-white">{item.category_label}</p>
                  <p className="text-[11px] text-slate-200">
                    {item.primary_source_name || "Community Signal"}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-2 px-1 pb-1 text-xs text-brand-slate">
                <div className="flex items-center justify-between">
                  <span className="text-brand-muted">Status</span>
                  <DataStatusBadge isDemo={item.is_demo} status={item.validation_status} />
                </div>
                {item.target_location && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-brand-muted">Market</span>
                    <span className="truncate font-semibold text-brand-navy">{item.target_location}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center Column */}
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card-strong rounded-3xl p-6 sm:p-7 lg:col-span-6"
          >
            {tab === "overview" && (
              <>
                <div className="flex flex-wrap gap-2">
                  <DemandBadge demand={item.demand_level} />
                  <PriorityBadge priority={item.priority} />
                  <DifficultyBadge difficulty={item.difficulty} />
                </div>

                <h1 className="mt-4 font-display text-2xl font-bold leading-tight text-brand-navy sm:text-3xl">
                  “{item.title}”
                </h1>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-brand-muted">
                  <span className="inline-flex items-center gap-1.5 font-medium text-brand-slate">
                    <SourceIcon sourceType={item.primary_source_type} />
                    {item.primary_source_name || "GapPulse"}
                  </span>
                  <span>•</span>
                  <span>Discovered {formatRelativeTime(item.discovered_at)}</span>
                  {item.source_upvotes !== null && item.source_upvotes !== undefined && (
                    <>
                      <span>•</span>
                      <span>{item.source_upvotes} upvotes</span>
                    </>
                  )}
                </div>

                <p className="mt-5 text-sm leading-relaxed text-brand-slate sm:text-base">
                  {item.description || item.summary}
                </p>

                {item.affected_users && (
                  <p className="mt-3 text-xs text-brand-muted">
                    <strong className="text-brand-navy">Affected Users:</strong> {item.affected_users}
                  </p>
                )}

                {/* Evidence Verification Quote Box */}
                <div className="mt-6 rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-inner">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-brand-primary">
                      <Quote className="h-4 w-4" />
                      {primarySource?.is_direct_quote
                        ? "Direct Source Excerpt"
                        : item.is_demo
                        ? "Illustrative Demo Excerpt (Not Live Quote)"
                        : "AI-Generated Summary"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-brand-muted">
                      Confidence: {item.score?.evidence_confidence || "Provisional"}
                    </span>
                  </div>
                  <p className="text-sm italic leading-relaxed text-brand-navy">
                    “{primarySource?.excerpt || item.summary}”
                  </p>
                  <p className="mt-2 text-xs text-brand-muted">
                    {primarySource?.author_handle ? `— ${primarySource.author_handle} • ` : "— "}
                    {item.primary_source_name || "Stored summary"}
                    {primarySource?.published_at
                      ? ` • Published ${new Date(primarySource.published_at).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>

                {/* Actions */}
                <div className="mt-6 flex flex-wrap gap-3">
                  {safeExternalUrl ? (
                    <a
                      href={safeExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-glass text-xs sm:text-sm"
                    >
                      <ExternalLink className="h-4 w-4" />
                      View Source
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        toast(
                          "Demo Source",
                          "No external URL is attached to this illustrative demo record.",
                          "info"
                        )
                      }
                      className="btn-glass text-xs sm:text-sm"
                    >
                      <Globe className="h-4 w-4" />
                      Demo Record
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab("evidence")}
                    className="btn-glass text-xs sm:text-sm"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Evidence Verification
                  </button>
                  <Link href={`/report/${item.id}`} className="btn-primary ml-auto text-xs sm:text-sm">
                    Generate Report <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </>
            )}

            {tab === "discussions" && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-bold text-brand-navy">User Discussions</h2>
                <p className="text-sm text-brand-muted">
                  Only real excerpts returned by You.com Search/Extract are displayed here. GapPulse never fabricates user comments or handles.
                </p>
                {item.sources.filter((s) => s.excerpt).length > 0 ? (
                  item.sources.map((s) => (
                    <div key={s.id} className="rounded-2xl border border-slate-200 bg-white/85 p-4">
                      <p className="text-xs font-semibold text-brand-primary">{s.title}</p>
                      <p className="mt-2 text-sm text-brand-slate">{s.excerpt}</p>
                      <p className="mt-2 text-[11px] text-brand-muted">
                        Source type: {s.source_type} • Status: {s.verification_status}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-brand-muted">
                    No live community discussion excerpts fetched yet.
                  </div>
                )}
              </div>
            )}

            {tab === "evidence" && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-bold text-brand-navy">Evidence &amp; Sources</h2>
                <p className="text-xs text-brand-muted">
                  Publication dates are stored separately from retrieval dates. Direct quotes are labeled separately from AI summaries.
                </p>
                <form
                  onSubmit={handleExtract}
                  className="flex flex-col gap-2 rounded-2xl border border-blue-100 bg-sky-50/70 p-3 sm:flex-row"
                >
                  <input
                    type="url"
                    value={extractUrlInput}
                    onChange={(e) => setExtractUrlInput(e.target.value)}
                    placeholder="https://example.com/article (extract via You.com Extract)"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-brand-blue"
                    required
                  />
                  <button type="submit" disabled={extracting || offline} className="btn-primary whitespace-nowrap text-xs">
                    {extracting ? "Extracting..." : "Extract Source"}
                  </button>
                </form>
                {item.sources.length > 0 ? (
                  item.sources.map((s) => (
                    <div key={s.id} className="rounded-2xl border border-slate-200 bg-white/90 p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-brand-navy text-sm">{s.title}</p>
                        <DataStatusBadge isDemo={s.is_demo} status={s.verification_status} />
                      </div>
                      {s.url.startsWith("http") ? (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline break-all"
                        >
                          {s.url} <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <p className="text-xs text-brand-muted">Internal placeholder ({s.canonical_domain})</p>
                      )}
                      {s.excerpt && <p className="text-xs text-brand-slate pt-1">{s.excerpt}</p>}
                      {(s.extracted_content || s.markdown_content) && (
                        <div className="mt-2 rounded-xl border border-blue-100 bg-sky-50/60 p-3">
                          <p className="mb-1 text-[11px] font-semibold text-brand-primary">
                            Extracted Content{s.extraction_source ? ` (${s.extraction_source})` : ""}
                          </p>
                          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-brand-slate">
                            {s.extracted_content || s.markdown_content}
                          </div>
                        </div>
                      )}
                      <p className="text-[11px] text-brand-muted">
                        Retrieved: {new Date(s.retrieved_at).toLocaleString()}
                        {s.extracted_at ? ` • Extracted: ${new Date(s.extracted_at).toLocaleString()}` : ""} •{" "}
                        {s.is_direct_quote ? "Direct Quote" : "Summary"}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-brand-muted">No verified source records attached yet.</p>
                )}
              </div>
            )}

            {tab === "competitors" && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-bold text-brand-navy">Existing Solutions &amp; Competitors</h2>
                {item.competitors.length > 0 ? (
                  <div className="space-y-3">
                    {item.competitors.map((c) => (
                      <div key={c.id} className="rounded-2xl border border-slate-200 bg-white/90 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-brand-navy">{c.name}</h3>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-brand-muted">
                            {c.pricing_verified && c.pricing_summary ? c.pricing_summary : "Pricing unverified"}
                          </span>
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                          <div>
                            <p className="font-semibold text-emerald-700">Strengths</p>
                            <ul className="mt-1 space-y-1 text-brand-slate">
                              {c.strengths.map((st, idx) => (
                                <li key={idx}>• {st}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="font-semibold text-rose-700">Limitations</p>
                            <ul className="mt-1 space-y-1 text-brand-slate">
                              {c.limitations.map((lim, idx) => (
                                <li key={idx}>• {lim}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-brand-muted">
                    No competitor analysis recorded yet. Run deep research to populate.
                  </p>
                )}
              </div>
            )}
          </motion.div>

          {/* Right Column — Key Insights */}
          <div className="lg:col-span-3">
            <div className="glass-card-strong sticky top-24 space-y-4 rounded-3xl p-5">
              <h2 className="font-display text-lg font-bold text-brand-navy">Key Insights</h2>

              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-3 rounded-2xl bg-white/75 p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <Flame className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] text-brand-muted">Pain Level</p>
                    <p className="font-bold text-brand-navy">{item.pain_level}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-white/75 p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-brand-primary">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] text-brand-muted">Demand</p>
                    <p className="font-bold text-brand-navy">{item.demand_level}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-white/75 p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] text-brand-muted">Discovered</p>
                    <p className="font-bold text-brand-navy">{formatRelativeTime(item.discovered_at)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-white/75 p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <SourceIcon sourceType={item.primary_source_type} />
                  </div>
                  <div>
                    <p className="text-[11px] text-brand-muted">Source</p>
                    <p className="font-bold text-brand-navy">{item.primary_source_name || "Web"}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200/70 pt-4">
                <button
                  type="button"
                  onClick={handleRunResearch}
                  disabled={researching || offline}
                  className="btn-primary w-full justify-center text-xs font-semibold"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {researching ? "Running Research..." : "Run AI Research"}
                </button>
                {actionError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] leading-snug text-rose-800"
                  >
                    {actionError}
                  </div>
                )}
                <a
                  href={getReportPdfDownloadUrl(item.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (offline) {
                      e.preventDefault();
                      toast("Backend Offline", "Start the FastAPI server to download the real ReportLab PDF.", "info");
                    }
                  }}
                  className="btn-glass w-full justify-center text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Report PDF
                </a>
                <button
                  type="button"
                  onClick={() => toggleSaved(item.id)}
                  className="btn-glass w-full justify-center text-xs font-semibold"
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-500 text-amber-600" : ""}`} />
                  {isSaved ? "Saved" : "Save Opportunity"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleCompareId(item.id)}
                  className="btn-glass w-full justify-center text-xs font-semibold"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  {inCompare ? "Remove from Compare" : "Add to Compare"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
