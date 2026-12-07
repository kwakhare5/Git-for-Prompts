export function EvalPageSkeleton() {
  return (
    <div className="space-y-6 font-sans">
      <div className="flex items-center justify-between border-b border-zinc-800/90 pb-5 gap-4">
        <div className="space-y-2">
          <div className="skeleton h-7 w-48" />
          <div className="skeleton h-4 w-72" style={{ opacity: 0.6 }} />
        </div>
        <div className="skeleton h-11 w-40" />
      </div>

      <div className="flex items-center gap-2 border-b border-zinc-800/90 pb-3">
        <div className="skeleton h-11 w-28" />
        <div className="skeleton h-11 w-24" />
        <div className="skeleton h-11 w-24" />
        <div className="skeleton h-11 w-28" />
        <div className="skeleton h-11 w-28" />
        <div className="skeleton h-11 w-32" />
        <div className="skeleton h-11 w-24" />
      </div>

      <div className="skeleton h-52 w-full" />
      <div className="skeleton h-72 w-full" />
    </div>
  );
}
