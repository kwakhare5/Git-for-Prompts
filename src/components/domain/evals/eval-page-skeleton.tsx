export function EvalPageSkeleton() {
  return (
    <div className="space-y-5 font-sans">
      <div className="flex items-center justify-between border-b border-white/10 pb-4 gap-4">
        <div className="space-y-2">
          <div className="skeleton h-6 w-48" />
          <div className="skeleton h-4 w-72" style={{ opacity: 0.6 }} />
        </div>
        <div className="skeleton h-9 w-36" />
      </div>

      <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
        <div className="skeleton h-8 w-24" />
        <div className="skeleton h-8 w-20" />
        <div className="skeleton h-8 w-20" />
        <div className="skeleton h-8 w-24" />
        <div className="skeleton h-8 w-24" />
        <div className="skeleton h-8 w-28" />
        <div className="skeleton h-8 w-20" />
      </div>

      <div className="skeleton h-48 w-full" />
      <div className="skeleton h-64 w-full" />
    </div>
  );
}
