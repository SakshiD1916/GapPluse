"use client";

import { Flame, Globe, MessageSquare, Newspaper, BookOpen, Code2, Sparkles, UserCheck } from "lucide-react";

export function PriorityBadge({ priority }: { priority: string }) {
  const styles =
    priority === "High"
      ? "bg-rose-50 text-rose-700 border-rose-200/80"
      : priority === "Medium"
      ? "bg-amber-50 text-amber-700 border-amber-200/80"
      : "bg-emerald-50 text-emerald-700 border-emerald-200/80";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles}`}>
      {priority} Priority
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const styles =
    difficulty === "Easy"
      ? "bg-teal-50 text-teal-700 border-teal-200/80"
      : difficulty === "Moderate"
      ? "bg-amber-50 text-amber-700 border-amber-200/80"
      : "bg-rose-50 text-rose-700 border-rose-200/80";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles}`}>
      {difficulty}
    </span>
  );
}

export function DemandBadge({ demand }: { demand: string }) {
  const styles =
    demand === "Very High" || demand === "High"
      ? "bg-blue-50 text-brand-primary border-blue-200/80"
      : demand === "Moderate"
      ? "bg-indigo-50 text-indigo-700 border-indigo-200/80"
      : "bg-slate-100 text-slate-600 border-slate-200/80";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles}`}>
      {(demand === "Very High" || demand === "High") && <Flame className="h-3 w-3" />}
      {demand} Demand
    </span>
  );
}

export function DataStatusBadge({ isDemo, status }: { isDemo?: boolean; status?: string }) {
  if (isDemo || status === "demo") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/90 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
        <Sparkles className="h-3 w-3" />
        Legacy Demo
      </span>
    );
  }
  if (status === "validated") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        Validated
      </span>
    );
  }
  if (status === "search_only") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
        Search Results — Not Yet Researched
      </span>
    );
  }
  if (status === "user_submitted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-brand-primary">
        <UserCheck className="h-3 w-3" />
        Submitted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      Preliminary
    </span>
  );
}

export function SourceIcon({ sourceType }: { sourceType?: string | null }) {
  switch (sourceType) {
    case "reddit":
    case "forum":
      return <MessageSquare className="h-3.5 w-3.5 text-orange-500" />;
    case "github":
      return <Code2 className="h-3.5 w-3.5 text-slate-800" />;
    case "news":
      return <Newspaper className="h-3.5 w-3.5 text-blue-600" />;
    case "research":
      return <BookOpen className="h-3.5 w-3.5 text-emerald-600" />;
    default:
      return <Globe className="h-3.5 w-3.5 text-brand-secondary" />;
  }
}

export function thumbnailPath(key?: string | null): string {
  const allowed = new Set([
    "thumb-hostel",
    "thumb-healthcare",
    "thumb-agriculture",
    "thumb-education",
    "thumb-tech",
    "thumb-civic",
  ]);
  const safe = key && allowed.has(key) ? key : "thumb-tech";
  return `/images/${safe}.jpg`;
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "Recently added";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
