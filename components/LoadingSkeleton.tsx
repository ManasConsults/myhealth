export function LoadingSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className="h-11 rounded-xl bg-muted animate-pulse" />
      <div className="h-32 rounded-xl bg-muted animate-pulse" />
      <div className="h-32 rounded-xl bg-muted animate-pulse" />
    </div>
  );
}
