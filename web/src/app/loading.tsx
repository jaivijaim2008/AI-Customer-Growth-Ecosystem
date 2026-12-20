export default function Loading() {
  return (
    <div className="space-y-5 p-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-14 w-full rounded-[24px] skeleton-glass" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-3xl skeleton-glass" />
        ))}
      </div>
      <div className="h-80 w-full rounded-3xl skeleton-glass" />
    </div>
  );
}
