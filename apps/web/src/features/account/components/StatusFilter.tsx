import { useSearchParams } from 'react-router';

export interface StatusOption {
  value: string;
  label: string;
  count: number;
}

/**
 * Narrows a list by status, kept in the URL (`?status=`) so a filtered view
 * survives a reload and can be shared. Only statuses that have something in
 * them are offered; with one or none there is nothing to choose, so nothing
 * is shown.
 */
export function StatusFilter({ label, options }: { label: string; options: StatusOption[] }) {
  const [params, setParams] = useSearchParams();
  const selected = params.get('status');
  const offered = options.filter((option) => option.count > 0 || option.value === selected);
  if (offered.length < 2 && selected === null) return null;

  const total = options.reduce((sum, option) => sum + option.count, 0);
  const choose = (value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === null) next.delete('status');
        else next.set('status', value);
        return next;
      },
      { replace: true },
    );

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {[{ value: null, label: 'All', count: total }, ...offered].map((option) => {
        const isSelected = option.value === selected;
        return (
          <button
            key={option.value ?? 'all'}
            type="button"
            aria-pressed={isSelected}
            onClick={() => choose(option.value)}
            className={`min-h-[44px] rounded-full border px-4 text-sm font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${
              isSelected
                ? 'border-on-surface bg-on-surface text-white'
                : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            {option.label} <span className="tabular-nums">· {option.count}</span>
          </button>
        );
      })}
    </div>
  );
}

/** How many items fall under each status, in the given order. */
export function countByStatus<T>(
  items: T[],
  statusOf: (item: T) => string,
  labels: [value: string, label: string][],
): StatusOption[] {
  return labels.map(([value, label]) => ({
    value,
    label,
    count: items.filter((item) => statusOf(item) === value).length,
  }));
}
