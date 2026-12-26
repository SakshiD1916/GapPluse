"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Info } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { fetchNotifications } from "@/services/api";

export function HeaderUserControls({ showBell = true }: { showBell?: boolean }) {
  const { user, setProfileModalOpen } = useApp();
  const [bellOpen, setBellOpen] = useState(false);
  const [notes, setNotes] = useState<
    Array<{ id: string; title: string; message: string; link_url?: string }>
  >([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!bellOpen) return;
    fetchNotifications().then(setNotes).catch(() => {});
  }, [bellOpen]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setBellOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const initial = (user?.full_name?.[0] || "M").toUpperCase();

  return (
    <div className="flex items-center gap-2.5" ref={ref}>
      {showBell && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setBellOpen((o) => !o)}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/70 bg-white/80 text-brand-slate shadow-sm transition hover:bg-white hover:text-brand-primary"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-brand-primary" />
          </button>

          {bellOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-white/80 bg-white/95 p-3 shadow-xl backdrop-blur-xl z-50">
              <p className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-brand-muted">
                Notifications
              </p>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {notes.map((n) => (
                  <div key={n.id} className="rounded-xl bg-slate-50/90 p-2.5 text-xs">
                    <div className="flex items-start gap-2">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-primary" />
                      <div>
                        <p className="font-semibold text-brand-navy">{n.title}</p>
                        <p className="mt-0.5 text-brand-muted">{n.message}</p>
                        {n.link_url && (
                          <Link
                            href={n.link_url}
                            onClick={() => setBellOpen(false)}
                            className="mt-1 inline-block font-semibold text-brand-primary hover:underline"
                          >
                            View →
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {notes.length === 0 && (
                  <p className="px-2 py-4 text-center text-xs text-brand-muted">All caught up.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setProfileModalOpen(true)}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white bg-gradient-to-br from-sky-100 to-blue-200 font-display text-sm font-bold text-brand-navy shadow-sm transition hover:scale-105 hover:shadow-md"
        aria-label="Edit profile"
        title={user ? `${user.full_name} — Edit profile` : "Edit profile"}
      >
        {initial}
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
      </button>
    </div>
  );
}
