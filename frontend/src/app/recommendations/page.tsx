"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  RefreshCw,
  X,
} from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import { DifficultyBadge } from "@/components/shared/Badges";
import { useApp } from "@/components/providers/AppProvider";
import {
  fetchOpportunities,
  fetchRecommendations,
  fetchSaved,
  updatePreferences,
} from "@/services/api";
import type { OpportunityCard, RecommendationItem, UserPreferences } from "@/types/gappulse";

const ALL_INTERESTS = ["EdTech", "HealthTech", "Fintech", "SaaS", "Civic Tech", "Logistics", "AgriTech", "Agriculture", "Education", "Healthcare"];
const ALL_SKILLS = ["Fullstack", "AI / ML", "UI / UX", "Mobile Development", "Backend", "Data Science", "IoT", "DevOps"];
const ALL_TECHS = ["Python", "React", "TypeScript", "Next.js", "FastAPI", "PostgreSQL", "Supabase", "Node.js", "Flutter"];

interface TagFilterInputProps {
  label: string;
  placeholder: string;
  suggestions: string[];
  selected: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
  onQueryChange?: (q: string) => void;
}

function TagFilterInput({
  label,
  placeholder,
  suggestions,
  selected,
  onAdd,
  onRemove,
  onQueryChange,
}: TagFilterInputProps) {
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);

  const trimmed = input.trim();
  const filteredSuggestions = suggestions.filter(
    (item) =>
      !selected.some((s) => s.toLowerCase() === item.toLowerCase()) &&
      (trimmed === "" || item.toLowerCase().includes(trimmed.toLowerCase()))
  );

  function addTag(raw: string) {
    const clean = raw.trim();
    if (!clean) return;
    if (!selected.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onAdd(clean);
    }
    setInput("");
    onQueryChange?.("");
    setOpen(false);
  }

  return (
    <div className="relative">
      <p className="mb-2 text-xs font-bold text-brand-navy">{label}</p>
      <input
        type="text"
        value={input}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setInput(e.target.value);
          onQueryChange?.(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (filteredSuggestions.length > 0 && trimmed) {
              const exact = filteredSuggestions.find(
                (s) => s.toLowerCase() === trimmed.toLowerCase()
              );
              addTag(exact || trimmed);
            } else {
              addTag(trimmed);
            }
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs text-brand-navy outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
      />
      {open && filteredSuggestions.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-40 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {filteredSuggestions.slice(0, 6).map((item) => (
            <li key={item}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addTag(item);
                }}
                className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-brand-slate hover:bg-blue-50 hover:text-brand-primary"
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {selected.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onRemove(tag)}
              className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-medium text-brand-navy shadow-sm transition hover:border-rose-200 hover:bg-rose-50"
              title={`Remove ${tag}`}
            >
              {tag}
              <X className="h-3 w-3 text-slate-400" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RecommendationsPage() {
  const { isAuthenticated, savedIds, toggleSaved, toast } = useApp();
  const [tab, setTab] = useState<"recommended" | "saved" | "recent">("recommended");
  const [prefs, setPrefs] = useState<UserPreferences>({
    interests: ["EdTech", "HealthTech", "Fintech"],
    skills: ["Fullstack", "AI / ML", "UI / UX"],
    preferred_technologies: ["Python", "React", "TypeScript"],
    budget_min: 500,
    budget_max: 5000,
    currency: "USD",
    preferred_country: "IN",
  });
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [savedItems, setSavedItems] = useState<OpportunityCard[]>([]);
  const [recentItems, setRecentItems] = useState<OpportunityCard[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveQueries, setLiveQueries] = useState({ interests: "", skills: "", preferred_technologies: "" });

  async function loadAll() {
    setLoading(true);
    const [r, recent] = await Promise.all([
      fetchRecommendations(),
      fetchOpportunities({ sort: "latest", page_size: 6 }),
    ]);
    setRecs(r.items);
    setTotalMatches(r.total_matches);
    setPrefs(r.preferences);
    setRecentItems(recent.data.items);
    if (isAuthenticated) {
      fetchSaved().then(setSavedItems).catch(() => {});
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  function addPrefTag(key: "interests" | "skills" | "preferred_technologies", value: string) {
    setPrefs((prev) => {
      if (prev[key].some((x) => x.toLowerCase() === value.toLowerCase())) return prev;
      return { ...prev, [key]: [...prev[key], value] };
    });
  }

  function removePrefTag(key: "interests" | "skills" | "preferred_technologies", value: string) {
    setPrefs((prev) => ({
      ...prev,
      [key]: prev[key].filter((x) => x !== value),
    }));
  }

  // Dynamically filter recommendation cards as tags are typed, added, or removed
  const activeInterests = [
    ...prefs.interests,
    ...(liveQueries.interests.trim() ? [liveQueries.interests.trim()] : []),
  ].map((s) => s.toLowerCase());
  const activeSkills = [
    ...prefs.skills,
    ...(liveQueries.skills.trim() ? [liveQueries.skills.trim()] : []),
  ].map((s) => s.toLowerCase());
  const activeTechs = [
    ...prefs.preferred_technologies,
    ...(liveQueries.preferred_technologies.trim() ? [liveQueries.preferred_technologies.trim()] : []),
  ].map((s) => s.toLowerCase());

  const hasActiveTypedQuery = Boolean(
    liveQueries.interests.trim() ||
      liveQueries.skills.trim() ||
      liveQueries.preferred_technologies.trim()
  );

  const visibleRecs = recs.filter((rec) => {
    if (activeInterests.length === 0 && activeSkills.length === 0 && activeTechs.length === 0) {
      return true;
    }
    const opp = rec.opportunity;
    const interestHay = `${opp.category_label} ${opp.title} ${opp.summary} ${(opp.tags || []).join(" ")}`.toLowerCase();
    const skillHay = `${(opp.required_skills || []).join(" ")} ${opp.title} ${opp.summary}`.toLowerCase();
    const techHay = `${(opp.suggested_tech || []).join(" ")} ${opp.title} ${opp.summary}`.toLowerCase();

    const matchesInterest = activeInterests.some((t) => interestHay.includes(t));
    const matchesSkill = activeSkills.some((t) => skillHay.includes(t));
    const matchesTech = activeTechs.some((t) => techHay.includes(t));

    if (hasActiveTypedQuery) {
      const qI = liveQueries.interests.trim().toLowerCase();
      const qS = liveQueries.skills.trim().toLowerCase();
      const qT = liveQueries.preferred_technologies.trim().toLowerCase();
      return (!qI || interestHay.includes(qI)) && (!qS || skillHay.includes(qS)) && (!qT || techHay.includes(qT));
    }
    return matchesInterest || matchesSkill || matchesTech;
  });

  const displayMatchesCount =
    activeInterests.length === 0 && activeSkills.length === 0 && activeTechs.length === 0
      ? totalMatches
      : visibleRecs.length;

  async function handleRefresh() {
    setRefreshing(true);
    try {
      if (isAuthenticated) {
        await updatePreferences(prefs);
      }
      await loadAll();
      toast(
        "Recommendations refreshed",
        isAuthenticated ? "Preferences saved to database." : "Sign in to persist preferences.",
        "success"
      );
    } catch (err) {
      toast("Refresh note", err instanceof Error ? err.message : "Could not save preferences.", "info");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <GapPulseLogo showBadge />
          <HeaderUserControls />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <Link href="/explore" className="btn-glass mb-5 text-xs">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Requirements Panel */}
          <aside className="glass-card-strong h-fit space-y-5 rounded-3xl p-5 lg:col-span-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-navy">Your Requirements</h1>
              <p className="text-xs text-brand-muted">
                Set parameters to match real opportunities to your goals.
              </p>
            </div>

            {/* Interests */}
            <TagFilterInput
              label="Interests"
              placeholder="Type an interest and press Enter..."
              suggestions={ALL_INTERESTS}
              selected={prefs.interests}
              onAdd={(tag) => addPrefTag("interests", tag)}
              onRemove={(tag) => removePrefTag("interests", tag)}
              onQueryChange={(q) => setLiveQueries((prev) => ({ ...prev, interests: q }))}
            />

            {/* Skills */}
            <TagFilterInput
              label="Skills"
              placeholder="Type a skill and press Enter..."
              suggestions={ALL_SKILLS}
              selected={prefs.skills}
              onAdd={(tag) => addPrefTag("skills", tag)}
              onRemove={(tag) => removePrefTag("skills", tag)}
              onQueryChange={(q) => setLiveQueries((prev) => ({ ...prev, skills: q }))}
            />

            {/* Budget */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold text-brand-navy">Budget</span>
                <span className="font-semibold text-brand-primary">
                  {prefs.currency} {prefs.budget_min.toLocaleString()} – {prefs.budget_max.toLocaleString()}
                </span>
              </div>
              <div className="space-y-2">
                <input
                  type="range"
                  min={0}
                  max={10000}
                  step={250}
                  value={prefs.budget_max}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      budget_max: Math.max(p.budget_min, Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-brand-primary"
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <select
                    value={prefs.currency}
                    onChange={(e) => setPrefs((p) => ({ ...p, currency: e.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                  <span className="text-[11px] text-brand-muted">Max build budget</span>
                </div>
              </div>
            </div>

            {/* Preferred Technologies */}
            <TagFilterInput
              label="Preferred Technologies"
              placeholder="Type a technology and press Enter..."
              suggestions={ALL_TECHS}
              selected={prefs.preferred_technologies}
              onAdd={(tag) => addPrefTag("preferred_technologies", tag)}
              onRemove={(tag) => removePrefTag("preferred_technologies", tag)}
              onQueryChange={(q) => setLiveQueries((prev) => ({ ...prev, preferred_technologies: q }))}
            />

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="btn-glass w-full justify-center text-xs font-semibold text-brand-primary"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh Recommendations
            </button>

            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 text-center text-xs font-semibold text-brand-navy">
              Matching Gaps: <span className="text-brand-primary">{displayMatchesCount}</span> active opportunities found
            </div>
          </aside>

          {/* Right Matches Panel */}
          <section className="glass-card rounded-3xl p-5 lg:col-span-8">
            <div className="mb-5 flex flex-wrap gap-2">
              {(
                [
                  ["recommended", "Recommended for You"],
                  ["saved", "Saved"],
                  ["recent", "Recent"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    tab === k
                      ? "bg-brand-primary text-white shadow-sm"
                      : "bg-white/75 text-brand-slate hover:bg-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {loading ? (
              <p className="py-12 text-center text-sm text-brand-muted">Loading recommendations...</p>
            ) : tab === "recommended" ? (
              <div className="space-y-4">
                {visibleRecs.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-brand-muted">
                    No opportunities match your current filter tags. Try removing a chip or typing a broader term.
                  </div>
                )}
                {visibleRecs.map((rec) => {
                  const opp = rec.opportunity;
                  const isSaved = opp.is_saved || savedIds.includes(opp.id);
                  return (
                    <article
                      key={opp.id}
                      className="glass-card-strong rounded-2xl p-5 transition hover:-translate-y-0.5 hover:bg-white"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <Link href={`/problem/${opp.id}`}>
                          <h2 className="font-display text-lg font-bold text-brand-navy hover:text-brand-primary">
                            {opp.title}
                          </h2>
                        </Link>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-brand-primary px-2.5 py-0.5 text-xs font-semibold text-white">
                            {opp.category_label}
                          </span>
                          <DifficultyBadge difficulty={opp.difficulty} />
                        </div>
                      </div>

                      <p className="mt-1.5 text-sm text-brand-slate">{opp.summary}</p>
                      <p className="mt-1 text-xs italic text-brand-muted">{rec.match_reason}</p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-medium text-brand-muted">Matching:</span>
                          {rec.matching_interests.length > 0 && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-brand-slate">
                              Interests: {rec.matching_interests.join(", ")}
                            </span>
                          )}
                          {rec.matching_skills.length > 0 && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-brand-slate">
                              Skills: {rec.matching_skills.join(", ")}
                            </span>
                          )}
                          {rec.matching_technologies.length > 0 && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-brand-slate">
                              Tech: {rec.matching_technologies.join(", ")}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleSaved(opp.id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-brand-slate hover:bg-slate-50"
                            title="Save opportunity"
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-500 text-amber-600" : ""}`} />
                          </button>
                          <Link
                            href={`/report/${opp.id}`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary hover:underline"
                          >
                            Generate Report <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : tab === "saved" ? (
              savedItems.length > 0 ? (
                <div className="space-y-3">
                  {savedItems.map((opp) => (
                    <div key={opp.id} className="glass-card-strong flex items-center justify-between gap-3 rounded-2xl p-4">
                      <div>
                        <Link href={`/problem/${opp.id}`} className="font-display font-bold text-brand-navy hover:text-brand-primary">
                          {opp.title}
                        </Link>
                        <p className="text-xs text-brand-muted">{opp.category_label} • {opp.priority} Priority</p>
                      </div>
                      <Link href={`/report/${opp.id}`} className="btn-glass text-xs">
                        Report →
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-brand-muted">
                  {isAuthenticated
                    ? "You have not saved any opportunities yet."
                    : "Sign in to view your saved opportunities."}
                </div>
              )
            ) : (
              <div className="space-y-3">
                {recentItems.map((opp) => (
                  <div key={opp.id} className="glass-card-strong flex items-center justify-between gap-3 rounded-2xl p-4">
                    <div>
                      <Link href={`/problem/${opp.id}`} className="font-display font-bold text-brand-navy hover:text-brand-primary">
                        {opp.title}
                      </Link>
                      <p className="text-xs text-brand-muted">{opp.category_label} • {opp.difficulty}</p>
                    </div>
                    <Link href={`/problem/${opp.id}`} className="btn-glass text-xs">
                      View →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
