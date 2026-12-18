/** "Showing 100 of 130" and the button that loads the next page of a list. */
export function ShowMoreListings({
  shown,
  total,
  isLoading,
  error,
  onMore,
}: {
  shown: number;
  total: number;
  isLoading: boolean;
  error: string;
  onMore: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <p role="status" className="text-sm font-semibold text-on-surface-variant">
        Showing {shown} of {total} listings
      </p>
      {error ? (
        <p role="alert" className="text-sm font-bold text-error">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        // aria-disabled, not disabled, so focus stays on the button while the page loads.
        onClick={isLoading ? undefined : onMore}
        aria-disabled={isLoading}
        className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container aria-disabled:opacity-60"
      >
        {isLoading ? 'Loading more…' : 'Show more listings'}
      </button>
    </div>
  );
}
