// batch182:資料載入中的骨架(取代「載入中…」文字)
export default function ListSkeleton({ rows = 4, className = '' }) {
  return (
    <div className={`space-y-3 ${className}`} aria-busy="true" aria-label="loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3">
          <div className="h-4 w-4 shrink-0 rounded-full bg-muted" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 rounded bg-muted" style={{ width: `${70 - ((i * 17) % 30)}%` }} />
            <div className="h-2.5 w-1/4 rounded bg-muted/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
