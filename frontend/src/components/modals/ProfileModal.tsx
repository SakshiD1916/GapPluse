"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Plus, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

const INTEREST_OPTIONS = ["EdTech", "HealthTech", "Fintech", "SaaS", "Civic Tech", "Logistics", "AgriTech"];
const SKILL_OPTIONS = ["Fullstack", "AI / ML", "UI / UX", "Mobile Development", "Backend", "Data Science"];

export function ProfileModal() {
  const {
    user,
    isAuthenticated,
    profileModalOpen,
    setProfileModalOpen,
    setAuthModalOpen,
    saveProfileChanges,
    signOut,
  } = useApp();

  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profileModalOpen) {
      setFullName(user?.full_name || "Guest Explorer");
      setBio(user?.bio || "");
      setInterests(user?.interests || ["EdTech", "SaaS"]);
      setSkills(user?.skills || ["Fullstack", "UI / UX"]);
    }
  }, [profileModalOpen, user]);

  function toggleItem(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveProfileChanges({ full_name: fullName.trim() || "Explorer", bio, interests, skills });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {profileModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex justify-end bg-slate-950/35 backdrop-blur-sm"
          onClick={() => setProfileModalOpen(false)}
        >
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card-strong flex h-full w-full max-w-md flex-col justify-between overflow-y-auto p-6"
          >
            <div>
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-brand-navy">Edit Profile</h2>
                  <p className="text-xs text-brand-muted">
                    {user?.email || "Not signed in — local preferences only"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close profile drawer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!isAuthenticated && (
                <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs text-brand-slate">
                  Sign in to sync your profile and saved opportunities with the database.
                  <button
                    type="button"
                    onClick={() => {
                      setProfileModalOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="mt-2 block font-semibold text-brand-primary hover:underline"
                  >
                    Open Sign In →
                  </button>
                </div>
              )}

              <form onSubmit={handleSave} className="mt-5 space-y-5">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-brand-slate">Display Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-brand-slate">Short Bio</label>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What kinds of problems do you enjoy solving?"
                    className="w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-brand-slate">Interests</label>
                  <div className="flex flex-wrap gap-2">
                    {INTEREST_OPTIONS.map((item) => {
                      const active = interests.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(interests, setInterests, item)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-brand-primary bg-brand-primary text-white shadow-sm"
                              : "border-slate-200 bg-white/80 text-brand-slate hover:bg-white"
                          }`}
                        >
                          {!active && <Plus className="h-3 w-3" />}
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-brand-slate">Skills</label>
                  <div className="flex flex-wrap gap-2">
                    {SKILL_OPTIONS.map((item) => {
                      const active = skills.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(skills, setSkills, item)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-sky-600 bg-sky-600 text-white shadow-sm"
                              : "border-slate-200 bg-white/80 text-brand-slate hover:bg-white"
                          }`}
                        >
                          {!active && <Plus className="h-3 w-3" />}
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button type="submit" disabled={saving} className="btn-primary w-full py-2.5">
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </form>
            </div>

            {isAuthenticated && (
              <div className="mt-6 border-t border-slate-200/70 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    setProfileModalOpen(false);
                  }}
                  className="btn-glass w-full text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
