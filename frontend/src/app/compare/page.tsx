"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, X } from "lucide-react";
import { WorkspaceSidebar } from "@/components/shared/WorkspaceSidebar";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import {
  DifficultyBadge,
  PriorityBadge,
  SourceIcon,
} from "@/components/shared/Badges";
import { useApp } from "@/components/providers/AppProvider";
import { compareOpportunities, fetchOpportunities } from "@/services/api";
import type { CompareResponse, OpportunityCard } from "@/types/gappulse";

export default function ComparePage() {
  const { compareIds, toggleCompareId, removeCompareId } = useApp();
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [allOptions, setAllOptions] = useState<OpportunityCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchOpportunities({ page_size: 30 }).then(({ data }) => setAllOptions(data.items));
  }, []);

  useEffect(() => {
    if (compareIds.length === 0) {
      setResult(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    compareOpportunities(compareIds)
      .then(setResult)
      .catch((err) => {
        setResult(null);
        setError(err instanceof Error ? err.message : "Could not compare selected opportunities.");
      })
      .finally(() => setLoading(false));
  }, [compareIds]);

  const availableToAdd = allOptions.filter((o) => !compareIds.includes(o.id));

  return (
    <div className="mx-auto flex min-h-screen max-w-[1440px] gap-5 p-4 sm:p-5">
      <WorkspaceSidebar />

      <div className="glass-card flex min-w-0 flex-1 flex-col rounded-3xl p-5 sm:p-7">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <Link href="/explore" className="btn-glass text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <HeaderUserControls />
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-brand-navy">Compare Opportunities</h1>
            <p className="mt-1 text-sm text-brand-muted">
              Evaluate up to three problems side-by-side to find the most promising gap.
            </p>
          </div>

          {compareIds.length < 3 && availableToAdd.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) toggleCompareId(e.target.value);
                e.target.value = "";
              }}
              className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-brand-navy outline-none focus:border-brand-blue"
            >
              <option value="" disabled>
                + Add opportunity to compare ({compareIds.length}/3)
              </option>
              {availableToAdd.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title.slice(0, 56)}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Comparison Table */}
        <div className="glass-card-strong mt-6 overflow-x-auto rounded-3xl p-4 sm:p-5">
          {error ? (
            <p className="py-12 text-center text-sm text-rose-700">{error}</p>
          ) : loading ? (
            <p className="py-12 text-center text-sm text-brand-muted">Comparing selected opportunities...</p>
          ) : result && result.items.length > 0 ? (
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="w-44 py-3 pr-4 font-display text-xs font-bold uppercase tracking-wider text-brand-muted">
                    Criteria
                  </th>
                  {result.items.map((item) => (
                    <th key={item.id} className="min-w-[200px] px-4 py-3 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/problem/${item.id}`}
                          className="flex items-start gap-2 font-display text-sm font-bold leading-snug text-brand-navy hover:text-brand-primary"
                        >
                          <SourceIcon sourceType={item.primary_source_type} />
                          <span>{item.title}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeCompareId(item.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label={`Remove ${item.title}`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Priority</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5">
                      <PriorityBadge priority={it.priority} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Demand</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5">
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-brand-primary">
                        {it.demand_level}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Difficulty</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5">
                      <DifficultyBadge difficulty={it.difficulty} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Evidence Strength</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5 font-medium text-brand-navy">
                      {it.evidence_strength} ({it.sources_count} source{it.sources_count === 1 ? "" : "s"})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Existing Solutions</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5 text-brand-slate">
                      {it.existing_solutions_label}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Competition</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5 text-brand-slate">
                      {it.competition_level}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Gap Score</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5 font-display text-base font-bold text-brand-primary">
                      {it.gap_score != null ? `${it.gap_score.toFixed(1)} / 100` : "N/A"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-semibold text-brand-slate">Validation Status</td>
                  {result.items.map((it) => (
                    <td key={it.id} className="px-4 py-3.5 capitalize text-brand-slate">
                      {it.is_demo ? "Demo Preview" : it.validation_status}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          ) : (
            <div className="py-12 text-center">
              <p className="font-display text-lg font-bold text-brand-navy">No opportunities selected</p>
              <p className="mt-1 text-sm text-brand-muted">
                Pick up to three opportunities from the dropdown above or from Explore.
              </p>
              <Link href="/explore" className="btn-primary mt-4 text-xs">
                Browse Explore
              </Link>
            </div>
          )}
        </div>

        {/* Recommendation Banner */}
        {result && result.recommended_id && (
          <div className="mt-5 flex flex-col justify-between gap-4 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/95 via-white/90 to-sky-50/90 p-5 shadow-sm sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-brand-primary">Recommendation</p>
                <p className="mt-0.5 text-sm text-brand-navy">{result.recommendation_summary}</p>
                {result.trade_offs.length > 0 && (
                  <p className="mt-1 text-xs text-brand-muted">
                    Trade-off: {result.trade_offs[0]}
                  </p>
                )}
              </div>
            </div>

            <Link
              href={`/problem/${result.recommended_id}`}
              className="btn-primary shrink-0 text-xs"
            >
              Open Recommended →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
