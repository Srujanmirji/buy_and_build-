import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * The line a page left on the way back to a list ("Your changes are saved"),
 * carried in the navigation state so a reload does not repeat it.
 */
export function SavedNotice() {
  const { state } = useLocation() as { state: { notice?: unknown } | null };
  const ref = useRef<HTMLParagraphElement>(null);
  const notice = typeof state?.notice === 'string' ? state.notice : '';
  useEffect(() => {
    if (notice) ref.current?.focus();
  }, [notice]);
  if (!notice) return null;
  return (
    <p
      ref={ref}
      tabIndex={-1}
      role="status"
      className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-900"
    >
      {notice}
    </p>
  );
}
