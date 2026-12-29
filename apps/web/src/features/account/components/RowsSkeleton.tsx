import { Skeleton } from '@buybuild/ui/Skeleton';

interface RowsSkeletonProps {
  /** What is loading, for screen readers. */
  label: string;
  /** One row's height, close to the real row's so the page does not jump. */
  height: string;
  rows?: number;
  /** The real list's spacing. */
  className?: string;
}

export function RowsSkeleton({
  label,
  height,
  rows = 3,
  className = 'space-y-3',
}: RowsSkeletonProps) {
  return (
    <div>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className={className}>
        {Array.from({ length: rows }, (_, row) => (
          <Skeleton key={row} variant="rectangular" height={height} />
        ))}
      </div>
    </div>
  );
}
