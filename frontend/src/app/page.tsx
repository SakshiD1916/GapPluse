"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Compass,
  Cpu,
  FileText,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  MoreHorizontal,
  Search,
  Sprout,
} from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import { useApp } from "@/components/providers/AppProvider";
import { fetchStats, runSearchPipeline } from "@/services/api";
import type { PlatformStats } from "@/types/gappulse";

const TRENDING_CHIPS = [
  "Hostel Management",
  "Hospital Wait Times",
  "Farm Irrigation",
  "Student Study Tools",
];

const HUB_DOMAINS = [
  {
    slug: "healthcare",
    name: "Healthcare",
    subtitle: "Hospital, Clinic Workflows",
    icon: HeartPulse,
    color: "text-emerald-600 bg-emerald-50 border-emerald-200/70",
    spark: "M2 16 L10 14 L18 15 L26 9 L34 11 L42 6 L50 8",
    stroke: "#0284c7",
  },
  {
    slug: "education",
    name: "Education",
    subtitle: "Student Tools, LMS, Hostels",
    icon: GraduationCap,
    color: "text-amber-600 bg-amber-50 border-amber-200/70",
    spark: "M2 15 L10 11 L18 13 L26 8 L34 9 L42 5 L50 7",
    stroke: "#2563eb",
  },
  {
    slug: "agriculture",
    name: "Agriculture",
    subtitle: "Supply Chain, Irrigation, Storage",
    icon: Sprout,
    color: "text-green-600 bg-green-50 border-green-200/70",
    spark: "M2 16 L10 15 L18 12 L26 14 L34 8 L42 10 L50 6",
    stroke: "#059669",
  },
  {
    slug: "technology",
    name: "Technology / Science",
    subtitle: "AI Tools, Dev Gaps, APIs",
    icon: Cpu,
    color: "text-blue-600 bg-blue-50 border-blue-200/70",
    spark: "M2 14 L10 12 L18 8 L26 10 L34 6 L42 8 L50 4",
    stroke: "#1d4ed8",
  },
  {
    slug: "political",
    name: "Political / Civic",
    subtitle: "Civic Tech, Public Services",
    icon: Landmark,
    color: "text-indigo-600 bg-indigo-50 border-indigo-200/70",
    spark: "M2 16 L10 13 L18 14 L26 11 L34 12 L42 9 L50 7",
    stroke: "#4f46e5",
  },
  {
    slug: "other",
    name: "Other",
    subtitle: "General Demand, Local Needs",
    icon: MoreHorizontal,
    color: "text-slate-600 bg-slate-100 border-slate-200/70",
    spark: "M2 15 L10 15 L18 12 L26 13 L34 10 L42 9 L50 8",
    stroke: "#475569",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { isAuthenticated, setAuthModalOpen, toast } = useApp();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  // CRITICAL RULE: Hub starts strictly COLLAPSED on initial page load!
  const [hubExpanded, setHubExpanded] = useState(false);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [offline, setOffline] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    fetchStats().then(({ data, offline: isOff }) => {
      setStats(data);
      setOffline(isOff);
    });
  }, []);

  function countForSlug(slug: string): number {
    return stats?.categories.find((c) => c.slug === slug)?.opportunity_count ?? 0;
  }

  async function handleSearch(e?: React.FormEvent, overrideQuery?: string) {
    if (e) e.preventDefault();
    const term = (overrideQuery ?? query).trim();
    if (!term) {
      router.push("/explore");
      return;
    }
    setSearching(true);
    try {
      const res = await runSearchPipeline({
        query: term,
        max_extract_urls: 2,
        run_research: true,
      });
      if (res.status === "completed") {
        toast("Research complete", res.message, "success");
      } else if (res.status === "search_only") {
        toast("Search Results — Not Yet Researched", res.message, "info");
      } else if (res.status === "empty") {
        toast("No results found", res.message, "info");
      } else {
        toast(
          res.error_category ? `API error (${res.error_category})` : "Search failed",
          res.message,
          "error"
        );
      }
      router.push(`/explore?q=${encodeURIComponent(term)}`);
    } catch (err) {
      toast(
        "Backend unreachable",
        err instanceof Error ? err.message : "Start FastAPI backend on port 8000.",
        "error"
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      {/* Top Navbar */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <GapPulseLogo showBadge />

          <nav className="hidden items-center gap-7 text-sm font-medium text-brand-slate md:flex">
            <Link href="/explore" className="transition hover:text-brand-primary">
              Explore
            </Link>
            <Link href="/recommendations" className="transition hover:text-brand-primary">
              For Builders
            </Link>
            <Link href="/submit" className="transition hover:text-brand-primary">
              For Problem Seekers
            </Link>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="transition hover:text-brand-primary"
            >
              About
            </button>
          </nav>

          <div className="flex items-center gap-3">
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="btn-primary px-4 py-2 text-xs sm:text-sm"
              >
                Sign In
              </button>
            )}
            <HeaderUserControls showBell={false} />
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col items-center px-4 pb-28 pt-10 sm:px-6 lg:px-8 lg:pt-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/75 px-4 py-1.5 text-xs font-semibold text-brand-navy shadow-sm backdrop-blur-md">
            <Activity className="h-3.5 w-3.5 text-brand-primary" />
            Powered by You.com APIs
          </span>

          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight text-white drop-shadow-sm sm:text-6xl lg:text-7xl">
            Gap<span className="text-sky-200">Pulse</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm font-medium leading-relaxed text-blue-50/95 sm:text-base">
            Real-Time Problem Discovery &amp; Market Gap Intelligence —
            <br className="hidden sm:block" /> Find what users need, build what people pay for.
          </p>
        </motion.div>

        {/* Direct Search Card + Interactive GapPulse Hub */}
        <div
          className={`relative mt-10 flex w-full flex-col items-center justify-center transition-all duration-500 lg:flex-row ${
            hubExpanded ? "gap-0 lg:items-center" : "gap-0"
          }`}
        >
          {/* Direct Search Glass Card */}
          <motion.section
            layout
            transition={{ duration: 0.35, ease: "easeInOut" }}
            className={`glass-card-strong relative w-full rounded-3xl p-6 sm:p-8 ${
              hubExpanded ? "max-w-[580px]" : "max-w-[680px]"
            }`}
          >
            <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-navy">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
              Search Live User Problems
            </div>

            <label
              htmlFor="landing-search"
              className="mb-2 block text-sm font-semibold text-brand-navy"
            >
              Direct Search
            </label>
            <form
              onSubmit={handleSearch}
              className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/90 bg-white/95 p-2 shadow-inner sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2.5 px-2">
                <Search className="h-5 w-5 shrink-0 text-slate-400" />
                <input
                  id="landing-search"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search domains, pain points, or user complaints (e.g. hostel mess bill, farm irrigation)..."
                  className="w-full bg-transparent py-1.5 text-sm text-brand-navy placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="btn-primary whitespace-nowrap px-5 py-2.5 text-sm"
              >
                {searching ? "Searching..." : "Discover Opportunities"}
              </button>
            </form>

            {/* Trending Chips */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-brand-muted">Trending Searches:</span>
              {TRENDING_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setQuery(chip);
                    handleSearch(undefined, chip);
                  }}
                  className="rounded-full border border-white/80 bg-white/80 px-3 py-1 font-medium text-brand-slate shadow-sm transition hover:bg-white hover:text-brand-primary"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Quick Links */}
            <div className="mt-6 grid grid-cols-1 gap-2.5 border-t border-slate-200/70 pt-5 text-sm sm:grid-cols-2">
              <Link
                href="/explore"
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-brand-slate transition hover:bg-white/75 hover:text-brand-primary"
              >
                <Compass className="h-4 w-4 text-brand-primary" />
                Explore Live Pain Points
              </Link>
              <Link
                href="/compare"
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-brand-slate transition hover:bg-white/75 hover:text-brand-primary"
              >
                <BarChart3 className="h-4 w-4 text-brand-primary" />
                Competitor Gap Analysis
              </Link>
              <Link
                href="/submit"
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-brand-slate transition hover:bg-white/75 hover:text-brand-primary"
              >
                <FileText className="h-4 w-4 text-brand-primary" />
                Submitted Problems
              </Link>
              <Link
                href="/recommendations"
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-brand-slate transition hover:bg-white/75 hover:text-brand-primary"
              >
                <Globe className="h-4 w-4 text-brand-primary" />
                Personalized Matches
              </Link>
            </div>

            {/* Glowing Interactive GapPulse Hub Node attached to the right edge */}
            <motion.button
              type="button"
              onClick={() => setHubExpanded((v) => !v)}
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.95 }}
              aria-expanded={hubExpanded}
              aria-label="Toggle GapPulse Domain Hub"
              className="mt-5 mx-auto flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 border-sky-200/90 bg-gradient-to-br from-white via-sky-50 to-blue-100 text-center shadow-hub transition lg:absolute lg:-right-12 lg:top-1/2 lg:mt-0 lg:-translate-y-1/2 z-20"
            >
              <span className="font-display text-xs font-bold leading-tight text-brand-navy">
                GapPulse
                <br />
                Hub
              </span>
              <span className="mt-1 text-[10px] font-semibold text-brand-primary">
                {hubExpanded ? "Hide" : "Explore"}
              </span>
            </motion.button>
          </motion.section>

          {/* Animated Curved SVG Connectors + 6 Domain Cards (ONLY rendered after clicking Hub!) */}
          <AnimatePresence>
            {hubExpanded && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="mt-6 flex w-full flex-col items-center lg:ml-10 lg:mt-0 lg:w-auto lg:flex-row"
              >
                {/* Glowing curved connector SVG (desktop) */}
                <svg
                  width="92"
                  height="420"
                  viewBox="0 0 92 420"
                  fill="none"
                  className="hidden shrink-0 lg:block"
                  aria-hidden="true"
                >
                  {[35, 105, 175, 245, 315, 385].map((y, idx) => (
                    <motion.path
                      key={y}
                      d={`M 0 210 C 44 210, 44 ${y}, 92 ${y}`}
                      stroke="#7dd3fc"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.95 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.38, delay: idx * 0.04 }}
                      style={{ filter: "drop-shadow(0 0 6px rgba(56,189,248,0.85))" }}
                    />
                  ))}
                </svg>

                {/* 6 Frosted Glass Domain Cards */}
                <div className="grid w-full max-w-md grid-cols-1 gap-2.5 sm:grid-cols-2 lg:w-[330px] lg:grid-cols-1">
                  {HUB_DOMAINS.map((dom, idx) => {
                    const Icon = dom.icon;
                    const cnt = countForSlug(dom.slug);
                    return (
                      <motion.button
                        key={dom.slug}
                        type="button"
                        initial={{ opacity: 0, x: 24, y: 6 }}
                        animate={{ opacity: 1, x: 0, y: 0 }}
                        exit={{ opacity: 0, x: 18 }}
                        transition={{ duration: 0.28, delay: idx * 0.045 }}
                        onClick={() => router.push(`/explore?category=${dom.slug}`)}
                        className="glass-card-strong group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition hover:-translate-y-0.5 hover:bg-white"
                      >
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${dom.color}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-display text-sm font-bold text-brand-navy group-hover:text-brand-primary">
                              {dom.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-brand-primary">
                              {offline ? "—" : `${cnt} saved`}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <span className="truncate text-[11px] text-brand-muted">{dom.subtitle}</span>
                            <svg width="52" height="18" viewBox="0 0 52 18" className="shrink-0 opacity-80">
                              <path d={dom.spark} fill="none" stroke={dom.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Floating Friendly Robot Mascot (bottom-left) */}
        <Link
          href="/submit"
          className="group mt-10 flex items-center gap-3 self-start lg:fixed lg:bottom-6 lg:left-6 lg:mt-0 z-30"
          aria-label="Submit your own problem"
        >
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            className="h-20 w-20 overflow-hidden rounded-2xl border-2 border-white/80 bg-sky-100 shadow-xl transition group-hover:scale-105"
          >
            <img
              src="/images/robot-mascot.jpg"
              alt="GapPulse assistant robot"
              className="h-full w-full object-cover"
            />
          </motion.div>
          <div className="glass-card-strong max-w-[200px] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs font-medium text-brand-navy shadow-lg transition group-hover:bg-white">
            Want to add your own problem?{" "}
            <span className="font-bold text-brand-primary">Click on me!</span>
          </div>
        </Link>
      </main>

      {/* Honest Footer Statistics Ticker */}
      <footer className="relative z-10 mx-auto mb-5 w-full max-w-4xl px-4">
        <div className="glass-card rounded-2xl px-5 py-3 text-center text-xs text-brand-slate">
          <p className="font-medium text-brand-muted">
            Powered by You.com Web Search, Extract &amp; Research APIs • Public web intelligence &amp; community submissions
          </p>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 font-display font-semibold text-brand-navy">
            <span>
              {offline ? "Backend Offline" : `${stats?.total_opportunities ?? 0} Real Opportunities Saved`}
            </span>
            <span>
              {offline ? "—" : `${stats?.validated_opportunities ?? 0} Research-Validated`}
            </span>
            <Link href="/status" className="hover:underline">
              API Status:{" "}
              <span className={offline ? "text-rose-700" : stats?.you_api_configured ? "text-sky-700" : "text-amber-700"}>
                {offline
                  ? "Backend Offline"
                  : stats?.you_api_configured
                  ? "Key Set — Check Status"
                  : "Key Missing"}
              </span>
            </Link>
          </div>
        </div>
      </footer>

      {/* About Modal */}
      <AnimatePresence>
        {aboutOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAboutOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card-strong max-w-lg rounded-3xl p-6"
            >
              <h2 className="font-display text-2xl font-bold text-brand-navy">About GapPulse</h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-slate">
                <strong>Find the problem. Validate the gap. Connect the solution.</strong> GapPulse discovers real-world complaints and market inefficiencies from public web sources via You.com APIs alongside user-submitted problems.
              </p>
              <ul className="mt-4 space-y-2 text-xs text-brand-muted">
                <li>• Transparent scoring formula: 25% Evidence, 20% Demand, 20% Severity, 20% Market Gap, 15% Feasibility.</li>
                <li>• Strictly separates direct source excerpts from AI-generated summaries.</li>
                <li>• Never fabricates market sizes, upvotes, user handles, or competitor pricing.</li>
              </ul>
              <button
                type="button"
                onClick={() => setAboutOpen(false)}
                className="btn-primary mt-5 w-full"
              >
                Got it
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
