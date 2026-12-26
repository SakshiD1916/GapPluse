"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { HeaderUserControls } from "@/components/shared/ProfileAvatarButton";
import { useApp } from "@/components/providers/AppProvider";
import { createProblem } from "@/services/api";

const submitSchema = z.object({
  title: z.string().min(5, "Please enter a short title (at least 5 characters).").max(220),
  description: z.string().min(20, "Describe the problem in at least 20 characters.").max(5000),
  category_slug: z.string().min(1, "Select a domain."),
  priority: z.enum(["High", "Medium", "Low"]),
  difficulty: z.enum(["Easy", "Moderate", "Hard"]),
  affected_users: z.string().optional(),
  target_location: z.string().optional(),
  source_urls_text: z.string().optional(),
  visibility: z.enum(["public", "private"]),
  research_consent_given: z.boolean(),
});

type SubmitValues = z.infer<typeof submitSchema>;

export default function SubmitProblemPage() {
  const router = useRouter();
  const { isAuthenticated, setAuthModalOpen, toast } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SubmitValues>({
    resolver: zodResolver(submitSchema),
    defaultValues: {
      title: "",
      description: "",
      category_slug: "education",
      priority: "Medium",
      difficulty: "Moderate",
      visibility: "public",
      research_consent_given: false,
    },
  });

  const visibility = watch("visibility");

  async function onSubmit(values: SubmitValues) {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      toast("Sign in required", "Please sign in before submitting a problem.", "info");
      return;
    }
    setSubmitting(true);
    try {
      const urls = (values.source_urls_text || "")
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createProblem({
        title: values.title,
        description: values.description,
        category_slug: values.category_slug,
        priority: values.priority,
        difficulty: values.difficulty,
        affected_users: values.affected_users || undefined,
        target_location: values.target_location || undefined,
        source_urls: urls,
        visibility: values.visibility,
        research_consent_given: values.research_consent_given,
      });
      toast(
        "Problem submitted!",
        values.visibility === "public"
          ? "Your opportunity is now live in Explore."
          : "Saved privately to your account only.",
        "success"
      );
      router.push(`/problem/${created.id}`);
    } catch (err) {
      toast(
        "Submission error",
        err instanceof Error ? err.message : "Could not connect to FastAPI backend.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <GapPulseLogo showBadge />
          <nav className="hidden items-center gap-7 text-sm font-medium text-brand-slate md:flex">
            <Link href="/explore" className="hover:text-brand-primary">
              Explore
            </Link>
            <Link href="/recommendations" className="hover:text-brand-primary">
              For Builders
            </Link>
            <span className="border-b-2 border-brand-primary py-5 font-semibold text-brand-primary">
              Submit a Problem
            </span>
          </nav>
          <HeaderUserControls />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Link href="/explore" className="btn-glass mb-5 text-xs">
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </Link>

        <div className="glass-card-strong grid grid-cols-1 gap-8 rounded-3xl p-6 sm:p-8 lg:grid-cols-12">
          {/* Left Form Column */}
          <div className="lg:col-span-7">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-brand-primary shadow-sm">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-3xl font-bold text-brand-navy">Submit a Problem</h1>
                <p className="mt-1 text-sm text-brand-muted">
                  Have a real-world pain point in mind? Share it publicly or keep it private.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-brand-navy">Problem Title</label>
                <input
                  {...register("title")}
                  placeholder="e.g. Small clinic patients lack live token wait-time alerts"
                  className="w-full rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                />
                {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-brand-navy">
                  Detailed Description
                </label>
                <textarea
                  rows={5}
                  {...register("description")}
                  placeholder="Describe the pain point, who faces it, and any existing workarounds..."
                  className="w-full rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                />
                {errors.description && (
                  <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
                )}
              </div>

              {/* 3 Dropdowns matching reference image */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-navy">Domain</label>
                  <select
                    {...register("category_slug")}
                    className="w-full rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-sm outline-none focus:border-brand-blue"
                  >
                    <option value="healthcare">Healthcare</option>
                    <option value="education">Education</option>
                    <option value="agriculture">Agriculture</option>
                    <option value="technology">Technology / Science</option>
                    <option value="political">Political / Civic</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-navy">Priority</label>
                  <select
                    {...register("priority")}
                    className="w-full rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-sm outline-none focus:border-brand-blue"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-navy">Difficulty</label>
                  <select
                    {...register("difficulty")}
                    className="w-full rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-sm outline-none focus:border-brand-blue"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-navy">
                    Affected Users (optional)
                  </label>
                  <input
                    {...register("affected_users")}
                    placeholder="e.g. College students, wardens"
                    className="w-full rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-sm outline-none focus:border-brand-blue"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-navy">
                    Location / Target Market (optional)
                  </label>
                  <input
                    {...register("target_location")}
                    placeholder="e.g. India, Global"
                    className="w-full rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-sm outline-none focus:border-brand-blue"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-brand-navy">
                  Supporting Source URLs (optional, comma-separated)
                </label>
                <input
                  {...register("source_urls_text")}
                  placeholder="https://example.com/discussion"
                  className="w-full rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-sm outline-none focus:border-brand-blue"
                />
              </div>

              {/* Visibility & Consent */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white/70 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-brand-navy">Visibility</label>
                  <div className="flex gap-3 text-xs">
                    <label className="flex cursor-pointer items-center gap-1.5 font-medium text-brand-slate">
                      <input type="radio" value="public" {...register("visibility")} className="accent-brand-primary" />
                      Public (Explore)
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 font-medium text-brand-slate">
                      <input type="radio" value="private" {...register("visibility")} className="accent-brand-primary" />
                      <Lock className="h-3 w-3" /> Private
                    </label>
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs text-brand-slate">
                  <input
                    type="checkbox"
                    {...register("research_consent_given")}
                    className="mt-0.5 accent-brand-primary"
                  />
                  <span>
                    <strong className="text-brand-navy">AI Research Consent:</strong> Allow sending a sanitized description to You.com APIs to validate evidence &amp; competitors.
                    {visibility === "private" && (
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700">
                        <ShieldCheck className="h-3 w-3" /> Private problems are never sent without this checked.
                      </span>
                    )}
                  </span>
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <button type="submit" disabled={submitting} className="btn-primary px-7 py-3 text-sm">
                  {submitting ? "Submitting..." : "Submit"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Right 3D Megaphone Illustration Panel */}
          <div className="flex flex-col items-center justify-center rounded-3xl border border-white/80 bg-gradient-to-br from-sky-50/90 to-blue-100/70 p-6 text-center lg:col-span-5">
            <div className="overflow-hidden rounded-3xl shadow-lg">
              <img
                src="/images/megaphone-3d.jpg"
                alt="Submit your idea megaphone illustration"
                className="h-64 w-64 object-cover sm:h-72 sm:w-72"
              />
            </div>
            <div className="mt-6 flex items-center gap-2.5 rounded-2xl border border-white bg-white/90 px-4 py-3 shadow-md">
              <Sparkles className="h-5 w-5 shrink-0 text-sky-500" />
              <p className="font-display text-sm font-bold text-brand-navy">
                Your idea could be the next big thing!
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
