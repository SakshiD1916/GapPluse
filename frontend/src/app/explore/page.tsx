"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  GitCompareArrows,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  ThumbsUp,
  X,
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
import { OpportunityCardSkeleton } from "@/components/shared/LoadingSkeleton";
import { useApp } from "@/components/providers/AppProvider";
import { fetchOpportunities, type ApiErrorKind } from "@/services/api";
import type { PaginatedOpportunities } from "@/types/gappulse";

const DOMAINS = [
  { value: "all", label: "All Domains" },
  { value: "healthcare", label: "Healthcare" },
  { value: "education", label: "Education" },
  { value: "agriculture", label: "Agriculture" },
  { value: "technology", label: "Technology / Science" },
  { value: "political", label: "Political / Civic" },
  { value: "other", label: "Other" },
];

const SORT_OPTIONS = [
  { value: "relevant", label: "Most Relevant" },
  { value: "latest", label: "Latest" },
  { value: "priority", label: "High Priority" },
  { value: "easy", label: "Easy to Solve" },
];

function ExploreContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { sidebarOpen, toggleSidebar, compareIds, toggleCompareId, savedIds, toggleSaved, toast } =
    useApp();

  const [query, setQuery] = useState(params.get("q") || "");
  const [category, setCategory] = useState(params.get("category") || "all");
  const [recency, setRecency] = useState(params.get("recency") || "all");
  const [priority, setPriority] = useState(params.get("priority") || "all");
  const [difficulty, setDifficulty] = useState(params.get("difficulty") || "all");
  const [demand, setDemand] = useState(params.get("demand") || "all");
  const [sort, setSort] = useState(params.get("sort") || "relevant");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<PaginatedOpportunities | null>(null);
  const [offline, setOffline] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const { data, offline: isOff, error, errorKind: kind } = await fetchOpportunities({
      q: query || undefined,
      category,
      recency,
      priority,
      difficulty,
      demand,
      sort,
    });
    setResult(data);
    setOffline(isOff);
    setLoadError(error || null);
    setErrorKind(kind || null);
    setLoading(false);
  }, [query, category, recency, priority, difficulty, demand, sort]);

  useEffect(() => {
    const t = setTimeout(loadData, 160);
    return () => clearTimeout(t);
  }, [loadData]);

  function clearAll() {
    setQuery("");
    setCategory("all");
    setRecency("all");
    setPriority("all");
    setDifficulty("all");
    setDemand("all");
    setSort("relevant");
    router.replace("/explore");
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navbar */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-brand-navy transition hover:bg-white"
              aria-label="Back to home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <GapPulseLogo onClick={toggleSidebar} showBadge />
          </div>

          {/* Search input */}
          <div className="hidden max-w-md flex-1 md:block">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-1.5 shadow-inner">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search opportunities (e.g. hostel management)..."
                className="w-full bg-transparent text-sm text-brand-navy placeholder:text-slate-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/recommendations" className="btn-primary hidden px-3.5 py-2 text-xs sm:inline-flex">
              Personalized Recommendations
            </Link>
            <Link href="/compare" className="btn-primary px-3.5 py-2 text-xs">
              Compare ({compareIds.length})
            </Link>
            <HeaderUserControls />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-5 px-4 py-6 sm:px-6">
        {/* Left Collapsible Filter Sidebar */}
        <AnimatePresence initial={false}>
          {sidebarOpen && (
            <motion.aside
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 264 }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.24 }}
              className="hidden shrink-0 overflow-hidden lg:block"
            >
              <div className="glass-card-strong sticky top-24 w-[264px] space-y-5 rounded-3xl p-5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-brand-navy">
                    Filters
                  </span>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-xs font-semibold text-brand-primary hover:underline"
                  >
                    Clear All
                  </button>
                </div>

                {/* Domain */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-brand-navy">Domain</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-sm text-brand-navy outline-none focus:border-brand-blue"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Recency */}
                <div>
                  <p className="mb-2 text-xs font-bold text-brand-navy">Recency</p>
                  <div className="space-y-1.5 text-xs text-brand-slate">
                    {[
                      { v: "all", label: "All time" },
                      { v: "24h", label: "Last 24 hours" },
                      { v: "7d", label: "Last 7 days" },
                      { v: "30d", label: "Last 30 days" },
                    ].map((r) => (
                      <label key={r.v} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name="recency"
                          checked={recency === r.v}
                          onChange={() => setRecency(r.v)}
                          className="accent-brand-primary"
                        />
                        {r.label}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Priority */}
                <div>
                  <p className="mb-2 text-xs font-bold text-brand-navy">Priority</p>
                  <div className="space-y-1.5 text-xs text-brand-slate">
                    {[
                      { v: "all", label: "Any", dot: "bg-slate-300" },
                      { v: "High", label: "High", dot: "bg-rose-500" },
                      { v: "Medium", label: "Medium", dot: "bg-amber-400" },
                      { v: "Low", label: "Low", dot: "bg-emerald-500" },
                    ].map((p) => (
                      <label key={p.v} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name="priority"
                          checked={priority === p.v}
                          onChange={() => setPriority(p.v)}
                          className="accent-brand-primary"
                        />
                        <span className={`h-2 w-2 rounded-full ${p.dot}`} />
                        {p.label}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Difficulty */}
                <div>
                  <p className="mb-2 text-xs font-bold text-brand-navy">Difficulty</p>
                  <div className="space-y-1.5 text-xs text-brand-slate">
                    {["all", "Easy", "Moderate", "Hard"].map((d) => (
                      <label key={d} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name="difficulty"
                          checked={difficulty === d}
                          onChange={() => setDifficulty(d)}
                          className="accent-brand-primary"
                        />
                        {d === "all" ? "Any" : d}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Demand */}
                <div>
                  <p className="mb-2 text-xs font-bold text-brand-navy">Demand</p>
                  <div className="space-y-1.5 text-xs text-brand-slate">
                    {["all", "Very High", "High", "Moderate", "Low"].map((dm) => (
                      <label key={dm} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name="demand"
                          checked={demand === dm}
                          onChange={() => setDemand(dm)}
                          className="accent-brand-primary"
                        />
                        {dm === "all" ? "Any" : dm}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Upgrade Promo (clearly labeled future feature) */}
                <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50 p-3.5 text-center">
                  <p className="text-xs font-bold text-brand-navy">Want more? Upgrade to Pro</p>
                  <p className="mt-1 text-[11px] text-brand-muted">
                    Planned future tier for high-volume live research.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      toast("Coming Soon", "GapPulse Pro is a planned future feature.", "info")
                    }
                    className="btn-primary mt-2.5 w-full py-2 text-xs"
                  >
                    Upgrade to Pro →
                  </button>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 space-y-5">
          {/* Header Banner */}
          <div className="glass-card rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl font-bold text-brand-navy sm:text-3xl">
                  {result ? `${result.total} Opportunities Found` : "Loading Opportunities..."}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      offline || errorKind === "database_error"
                        ? "bg-rose-500"
                        : errorKind === "auth_invalid" || errorKind === "auth_missing" || errorKind === "forbidden"
                        ? "bg-amber-500"
                        : result?.data_mode === "demo"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                  />
                  {offline
                    ? "Backend Offline"
                    : errorKind === "database_error"
                    ? "Database Unavailable"
                    : errorKind === "auth_invalid"
                    ? "Session Expired"
                    : errorKind === "auth_missing"
                    ? "Sign In Required"
                    : errorKind === "forbidden"
                    ? "Access Denied"
                    : result?.data_mode === "demo"
                    ? "Legacy Demo Records"
                    : result?.data_mode === "mixed"
                    ? "Mixed Live + Legacy"
                    : "Supabase PostgreSQL"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Link href="/status" className="btn-glass text-xs">
                  API Status
                </Link>
                <Link href="/submit" className="btn-glass text-xs">
                  + Submit Problem
                </Link>
                <div className="flex rounded-xl border border-slate-200 bg-white/80 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`rounded-lg p-1.5 ${viewMode === "grid" ? "bg-brand-primary text-white" : "text-slate-500"}`}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={`rounded-lg p-1.5 ${viewMode === "list" ? "bg-brand-primary text-white" : "text-slate-500"}`}
                    aria-label="List view"
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Sort pills */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSort(opt.value)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    sort === opt.value
                      ? "bg-brand-primary text-white shadow-sm"
                      : "border border-white/80 bg-white/75 text-brand-slate hover:bg-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile quick search + category */}
          <div className="flex gap-2 lg:hidden">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search problems..."
              className="flex-1 rounded-xl border border-white/70 bg-white/90 px-3 py-2 text-sm outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-white/70 bg-white/90 px-3 py-2 text-sm outline-none"
            >
              {DOMAINS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          {/* Cards */}
          {loadError ? (
            <div className="glass-card rounded-3xl border border-rose-200 bg-rose-50/90 p-10 text-center">
              <p className="font-display text-lg font-bold text-rose-800">
                {errorKind === "backend_unavailable"
                  ? "Backend unavailable"
                  : errorKind === "database_error"
                  ? "Database connection failure"
                  : errorKind === "auth_missing"
                  ? "Authentication required"
                  : errorKind === "auth_invalid"
                  ? "Invalid or expired access token"
                  : errorKind === "forbidden"
                  ? "Insufficient permissions"
                  : "Unable to load opportunities"}
              </p>
              <p className="mt-1 text-sm text-rose-700">{loadError}</p>
              <p className="mt-2 text-xs text-rose-600">
                {errorKind === "backend_unavailable" ? (
                  <>Verify FastAPI is running on port 8000, or check <Link href="/status" className="underline">API Status</Link>.</>
                ) : errorKind === "database_error" ? (
                  <>Check Supabase PostgreSQL connectivity and <Link href="/status" className="underline">API Status</Link>.</>
                ) : errorKind === "auth_invalid" || errorKind === "auth_missing" ? (
                  <>Please sign out and sign back in to refresh your Supabase session.</>
                ) : errorKind === "forbidden" ? (
                  <>Your account does not have permission to view this resource.</>
                ) : (
                  <>Try refreshing, or check <Link href="/status" className="underline">API Status</Link>.</>
                )}
              </p>
            </div>
          ) : loading ? (
            <div className="space-y-4">
              <OpportunityCardSkeleton />
              <OpportunityCardSkeleton />
              <OpportunityCardSkeleton />
            </div>
          ) : result && result.items.length > 0 ? (
            <div className={viewMode === "grid" ? "grid grid-cols-1 gap-4 md:grid-cols-2" : "space-y-4"}>
              {result.items.map((item) => {
                const inCompare = compareIds.includes(item.id);
                const isSaved = item.is_saved || savedIds.includes(item.id);
                return (
                  <motion.article
                    key={item.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`glass-card-strong group rounded-3xl p-4 transition hover:-translate-y-0.5 hover:bg-white ${
                      viewMode === "list" ? "flex flex-col gap-4 sm:flex-row sm:items-center" : "flex flex-col gap-3"
                    }`}
                  >
                    <Link
                      href={`/problem/${item.id}`}
                      className={`block shrink-0 overflow-hidden rounded-2xl border border-slate-100 bg-sky-50 ${
                        viewMode === "list" ? "h-36 w-full sm:w-52" : "h-44 w-full"
                      }`}
                    >
                      <img
                        src={thumbnailPath(item.thumbnail_key)}
                        alt={item.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted">
                        <span className="inline-flex items-center gap-1 font-medium text-brand-slate">
                          <SourceIcon sourceType={item.primary_source_type} />
                          {item.primary_source_name || item.category_label}
                        </span>
                        <span>•</span>
                        <span>{formatRelativeTime(item.published_at || item.discovered_at)}</span>
                        {typeof item.source_upvotes === "number" && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <ThumbsUp className="h-3 w-3" /> {item.source_upvotes} upvotes
                            </span>
                          </>
                        )}
                        <DataStatusBadge isDemo={item.is_demo} status={item.validation_status} />
                      </div>

                      <Link href={`/problem/${item.id}`}>
                        <h2 className="mt-1.5 font-display text-lg font-bold leading-snug text-brand-navy transition group-hover:text-brand-primary sm:text-xl">
                          {item.title}
                        </h2>
                      </Link>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <PriorityBadge priority={item.priority} />
                        <DifficultyBadge difficulty={item.difficulty} />
                        <DemandBadge demand={item.demand_level} />
                        {item.score && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-bold text-brand-navy">
                            <Sparkles className="h-3 w-3 text-brand-primary" />
                            {item.score.total_score.toFixed(0)}/100
                          </span>
                        )}
                      </div>

                      <p className="mt-2 line-clamp-2 text-sm text-brand-slate">{item.summary}</p>
                    </div>

                    <div className={`flex shrink-0 items-center gap-2 ${viewMode === "list" ? "sm:flex-col sm:items-end" : "mt-auto justify-between border-t border-slate-100 pt-3"}`}>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleCompareId(item.id)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                            inCompare
                              ? "border-brand-primary bg-blue-50 text-brand-primary"
                              : "border-slate-200 bg-white/80 text-brand-slate hover:bg-white"
                          }`}
                          title="Add to Compare"
                        >
                          <GitCompareArrows className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSaved(item.id)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                            isSaved
                              ? "border-amber-300 bg-amber-50 text-amber-700"
                              : "border-slate-200 bg-white/80 text-brand-slate hover:bg-white"
                          }`}
                          title="Save opportunity"
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-500" : ""}`} />
                        </button>
                      </div>

                      <Link href={`/problem/${item.id}`} className="btn-primary whitespace-nowrap px-4 py-2 text-xs">
                        View Details <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          ) : (
            <div className="glass-card rounded-3xl p-12 text-center">
              <p className="font-display text-lg font-bold text-brand-navy">No real opportunities saved yet</p>
              <p className="mt-1 text-sm text-brand-muted">
                Enter a problem topic in the search bar and click <strong>Search &amp; Research Live</strong> to fetch real results via You.com, or submit a problem manually.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button type="button" onClick={clearAll} className="btn-glass text-xs">
                  Reset Filters
                </button>
                <Link href="/submit" className="btn-primary text-xs">
                  + Submit Problem
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-white">Loading Explore...</div>}>
      <ExploreContent />
    </Suspense>
  );
}
