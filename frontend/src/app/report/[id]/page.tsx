"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Lightbulb,
  RefreshCw,
  Settings2,
  Shield,
  Target,
  TrendingUp,
} from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import { useApp } from "@/components/providers/AppProvider";
import {
  fetchReport,
  generateReport,
  getReportPdfDownloadUrl,
} from "@/services/api";
import type { ReportData } from "@/types/gappulse";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";
  const { toast } = useApp();

  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    fetchReport(id).then(({ data, offline: isOff, error }) => {
      setReport(data);
      setOffline(isOff);
      setLoadError(error || null);
      setLoading(false);
    });
  }, [id]);

  async function handleDownloadPdf() {
    if (offline) {
      toast(
        "Backend offline — using print preview",
        "Start FastAPI on port 8000 for ReportLab PDF downloads.",
        "info"
      );
      window.print();
      return;
    }
    setGenerating(true);
    try {
      const updated = await generateReport(id);
      setReport(updated);
      window.open(getReportPdfDownloadUrl(id), "_blank", "noopener,noreferrer");
      toast("PDF Report Ready", "Downloading generated ReportLab PDF.", "success");
    } catch (err) {
      toast("PDF Error", err instanceof Error ? err.message : "Could not generate PDF.", "error");
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="glass-card rounded-3xl px-8 py-6 font-display text-lg font-semibold text-brand-navy">
          Preparing GapPulse Report...
        </div>
      </div>
    );
  }

  if (!report || !report.opportunity) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6">
        <div className="glass-card-strong max-w-md rounded-3xl p-8 text-center">
          <h1 className="font-display text-xl font-bold text-brand-navy">Report unavailable</h1>
          <p className="mt-2 text-sm text-brand-muted">
            {loadError || "This opportunity could not be loaded from the backend database."}
          </p>
          <Link href="/explore" className="btn-primary mt-5 text-xs">
            Back to Explore
          </Link>
        </div>
      </div>
    );
  }

  const opp = report.opportunity;
  const score = opp.score;
  const analysis = opp.analysis;
  const gapValue = score ? Math.round(score.total_score) : null;
  const demandMatch = score ? Math.round(score.demand_score) : null;
  const feasibilityValue = score ? Math.round(score.feasibility_score) : null;

  const gaugePct = gapValue !== null ? Math.min(100, Math.max(0, gapValue)) : 0;
  const circ = 2 * Math.PI * 66;
  const dashOffset = circ - (circ * gaugePct) / 100;

  const demandPie = [
    { name: "Demand Signal", value: demandMatch ?? 0 },
    { name: "Remaining", value: Math.max(0, 100 - (demandMatch ?? 0)) },
  ];

  const feasibilityData =
    analysis?.feasibility_timeline && analysis.feasibility_timeline.length > 0
      ? analysis.feasibility_timeline
      : [
          { phase: "Discovery", readiness: 30 },
          { phase: "Prototype", readiness: 55 },
          { phase: "MVP", readiness: feasibilityValue ?? 60 },
        ];

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navbar (NO avatars/people inside the report body!) */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href={`/problem/${opp.id}`} className="btn-glass px-3 py-2 text-xs">
              <ArrowLeft className="h-4 w-4" /> Back
            </Link>
            <GapPulseLogo showBadge />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={generating}
              className="btn-primary text-xs sm:text-sm"
            >
              {generating ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {generating ? "Generating PDF..." : "Download PDF"}
            </button>
            <HeaderUserControls showBell={false} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <p className="mb-4 text-center text-xs font-medium text-blue-50/90">
          Reports / Competitor Analysis / Document #{report.document_code}
          {opp.is_demo ? " • ILLUSTRATIVE DEMO DATA" : ""}
        </p>

        {/* 3-Column Bento Report Layout */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            {/* Top-Left: Executive Summary */}
            <section className="glass-card-strong rounded-3xl p-5">
              <div className="mb-3 flex items-center gap-2 font-display text-base font-bold text-brand-navy">
                <Target className="h-4.5 w-4.5 text-brand-primary" />
                Executive Summary
              </div>

              <div className="flex items-center gap-4">
                <div className="h-24 w-24 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={demandPie}
                        innerRadius={30}
                        outerRadius={42}
                        startAngle={90}
                        endAngle={-270}
                        dataKey="value"
                        stroke="none"
                      >
                        <Cell fill="#1D4ED8" />
                        <Cell fill="#E2E8F0" />
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div>
                  <p className="font-display text-3xl font-bold text-brand-primary">
                    {demandMatch !== null ? `${demandMatch}%` : "N/A"}
                  </p>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                    Demand Match • {score?.is_provisional ? "Provisional" : "Verified"}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                  Key Takeaways
                </p>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-brand-slate">
                  {(analysis?.key_takeaways || [opp.summary]).slice(0, 3).map((t, i) => (
                    <li key={i}>• {t}</li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Bottom-Left: Technical Feasibility */}
            <section className="glass-card-strong flex-1 rounded-3xl p-5">
              <div className="mb-1 flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-base font-bold text-brand-navy">
                  <Settings2 className="h-4.5 w-4.5 text-brand-primary" />
                  Technical Feasibility
                </div>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-brand-primary">
                  AI Estimate
                </span>
              </div>

              <div className="mt-3 h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={feasibilityData}>
                    <defs>
                      <linearGradient id="feasGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.04} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="phase" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} hide />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="readiness"
                      stroke="#1D4ED8"
                      strokeWidth={2.5}
                      fill="url(#feasGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-white/80 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-brand-muted">Difficulty</p>
                  <p className="mt-0.5 font-bold text-brand-navy">{opp.difficulty}</p>
                </div>
                <div className="rounded-xl bg-white/80 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-brand-muted">Schedule</p>
                  <p className="mt-0.5 font-bold text-brand-navy">
                    {analysis?.mvp_schedule ? analysis.mvp_schedule.split("(")[0] : "Pending research"}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl bg-white/80 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-brand-muted">Key Risks</p>
                  <p className="mt-0.5 text-brand-slate">
                    {analysis?.mvp_risks?.[0] || "Insufficient risk assessment data yet."}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Center Tall Card — Radial Gap Score */}
          <section className="glass-card-strong flex flex-col items-center justify-between rounded-3xl p-6 text-center lg:col-span-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-brand-navy sm:text-3xl">
                GAPPULSE REPORT
              </h1>
              <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Competitor Analysis &amp; Gap Report
              </p>
              <p className="mt-3 text-sm font-semibold text-brand-primary">{opp.title}</p>
            </div>

            {/* Glowing Radial Gauge */}
            <div className="relative my-6 flex h-44 w-44 items-center justify-center">
              <svg width="168" height="168" viewBox="0 0 168 168" className="-rotate-90">
                <circle cx="84" cy="84" r="66" stroke="#E2E8F0" strokeWidth="14" fill="none" />
                <circle
                  cx="84"
                  cy="84"
                  r="66"
                  stroke="url(#gpGaugeGrad)"
                  strokeWidth="14"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                  style={{ filter: "drop-shadow(0 0 10px rgba(37,99,235,0.45))" }}
                />
                <defs>
                  <linearGradient id="gpGaugeGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" />
                    <stop offset="100%" stopColor="#1D4ED8" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-4xl font-bold text-brand-primary">
                  {gapValue !== null ? gapValue : "—"}
                  <span className="text-base font-medium text-brand-muted"> /100</span>
                </span>
                <span className="text-xs font-semibold text-brand-slate">Gap Score</span>
              </div>
            </div>

            <div className="w-full">
              <p className="font-display text-xs font-bold uppercase tracking-wider text-brand-navy">
                Opportunity Gap Score
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px]">
                <span className="rounded-full bg-blue-50 px-3 py-1 font-bold text-brand-primary">
                  Market Need: {opp.demand_level.toUpperCase()}
                </span>
                <span className="rounded-full bg-teal-50 px-3 py-1 font-bold text-teal-700">
                  Competition: {(score?.competition_level || "Unknown").toUpperCase()}
                </span>
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-200/70 pt-5 text-left text-xs">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                  <div>
                    <p className="font-bold text-brand-navy">Verified Sources</p>
                    <p className="text-brand-muted">
                      {opp.sources_count} source record(s) linked ({score?.evidence_confidence || "Provisional"} confidence)
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                  <div>
                    <p className="font-bold text-brand-navy">Gap Opportunity</p>
                    <p className="text-brand-muted">
                      {analysis?.evidence_backed_gaps?.[0] || "Deep gap analysis pending."}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                  <div>
                    <p className="font-bold text-brand-navy">Decision Status</p>
                    <p className="text-brand-muted">
                      {opp.is_demo
                        ? "Demo preview — run live You.com Research before building."
                        : opp.validation_status === "validated"
                        ? "Research-backed market gap ready for validation pilot."
                        : "Preliminary signal — gather more independent evidence."}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-5 text-[10px] text-brand-muted">
              Generated via GapPulse • Transparent formula: 0.25E + 0.20D + 0.20S + 0.20G + 0.15F
            </p>
          </section>

          {/* Right Column */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            {/* Top-Right: Market Potential (STRICTLY NO FABRICATED TAM!) */}
            <section className="glass-card-strong rounded-3xl p-5">
              <div className="mb-3 flex items-center gap-2 font-display text-base font-bold text-brand-navy">
                <CircleDollarSign className="h-4.5 w-4.5 text-brand-primary" />
                Market Potential
              </div>

              {analysis?.tam_verified && analysis.tam_estimate_label ? (
                <div>
                  <p className="font-display text-3xl font-bold text-brand-navy">
                    {analysis.tam_estimate_label}
                  </p>
                  <p className="mt-1 text-xs text-brand-muted">{analysis.tam_methodology}</p>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-5 text-center">
                  <p className="font-display text-sm font-bold text-brand-navy">
                    Insufficient verified market-size data.
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-brand-muted">
                    GapPulse never fabricates TAM or cash-flow forecasts. Connect You.com Research API to attach source-backed market reports.
                  </p>
                </div>
              )}

              {analysis?.willingness_to_pay_notes && (
                <p className="mt-3 text-xs text-brand-slate">
                  <strong>Willingness to pay:</strong> {analysis.willingness_to_pay_notes}
                </p>
              )}
            </section>

            {/* Bottom-Right: Competitor Breakdown */}
            <section className="glass-card-strong flex-1 rounded-3xl p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-base font-bold text-brand-navy">
                  <Shield className="h-4.5 w-4.5 text-brand-primary" />
                  Competitor Breakdown
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-brand-slate">
                  {opp.competitors.length} Found
                </span>
              </div>

              {opp.competitors.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] uppercase text-brand-muted">
                        <th className="pb-2 pr-2">Solution</th>
                        <th className="pb-2 pr-2">Limitations</th>
                        <th className="pb-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {opp.competitors.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-2 font-semibold text-brand-navy">{c.name}</td>
                          <td className="py-2.5 pr-2 text-brand-slate">
                            {c.limitations[0] || "Not documented"}
                          </td>
                          <td className="py-2.5">
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-brand-primary">
                              {c.action_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-center text-xs text-brand-muted">
                  No verified competitors stored yet.
                </p>
              )}

              {analysis?.mvp_concept && (
                <div className="mt-4 rounded-2xl bg-blue-50/75 p-3.5 text-xs">
                  <p className="font-bold text-brand-primary">Suggested MVP Concept (AI Estimate)</p>
                  <p className="mt-1 text-brand-slate">{analysis.mvp_concept}</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
