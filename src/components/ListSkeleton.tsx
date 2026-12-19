export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800" aria-busy="true" aria-label="불러오는 중">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="animate-pulse py-4">
          <div className="h-4 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-2 h-3 w-full rounded bg-zinc-100 dark:bg-zinc-900" />
          <div className="mt-1.5 h-3 w-2/3 rounded bg-zinc-100 dark:bg-zinc-900" />
        </div>
      ))}
    </div>
  );
}
