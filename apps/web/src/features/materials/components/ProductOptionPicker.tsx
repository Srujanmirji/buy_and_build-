import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ProductOptions } from '@buybuild/contracts/types';
import { inSizeOrder } from '@buybuild/utils/size-order';
import { fetchProductOptions } from '../../../shared/api/marketplace.api';

type Group = NonNullable<ProductOptions['group']>;

/** A row longer than this is cut to its first few, with a button for the rest. */
const LONG_ROW = 12;
const SHORT_ROW = 8;
/** Opened, a row longer than this has a box to search it. */
const SEARCHABLE_ROW = 20;

interface ProductOptionPickerProps {
  /** The product being shown: one option of its product with options. */
  skuCode: string;
}

/**
 * Diameter, grade or pack, as GoBuildMart shows them: one row of choices per
 * option. Each option is its own product page, so a choice is a link, and the
 * page a buyer lands on is shareable and crawlable as it stands.
 *
 * Shows nothing for a product with no options, or while the options load, so
 * a product page never jumps for a picker it does not have. A failure to load
 * them is the same: the product page works without it.
 */
export function ProductOptionPicker({ skuCode }: ProductOptionPickerProps) {
  const [group, setGroup] = useState<Group | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchProductOptions(skuCode)
      .then((result) => {
        if (isCurrent) setGroup(result.group);
      })
      .catch(() => {
        if (isCurrent) setGroup(null);
      });
    return () => {
      isCurrent = false;
    };
  }, [skuCode]);

  // Rows the buyer has opened, and what they typed in each one's search.
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
  const [searches, setSearches] = useState<Record<string, string>>({});

  const current = group?.options.find((option) => option.skuCode === skuCode);
  if (!group || !current || group.options.length < 2) return null;

  return (
    <div className="mt-5 space-y-4" data-testid="product-option-picker">
      {group.optionNames.map((name) => {
        const values = inSizeOrder([...new Set(group.options.map((option) => option.values[name] ?? ''))].filter(Boolean));
        const isLong = values.length > LONG_ROW;
        const isOpen = !isLong || openRows[name] === true;
        const search = isOpen && values.length > SEARCHABLE_ROW ? (searches[name] ?? '').trim().toLowerCase() : '';
        const isShown = (value: string, index: number) =>
          search !== '' ? value.toLowerCase().includes(search) : isOpen || index < SHORT_ROW || value === current.values[name];
        return (
          <fieldset key={name}>
            <legend className="text-sm font-bold text-brand-ink">
              {name}: <span className="font-semibold text-on-surface-variant">{current.values[name]}</span>
            </legend>
            {isOpen && values.length > SEARCHABLE_ROW ? (
              <input
                type="search"
                value={searches[name] ?? ''}
                onChange={(event) => setSearches((typed) => ({ ...typed, [name]: event.target.value }))}
                placeholder={`Search ${values.length} choices…`}
                aria-label={`Search ${name}`}
                className="mt-2 min-h-11 w-full max-w-xs rounded-lg border border-outline-variant bg-white px-3 text-sm placeholder:text-slate-600"
              />
            ) : null}
            <div className="mt-2 flex flex-wrap gap-2">
              {values.map((value, index) => {
                const target = optionFor(group, current.values, name, value);
                const isSelected = current.values[name] === value;
                // Comes with what is chosen for the other options? If not, it
                // is greyed, as on GoBuildMart, and still opens the nearest one.
                const isAvailable = isExactly(group, { ...current.values, [name]: value });
                return (
                  <Link
                    key={value}
                    // Left in the page when cut from the row, so search engines still reach every option.
                    hidden={!isShown(value, index)}
                    to={`/materials/${encodeURIComponent(target.skuCode)}`}
                    replace
                    preventScrollReset
                    aria-current={isSelected ? 'true' : undefined}
                    aria-label={`${name} ${value}${isAvailable ? '' : ', not with this choice: opens the nearest'}`}
                    data-available={isAvailable ? 'true' : 'false'}
                    className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                      isSelected
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                        : isAvailable
                          ? 'border-outline-variant bg-white text-on-surface hover:border-[var(--color-accent)]'
                          : 'border-dashed border-outline-variant bg-white text-on-surface-variant hover:border-outline'
                    }`}
                  >
                    {value}
                  </Link>
                );
              })}
              {search !== '' && !values.some(isShown) ? (
                <p className="text-sm text-on-surface-variant">Nothing matches “{searches[name]?.trim()}”.</p>
              ) : null}
              {isLong ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpenRows((rows) => ({ ...rows, [name]: !isOpen }));
                    setSearches((typed) => ({ ...typed, [name]: '' }));
                  }}
                  className="min-h-11 px-2 text-xs font-bold text-primary underline-offset-2 hover:underline"
                >
                  {isOpen ? 'Show fewer' : `Show all ${values.length}`}
                </button>
              ) : null}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

/**
 * The option a choice leads to: the one matching every other value the buyer
 * has chosen, or failing that the first with this value. Changing diameter
 * keeps the grade where that combination exists.
 */
function optionFor(group: Group, chosen: Record<string, string>, name: string, value: string) {
  const wanted = { ...chosen, [name]: value };
  return (
    group.options.find((option) => group.optionNames.every((each) => option.values[each] === wanted[each])) ??
    group.options.find((option) => option.values[name] === value) ??
    group.options[0]!
  );
}

/** Whether one option has exactly these values for every option name. */
function isExactly(group: Group, values: Record<string, string>) {
  return group.options.some((option) => group.optionNames.every((name) => option.values[name] === values[name]));
}
