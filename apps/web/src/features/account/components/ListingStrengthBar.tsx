import { useId } from 'react';
import { Link } from 'react-router';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';

export interface StrengthAction {
  key: string;
  text: string;
  /** What to press to do it; omitted when the card's own buttons already are the way. */
  button?: { label: string; onPress: () => void } | { label: string; to: string };
}

/**
 * How complete a listing is, with the next things worth doing about it.
 * "Strength", not "visibility": it measures what the owner has told buyers.
 */
export function ListingStrengthBar({ health, actions }: { health: ListingHealth; actions: StrengthAction[] }) {
  const labelId = useId();

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low/50 p-3 space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <p id={labelId} className="text-xs font-black text-on-surface">
          Listing strength
        </p>
        <p className="text-sm font-black tabular-nums text-on-surface">{health.percent}%</p>
      </div>
      <div
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={health.percent}
        className="h-2 overflow-hidden rounded-full border border-outline-variant bg-white"
      >
        <span
          className="block h-full origin-left bg-emerald-600 transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `scaleX(${health.percent / 100})` }}
        />
      </div>
      {actions.length > 0 ? (
        <ul className="space-y-1.5">
          {actions.map((action) => (
            <li key={action.key} className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
              <span className="min-w-0">{action.text}</span>
              {action.button && 'to' in action.button ? (
                <Link
                  to={action.button.to}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-outline-variant bg-white px-3 text-xs font-bold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {action.button.label}
                </Link>
              ) : action.button ? (
                <button
                  type="button"
                  onClick={action.button.onPress}
                  className="min-h-[44px] shrink-0 rounded-lg border border-outline-variant bg-white px-3 text-xs font-bold text-on-surface cursor-pointer hover:bg-surface-container-low"
                >
                  {action.button.label}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-on-surface-variant">Complete. Buyers have what they need to decide.</p>
      )}
    </div>
  );
}
