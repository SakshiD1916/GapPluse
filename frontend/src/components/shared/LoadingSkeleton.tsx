export function OpportunityCardSkeleton() {
  return (
    <div className="glass-card animate-pulse rounded-2xl p-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="h-32 w-full shrink-0 rounded-xl bg-slate-200/80 sm:w-44" />
        <div className="flex-1 space-y-3 py-1">
          <div className="h-5 w-3/4 rounded-lg bg-slate-200/80" />
          <div className="h-3.5 w-1/3 rounded-lg bg-slate-200/70" />
          <div className="flex gap-2">
            <div className="h-5 w-24 rounded-full bg-slate-200/70" />
            <div className="h-5 w-16 rounded-full bg-slate-200/70" />
          </div>
          <div className="h-3.5 w-full rounded-lg bg-slate-200/60" />
          <div className="h-3.5 w-2/3 rounded-lg bg-slate-200/60" />
        </div>
      </div>
    </div>
  );
}
