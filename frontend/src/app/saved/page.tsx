"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookmarkX, GitCompareArrows, Search } from "lucide-react";
import { WorkspaceSidebar } from "@/components/shared/WorkspaceSidebar";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import { DifficultyBadge, PriorityBadge, thumbnailPath } from "@/components/shared/Badges";
import { useApp } from "@/components/providers/AppProvider";
import { fetchSaved } from "@/services/api";
import type { OpportunityCard } from "@/types/gappulse";

export default function SavedPage() {
  const { isAuthenticated, setAuthModalOpen, toggleSaved, toggleCompareId } = useApp();
  const [items, setItems] = useState<OpportunityCard[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);

  async function loadSaved() {
    if (!isAuthenticated) {
      setItems([]);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSaved();
      setItems(data);
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : "Could not load saved opportunities.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const filtered = items.filter((it) => {
    const matchesQ =
      !query.trim() ||
      it.title.toLowerCase().includes(query.toLowerCase()) ||
      it.summary.toLowerCase().includes(query.toLowerCase());
    const matchesCat = category === "all" || it.category_slug === category;
    return matchesQ && matchesCat;
  });

  return (
    <div className="mx-auto flex min-h-screen max-w-[1440px] gap-5 p-4 sm:p-5">
      <WorkspaceSidebar />

      <div className="glass-card flex min-w-0 flex-1 flex-col rounded-3xl p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <Link href="/explore" className="btn-glass text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back to Explore
          </Link>
          <HeaderUserControls />
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-brand-navy">Saved Opportunities</h1>
            <p className="mt-1 text-sm text-brand-muted">
              Your bookmarked market gaps synced from the database.
            </p>
          </div>
          {isAuthenticated && (
            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter saved..."
                  className="bg-transparent text-xs outline-none"
                />
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs outline-none"
              >
                <option value="all">All Domains</option>
                <option value="healthcare">Healthcare</option>
                <option value="education">Education</option>
                <option value="agriculture">Agriculture</option>
                <option value="technology">Technology / Science</option>
                <option value="political">Political / Civic</option>
                <option value="other">Other</option>
              </select>
            </div>
          )}
        </div>

        <div className="mt-6 flex-1">
          {!isAuthenticated ? (
            <div className="glass-card-strong rounded-3xl p-12 text-center">
              <h2 className="font-display text-xl font-bold text-brand-navy">Sign in to view Saved</h2>
              <p className="mt-2 text-sm text-brand-muted">
                Saved opportunities are securely stored per user account.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="btn-primary mt-5"
              >
                Sign In
              </button>
            </div>
          ) : error ? (
            <div className="glass-card-strong rounded-3xl border border-rose-200 bg-rose-50/90 p-10 text-center">
              <h2 className="font-display text-lg font-bold text-rose-800">Unable to load saved opportunities</h2>
              <p className="mt-1 text-sm text-rose-700">{error}</p>
            </div>
          ) : loading ? (
            <p className="py-12 text-center text-sm text-brand-muted">Loading your saved opportunities...</p>
          ) : filtered.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filtered.map((item) => (
                <article key={item.id} className="glass-card-strong flex flex-col gap-3 rounded-3xl p-4">
                  <div className="flex gap-3">
                    <img
                      src={thumbnailPath(item.thumbnail_key)}
                      alt={item.title}
                      className="h-20 w-24 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <Link href={`/problem/${item.id}`}>
                        <h3 className="line-clamp-2 font-display text-base font-bold text-brand-navy hover:text-brand-primary">
                          {item.title}
                        </h3>
                      </Link>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <PriorityBadge priority={item.priority} />
                        <DifficultyBadge difficulty={item.difficulty} />
                      </div>
                    </div>
                  </div>
                  <p className="line-clamp-2 text-xs text-brand-slate">{item.summary}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleSaved(item.id);
                          setItems((prev) => prev.filter((x) => x.id !== item.id));
                        }}
                        className="btn-glass px-2.5 py-1.5 text-xs text-rose-600"
                        title="Remove from saved"
                      >
                        <BookmarkX className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompareId(item.id)}
                        className="btn-glass px-2.5 py-1.5 text-xs"
                        title="Add to Compare"
                      >
                        <GitCompareArrows className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <Link href={`/report/${item.id}`} className="btn-glass px-3 py-1.5 text-xs">
                        Report
                      </Link>
                      <Link href={`/problem/${item.id}`} className="btn-primary px-3 py-1.5 text-xs">
                        Details →
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="glass-card-strong rounded-3xl p-12 text-center">
              <h2 className="font-display text-lg font-bold text-brand-navy">No saved opportunities yet</h2>
              <p className="mt-1 text-sm text-brand-muted">
                Bookmark opportunities in Explore to keep track of promising market gaps.
              </p>
              <Link href="/explore" className="btn-primary mt-4 text-xs">
                Explore Opportunities
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
