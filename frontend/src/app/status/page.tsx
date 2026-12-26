"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, RefreshCw, XCircle } from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import {
  DiagnosticsStatusResponse,
  fetchDiagnosticsStatus,
  runDiagnosticsTest,
} from "@/services/api";

export default function ApiStatusPage() {
  const [status, setStatus] = useState<DiagnosticsStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadStatus() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDiagnosticsStatus();
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach backend diagnostics endpoint.");
    } finally {
      setLoading(false);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setError(null);
    try {
      const data = await runDiagnosticsTest();
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed to reach backend.");
    } finally {
      setTesting(false);
    }
  }

  useEffect(() => {
    loadStatus();
  }, []);

  function StatusBadge({ value }: { value: "Connected" | "Failed" | "Not Tested" }) {
    if (value === "Connected") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> Connected
        </span>
      );
    }
    if (value === "Failed") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
          <XCircle className="h-3.5 w-3.5" /> Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
        <Clock className="h-3.5 w-3.5" /> Not Tested
      </span>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/explore" className="btn-glass px-3 py-2 text-xs">
              <ArrowLeft className="h-4 w-4" /> Explore
            </Link>
            <GapPulseLogo showBadge />
          </div>
          <HeaderUserControls showBell={false} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <div className="glass-card-strong rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-primary">
                Development-Only Diagnostics
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-brand-navy sm:text-3xl">
                API Connection Status
              </h1>
              <p className="mt-1 text-sm text-brand-muted">
                Tests each You.com API separately with a minimal request. API keys are never returned or displayed.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="btn-primary text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${testing ? "animate-spin" : ""}`} />
              {testing ? "Testing..." : "Test Connection"}
            </button>
          </div>

          {error && (
            <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {error}
            </div>
          )}

          {loading ? (
            <p className="mt-6 text-sm text-brand-muted">Checking backend status...</p>
          ) : status ? (
            <>
              <div className="mt-5 flex flex-wrap gap-3 text-xs text-brand-slate">
                <span className="rounded-full bg-white/90 px-3 py-1 border border-slate-200">
                  Environment: <strong>{status.environment}</strong>
                </span>
                <span className="rounded-full bg-white/90 px-3 py-1 border border-slate-200">
                  YDC_API_KEY in backend/.env:{" "}
                  <strong>{status.key_configured ? "Detected" : "Missing"}</strong>
                </span>
                {status.tested_at && (
                  <span className="rounded-full bg-white/90 px-3 py-1 border border-slate-200">
                    Last tested: <strong>{new Date(status.tested_at).toLocaleString()}</strong>
                  </span>
                )}
              </div>

              <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white/90">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-brand-muted">
                      <th className="px-4 py-3">API</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {status.services.map((svc) => (
                      <tr key={svc.service} className="border-b border-slate-100 last:border-b-0">
                        <td className="px-4 py-3 font-semibold text-brand-navy">{svc.service}</td>
                        <td className="px-4 py-3">
                          <StatusBadge value={svc.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-brand-slate">
                          <p>{svc.message}</p>
                          {(svc.error_category || svc.http_status || svc.latency_ms !== null) && (
                            <p className="mt-0.5 text-[11px] text-brand-muted">
                              {svc.error_category ? `Category: ${svc.error_category}` : ""}
                              {svc.http_status ? ` • HTTP ${svc.http_status}` : ""}
                              {svc.latency_ms !== null && svc.latency_ms !== undefined
                                ? ` • ${svc.latency_ms}ms`
                                : ""}
                            </p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}
