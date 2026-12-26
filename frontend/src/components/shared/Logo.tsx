"use client";

import Link from "next/link";

interface LogoProps {
  onClick?: () => void;
  showBadge?: boolean;
  href?: string;
}

export function GapPulseLogo({ onClick, showBadge = true, href = "/" }: LogoProps) {
  const inner = (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Hexagonal Pulse Emblem */}
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-sm"
        aria-hidden="true"
      >
        <path
          d="M20 2.5L35.155 11.25V28.75L20 37.5L4.845 28.75V11.25L20 2.5Z"
          fill="url(#gpHexGrad)"
          stroke="#60A5FA"
          strokeWidth="1.5"
        />
        <path
          d="M9.5 21H14.5L17.2 14L20.8 27L23.8 17.5L26 21H30.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <defs>
          <linearGradient id="gpHexGrad" x1="5" y1="3" x2="35" y2="37" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2563EB" />
            <stop offset="1" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
      </svg>
      <span className="font-display text-xl font-bold tracking-tight text-brand-navy">
        Gap<span className="text-brand-primary">Pulse</span>
      </span>
      {showBadge && (
        <span className="hidden rounded-full border border-slate-300/80 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-brand-muted sm:inline-flex">
          v1.0 • Beta
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-xl p-1 transition hover:bg-white/60 focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
        title="Toggle sidebar"
      >
        {inner}
      </button>
    );
  }

  return (
    <Link href={href} className="rounded-xl p-1 transition hover:opacity-90">
      {inner}
    </Link>
  );
}
