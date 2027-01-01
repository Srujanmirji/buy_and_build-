import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export function Loading() {
  return (
    <div role="status" aria-label="Loading your list" className="space-y-3">
      <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
      <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
    </div>
  );
}

export function EmptyList() {
  return (
    <EmptyState
      icon={<MarketplaceIcon name="file" className="h-7 w-7" />}
      title="Your list is empty"
      description="Add materials to your list, then ask shops near you for a price."
      action={
        <Link
          to="/materials"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary"
        >
          Browse materials
        </Link>
      }
    />
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm"
    >
      <p className="font-bold text-error">{message}</p>
      <p className="text-slate-700">Your list is still saved on this device.</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 rounded-xl border border-slate-300 px-4 font-bold text-slate-900 cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
}

/** What Remove or Clear just did. The button that was pressed has gone, so focus comes here. */
export function UndoLine({
  undo,
  onUndo,
}: {
  /** A new object for each removal, even when the words are the same. */
  undo: { words: string };
  onUndo: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), [undo]);

  return (
    <p className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-100 px-3 py-1 text-sm text-slate-900">
      <span role="status">{undo.words}</span>
      <button
        ref={button}
        type="button"
        onClick={onUndo}
        className="min-h-11 rounded-lg px-2 font-black underline cursor-pointer"
      >
        Undo
      </button>
    </p>
  );
}
