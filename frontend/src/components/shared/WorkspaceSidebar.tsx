"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bookmark,
  Compass,
  GitCompareArrows,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { GapPulseLogo } from "@/components/shared/Logo";
import { useApp } from "@/components/providers/AppProvider";

// STRICT REQUIREMENT: Navigation contains ONLY these 5 items (NO Marketplace!).
const NAV_ITEMS = [
  { href: "/explore", label: "Explore", icon: Search },
  { href: "/recommendations", label: "Recommendations", icon: Compass },
  { href: "/compare", label: "Compare", icon: GitCompareArrows },
  { href: "/submit", label: "Submit a Problem", icon: Upload },
  { href: "/saved", label: "Saved", icon: Bookmark },
];

export function WorkspaceSidebar() {
  const pathname = usePathname();
  const { sidebarOpen, toggleSidebar, toast } = useApp();

  return (
    <motion.aside
      initial={false}
      animate={{ width: sidebarOpen ? 248 : 80 }}
      transition={{ duration: 0.24, ease: "easeInOut" }}
      className="glass-card-strong sticky top-4 hidden h-[calc(100vh-2rem)] shrink-0 flex-col justify-between overflow-hidden rounded-3xl p-4 lg:flex"
    >
      <div>
        <div className="mb-6 flex items-center justify-between overflow-hidden">
          {sidebarOpen ? (
            <GapPulseLogo onClick={toggleSidebar} showBadge />
          ) : (
            <div className="mx-auto">
              <GapPulseLogo onClick={toggleSidebar} showBadge={false} />
            </div>
          )}
        </div>

        <nav className="space-y-1.5" aria-label="Primary workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-brand-primary text-white shadow-md shadow-blue-600/25"
                    : "text-brand-slate hover:bg-white/80 hover:text-brand-navy"
                } ${!sidebarOpen ? "justify-center px-0" : ""}`}
                title={!sidebarOpen ? item.label : undefined}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {sidebarOpen && (
        <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white/90 to-blue-50/80 p-4 shadow-sm">
          <div className="mb-1 flex items-center gap-1.5 text-sm font-bold text-brand-navy">
            <Sparkles className="h-4 w-4 text-brand-primary" />
            Go Pro
          </div>
          <p className="mb-3 text-xs leading-relaxed text-brand-muted">
            Future tier: unlimited live You.com deep research runs and priority discovery queues.
          </p>
          <button
            type="button"
            onClick={() =>
              toast(
                "Pro Plan — Coming Soon",
                "GapPulse Pro is a planned future feature. Payments are not active in v1.0 Beta.",
                "info"
              )
            }
            className="btn-primary w-full py-2 text-xs"
          >
            Learn More →
          </button>
        </div>
      )}
    </motion.aside>
  );
}
