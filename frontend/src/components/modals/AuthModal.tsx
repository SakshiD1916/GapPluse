"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Mail, Sparkles, User, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    signInWithSupabase,
    signUpWithSupabase,
    signInDemo,
    hasSupabaseConfig,
  } = useApp();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "signin") {
        await signInWithSupabase(email, password);
      } else {
        await signUpWithSupabase(email, password, fullName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onClick={() => setAuthModalOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card-strong relative w-full max-w-md rounded-3xl p-6"
          >
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close sign in dialog"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="font-display text-2xl font-bold text-brand-navy">
              {mode === "signin" ? "Sign in to GapPulse" : "Create your account"}
            </h2>
            <p className="mt-1 text-sm text-brand-muted">
              Save opportunities, manage private submissions, and personalize recommendations.
            </p>

            {/* Mode Switch */}
            <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "signin" ? "bg-white text-brand-navy shadow-sm" : "text-brand-muted"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "signup" ? "bg-white text-brand-navy shadow-sm" : "text-brand-muted"
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {mode === "signup" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-brand-slate">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-xl border border-slate-200 bg-white/90 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-brand-slate">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-white/90 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-brand-slate">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-white/90 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
                {busy ? "Please wait..." : mode === "signin" ? "Sign In" : "Create Account"}
              </button>
            </form>

            {/* Clearly labeled local development sign-in option */}
            <div className="mt-5 border-t border-slate-200/80 pt-4">
              <button
                type="button"
                onClick={() => signInDemo("Mihira", "student@gappulse.dev")}
                className="btn-glass w-full justify-center py-2.5 text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand-primary" />
                Continue with Development Student Account
              </button>
              {!hasSupabaseConfig && (
                <p className="mt-2 text-center text-[11px] text-brand-muted">
                  Supabase Auth keys are not set in <code className="rounded bg-slate-100 px-1">.env.local</code>. Dev sign-in lets you test all protected workflows locally.
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
