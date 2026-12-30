import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX } from '@buybuild/utils/listing-form/furnishing-items';
import { ICON_TIP } from '../lib/icon-tip';

interface FurnishingItemsPickerProps {
  items: Record<string, number>;
  onChange: (items: Record<string, number>) => void;
}

const STEP =
  'relative h-11 w-11 rounded-lg text-lg font-bold text-on-surface cursor-pointer disabled:cursor-default disabled:text-on-surface-variant/50';

/**
 * How many of each item comes with a furnished home, so a buyer reads
 * "Fan × 3, Geyser" rather than guessing what "semi-furnished" means. Shared
 * by the owner's post and edit forms and the agent portal.
 */
export function FurnishingItemsPicker({ items, onChange }: FurnishingItemsPickerProps) {
  // A new object each time, and an item at zero is left out entirely.
  const set = (key: string, count: number) =>
    onChange(
      Object.fromEntries(
        Object.entries({ ...items, [key]: Math.min(count, FURNISHING_ITEM_MAX) }).filter(([, n]) => n > 0),
      ),
    );

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-semibold text-on-surface">
        What comes with it <span className="font-normal text-on-surface-variant">(optional)</span>
      </legend>
      <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
        {FURNISHING_ITEMS.map((item) => {
          const count = items[item.value] ?? 0;
          return (
            <li
              key={item.value}
              data-on={count > 0}
              className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant py-1 pl-3 pr-1 text-sm data-[on=true]:border-emerald-600 data-[on=true]:bg-emerald-50 data-[on=true]:font-semibold"
            >
              <span>{item.label}</span>
              <span className="inline-flex items-center">
                <button
                  type="button"
                  className={`${STEP} ${ICON_TIP}`}
                  data-tip="One fewer"
                  aria-label={`One fewer ${item.label.toLowerCase()}`}
                  disabled={count === 0}
                  onClick={() => set(item.value, count - 1)}
                >
                  −
                </button>
                <output className="min-w-[2ch] text-center tabular-nums" aria-label={`${item.label}: ${count}`}>
                  {count}
                </output>
                <button
                  type="button"
                  className={`${STEP} ${ICON_TIP}`}
                  data-tip="One more"
                  aria-label={`One more ${item.label.toLowerCase()}`}
                  disabled={count >= FURNISHING_ITEM_MAX}
                  onClick={() => set(item.value, count + 1)}
                >
                  +
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
