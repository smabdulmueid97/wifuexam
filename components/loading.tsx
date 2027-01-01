/** Shown at once when a page is opened, until its data is there. */
export function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-8 w-40 rounded-lg bg-neutral-100" />
      <div className="h-4 w-full rounded-lg bg-neutral-100" />
      <div className="h-4 w-2/3 rounded-lg bg-neutral-100" />
    </div>
  );
}
