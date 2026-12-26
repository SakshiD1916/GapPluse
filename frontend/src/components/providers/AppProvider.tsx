"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { addSaved, ApiError, fetchProfile, removeSaved, updateProfile } from "@/services/api";
import { hasSupabaseConfig, supabase } from "@/lib/supabase";
import type { UserProfile } from "@/types/gappulse";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  kind: "success" | "error" | "info";
}

interface AppContextValue {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  profileModalOpen: boolean;
  setProfileModalOpen: (open: boolean) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  signInWithSupabase: (email: string, password: string) => Promise<void>;
  signUpWithSupabase: (email: string, password: string, fullName: string) => Promise<void>;
  signInDemo: (name?: string, email?: string) => void;
  signOut: () => void;
  saveProfileChanges: (payload: {
    full_name: string;
    bio: string;
    interests: string[];
    skills: string[];
  }) => Promise<void>;
  compareIds: string[];
  toggleCompareId: (id: string) => void;
  removeCompareId: (id: string) => void;
  clearCompareIds: () => void;
  savedIds: string[];
  toggleSaved: (id: string) => Promise<void>;
  toast: (title: string, description?: string, kind?: ToastMessage["kind"]) => void;
  hasSupabaseConfig: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toast = useCallback((title: string, description?: string, kind: ToastMessage["kind"] = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, title, description, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Hydrate persisted client state and subscribe to Supabase Auth session changes
  useEffect(() => {
    try {
      const storedCompare = window.localStorage.getItem("gappulse_compare");
      const storedSaved = window.localStorage.getItem("gappulse_saved_local");
      if (storedCompare) setCompareIds(JSON.parse(storedCompare));
      if (storedSaved) setSavedIds(JSON.parse(storedSaved));
    } catch {
      // ignore corrupted local storage
    }

    if (supabase) {
      let mounted = true;
      supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        const session = data.session;
        if (session?.access_token) {
          setToken(session.access_token);
          window.localStorage.removeItem("gappulse_token");
        } else {
          // Allow explicit dev token only if no Supabase session exists
          const storedToken = window.localStorage.getItem("gappulse_token");
          if (storedToken && storedToken.startsWith("dev:")) {
            setToken(storedToken);
            const storedUser = window.localStorage.getItem("gappulse_user");
            if (storedUser) {
              try {
                setUser(JSON.parse(storedUser));
              } catch {
                // ignore
              }
            }
          } else {
            // Clear stale/expired non-dev token from legacy builds
            window.localStorage.removeItem("gappulse_token");
            setToken(null);
            setUser(null);
          }
        }
      });

      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        if (!mounted) return;
        if (event === "SIGNED_OUT" || !session) {
          const devToken = window.localStorage.getItem("gappulse_token");
          if (devToken && devToken.startsWith("dev:") && event !== "SIGNED_OUT") {
            return;
          }
          setToken(null);
          setUser(null);
          window.localStorage.removeItem("gappulse_token");
          window.localStorage.removeItem("gappulse_user");
          return;
        }
        if (session.access_token) {
          setToken(session.access_token);
          window.localStorage.removeItem("gappulse_token");
        }
      });

      return () => {
        mounted = false;
        listener.subscription.unsubscribe();
      };
    }

    try {
      const storedToken = window.localStorage.getItem("gappulse_token");
      const storedUser = window.localStorage.getItem("gappulse_user");
      if (storedToken && storedToken.startsWith("dev:")) setToken(storedToken);
      if (storedUser) setUser(JSON.parse(storedUser));
    } catch {
      // ignore corrupted local storage
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    fetchProfile()
      .then((prof) => {
        setUser(prof);
        window.localStorage.setItem("gappulse_user", JSON.stringify(prof));
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.kind === "auth_invalid" || err.kind === "auth_missing")) {
          // Clear invalid/expired session cleanly
          supabase?.auth.signOut().catch(() => {});
          setToken(null);
          setUser(null);
          window.localStorage.removeItem("gappulse_token");
          window.localStorage.removeItem("gappulse_user");
        }
      });
  }, [token]);

  const toggleSidebar = useCallback(() => setSidebarOpen((p) => !p), []);

  const signInDemo = useCallback(
    (name = "Mihira", email = "student@gappulse.dev") => {
      const devToken = `dev:demo-student-1:${email}`;
      const profile: UserProfile = {
        id: "demo-student-1",
        email,
        full_name: name,
        role: "user",
        bio: "Student builder exploring validated real-world gaps.",
        interests: ["EdTech", "HealthTech", "SaaS"],
        skills: ["Fullstack", "AI / ML", "UI / UX"],
      };
      setToken(devToken);
      setUser(profile);
      window.localStorage.setItem("gappulse_token", devToken);
      window.localStorage.setItem("gappulse_user", JSON.stringify(profile));
      setAuthModalOpen(false);
      toast("Signed in (Development Mode)", `Welcome back, ${name}!`, "success");
    },
    [toast]
  );

  const signInWithSupabase = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        throw new Error("Supabase is not configured yet. Use Development Sign-In or configure .env.local.");
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw new Error(error?.message || "Sign-in failed.");
      window.localStorage.removeItem("gappulse_token");
      setToken(data.session.access_token);
      setAuthModalOpen(false);
      toast("Signed in", "Authenticated with Supabase.", "success");
    },
    [toast]
  );

  const signUpWithSupabase = useCallback(
    async (email: string, password: string, fullName: string) => {
      if (!supabase) {
        throw new Error("Supabase is not configured yet. Use Development Sign-In or configure .env.local.");
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) throw new Error(error.message);
      if (data.session?.access_token) {
        window.localStorage.removeItem("gappulse_token");
        setToken(data.session.access_token);
        toast("Account created", "You are now signed in with Supabase.", "success");
      } else {
        toast("Account created", "Check your email to confirm your account.", "success");
      }
      setAuthModalOpen(false);
    },
    [toast]
  );

  const signOut = useCallback(async () => {
    try {
      await supabase?.auth.signOut();
    } catch {
      // still clear local state below
    }
    setToken(null);
    setUser(null);
    setSavedIds([]);
    window.localStorage.removeItem("gappulse_token");
    window.localStorage.removeItem("gappulse_user");
    window.localStorage.removeItem("gappulse_saved_local");
    toast("Signed out", "You have been logged out.", "info");
  }, [toast]);

  const saveProfileChanges = useCallback(
    async (payload: { full_name: string; bio: string; interests: string[]; skills: string[] }) => {
      const updatedLocal: UserProfile = {
        id: user?.id || "guest",
        email: user?.email || null,
        role: user?.role || "user",
        full_name: payload.full_name,
        bio: payload.bio,
        interests: payload.interests,
        skills: payload.skills,
      };
      if (token) {
        try {
          const remote = await updateProfile(payload);
          setUser(remote);
          window.localStorage.setItem("gappulse_user", JSON.stringify(remote));
          toast("Profile updated", "Your changes are saved to the database.", "success");
          setProfileModalOpen(false);
          return;
        } catch (err) {
          toast("Saved locally", err instanceof Error ? err.message : "Backend unavailable.", "info");
        }
      }
      setUser(updatedLocal);
      window.localStorage.setItem("gappulse_user", JSON.stringify(updatedLocal));
      toast("Profile updated", "Preferences updated for your session.", "success");
      setProfileModalOpen(false);
    },
    [token, user, toast]
  );

  const toggleCompareId = useCallback(
    (id: string) => {
      setCompareIds((prev) => {
        let next: string[];
        if (prev.includes(id)) {
          next = prev.filter((x) => x !== id);
        } else if (prev.length >= 3) {
          toast("Compare limit reached", "You can compare up to 3 opportunities at once.", "info");
          return prev;
        } else {
          next = [...prev, id];
          toast("Added to Compare", "Open Compare to evaluate side-by-side.", "success");
        }
        window.localStorage.setItem("gappulse_compare", JSON.stringify(next));
        return next;
      });
    },
    [toast]
  );

  const removeCompareId = useCallback((id: string) => {
    setCompareIds((prev) => {
      const next = prev.filter((x) => x !== id);
      window.localStorage.setItem("gappulse_compare", JSON.stringify(next));
      return next;
    });
  }, []);

  const clearCompareIds = useCallback(() => {
    setCompareIds([]);
    window.localStorage.setItem("gappulse_compare", JSON.stringify([]));
  }, []);

  const toggleSaved = useCallback(
    async (id: string) => {
      if (!token) {
        setAuthModalOpen(true);
        toast("Sign in required", "Sign in to save opportunities to your workspace.", "info");
        return;
      }
      const exists = savedIds.includes(id);
      try {
        if (exists) {
          await removeSaved(id);
        } else {
          await addSaved(id);
        }
        const next = exists ? savedIds.filter((x) => x !== id) : [...savedIds, id];
        setSavedIds(next);
        window.localStorage.setItem("gappulse_saved_local", JSON.stringify(next));
        toast(exists ? "Removed from Saved" : "Saved opportunity", undefined, "success");
      } catch (err) {
        if (err instanceof ApiError && (err.kind === "auth_invalid" || err.kind === "auth_missing")) {
          setAuthModalOpen(true);
          toast("Session expired", err.message, "error");
          return;
        }
        toast(
          "Could not update saved state",
          err instanceof Error ? err.message : "Backend request failed.",
          "error"
        );
      }
    },
    [savedIds, token, toast]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        authModalOpen,
        setAuthModalOpen,
        profileModalOpen,
        setProfileModalOpen,
        sidebarOpen,
        setSidebarOpen,
        toggleSidebar,
        signInWithSupabase,
        signUpWithSupabase,
        signInDemo,
        signOut,
        saveProfileChanges,
        compareIds,
        toggleCompareId,
        removeCompareId,
        clearCompareIds,
        savedIds,
        toggleSaved,
        toast,
        hasSupabaseConfig,
      }}
    >
      {children}

      {/* Global Toast Stack */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[120] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-white/70 bg-white/95 p-3.5 shadow-xl backdrop-blur-xl"
            >
              {t.kind === "success" && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />}
              {t.kind === "error" && <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />}
              {t.kind === "info" && <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-brand-navy">{t.title}</p>
                {t.description && <p className="mt-0.5 text-xs text-brand-muted">{t.description}</p>}
              </div>
              <button
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
