import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ProductOptions } from '@buybuild/contracts/types';
import { inSizeOrder } from '@buybuild/utils/size-order';
import { fetchProductOptions } from '../../../shared/api/marketplace.api';

type Group = NonNullable<ProductOptions['group']>;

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

  const current = group?.options.find((option) => option.skuCode === skuCode);
  if (!group || !current || group.options.length < 2) return null;

  return (
    <div className="mt-5 space-y-4" data-testid="product-option-picker">
      {group.optionNames.map((name) => {
        const values = inSizeOrder([...new Set(group.options.map((option) => option.values[name] ?? ''))].filter(Boolean));
        return (
          <fieldset key={name}>
            <legend className="text-sm font-bold text-brand-ink">{name}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {values.map((value) => {
                const target = optionFor(group, current.values, name, value);
                const isSelected = current.values[name] === value;
                // Comes with what is chosen for the other options? If not, it
                // is greyed, as on GoBuildMart, and still opens the nearest one.
                const isAvailable = isExactly(group, { ...current.values, [name]: value });
                return (
                  <Link
                    key={value}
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
                          : 'border-dashed border-outline-variant bg-white text-on-surface-variant/60 hover:border-outline'
                    }`}
                  >
                    {value}
                  </Link>
                );
              })}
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
