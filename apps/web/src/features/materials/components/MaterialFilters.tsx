import { useEffect, useState } from 'react';
import type { CatalogueFacets } from '@buybuild/contracts/types';

/** Rows of a list shown before "Show all". */
const COLLAPSED_ROWS = 6;

interface MaterialFiltersProps {
  /** The categories and brands with their counts; null while they load. */
  facets: CatalogueFacets | null;
  facetsError: string;
  onRetryFacets: () => void;
  categorySlug: string;
  selectedBrands: string[];
  inStockOnly: boolean;
  /** Whole rupees with GST, as typed into the URL; empty for no bound. */
  minPrice: string;
  maxPrice: string;
  /** Brands from every category rather than the one chosen. */
  allBrands: boolean;
  onAllBrandsChange: (allBrands: boolean) => void;
  onCategoryChange: (slug: string | null) => void;
  onBrandsChange: (slugs: string[]) => void;
  onInStockChange: (inStock: boolean) => void;
  onPriceChange: (min: string, max: string) => void;
}

/**
 * The shelf's filters, as GoBuildMart lays them out: categories with how many
 * products each has, a price range, and brands to tick, searchable. Every
 * count is cards under the other filters, so a list never offers a choice
 * that would show nothing without saying so.
 */
export function MaterialFilters(props: MaterialFiltersProps) {
  const { facets, facetsError, onRetryFacets } = props;

  return (
    <div className="space-y-6" data-testid="material-filters">
      {facetsError !== '' && (
        <p role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-800">
          <span>The filters could not be loaded.</span>
          <button type="button" onClick={onRetryFacets} className="underline cursor-pointer">
            Try again
          </button>
        </p>
      )}

      <CategoryList {...props} />
      <PriceRange {...props} />
      <BrandList {...props} />

      <label className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 cursor-pointer">
        <span className="text-xs font-black text-slate-900">In stock only</span>
        <input
          type="checkbox"
          checked={props.inStockOnly}
          onChange={(event) => props.onInStockChange(event.target.checked)}
          className="h-5 w-5 rounded accent-[var(--color-primary)]"
        />
      </label>
      {facets === null && facetsError === '' && <span className="sr-only">Loading filters</span>}
    </div>
  );
}

function CategoryList({ facets, categorySlug, onCategoryChange }: MaterialFiltersProps) {
  const [showAll, setShowAll] = useState(false);
  const categories = facets?.categories ?? [];
  // The chosen one stays on screen even past the cut.
  const visible = showAll
    ? categories
    : categories.filter((category, index) => index < COLLAPSED_ROWS || category.slug === categorySlug);

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-black uppercase tracking-wider text-slate-900">Categories</legend>
      {facets === null ? (
        <ListSkeleton />
      ) : (
        <ul className="space-y-1">
          {visible.map((category) => {
            const isChecked = category.slug === categorySlug;
            return (
              <li key={category.slug}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    // One category at a time: ticking another moves to it.
                    onChange={() => onCategoryChange(isChecked ? null : category.slug)}
                    className="h-4 w-4 rounded accent-[var(--color-primary)]"
                  />
                  <span className={`flex-1 ${isChecked ? 'font-bold text-slate-900' : 'text-slate-700'}`}>
                    {category.name}
                  </span>
                  <span className="text-xs text-slate-400">({category.count})</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {categories.length > COLLAPSED_ROWS && (
        <ShowAllButton isOpen={showAll} onToggle={() => setShowAll((open) => !open)} />
      )}
    </fieldset>
  );
}

function PriceRange({ minPrice, maxPrice, onPriceChange }: MaterialFiltersProps) {
  // Typed here and sent on Apply, so each key press is not a search.
  const [min, setMin] = useState(minPrice);
  const [max, setMax] = useState(maxPrice);
  useEffect(() => {
    setMin(minPrice);
    setMax(maxPrice);
  }, [minPrice, maxPrice]);

  const isBackwards = min !== '' && max !== '' && Number(min) > Number(max);

  return (
    <fieldset className="space-y-2 border-t border-slate-100 pt-4">
      <legend className="text-xs font-black uppercase tracking-wider text-slate-900">Price range</legend>
      <p className="text-[11px] text-slate-500">Per unit, with GST.</p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isBackwards) onPriceChange(min, max);
        }}
      >
        <div className="flex items-center gap-2">
          <label className="flex-1">
            <span className="block text-[11px] font-bold text-slate-500">Min</span>
            <input
              value={min}
              inputMode="numeric"
              aria-label="Minimum price in rupees"
              placeholder="₹ 0"
              onChange={(event) => setMin(event.target.value.replace(/\D/g, '').slice(0, 9))}
              className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
            />
          </label>
          <span className="pt-4 text-xs text-slate-400">to</span>
          <label className="flex-1">
            <span className="block text-[11px] font-bold text-slate-500">Max</span>
            <input
              value={max}
              inputMode="numeric"
              aria-label="Maximum price in rupees"
              placeholder="₹ Any"
              onChange={(event) => setMax(event.target.value.replace(/\D/g, '').slice(0, 9))}
              className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
            />
          </label>
        </div>
        {isBackwards && <p className="text-[11px] font-bold text-rose-700">The minimum is above the maximum.</p>}
        <button
          type="submit"
          disabled={isBackwards || (min === minPrice && max === maxPrice)}
          className="w-full rounded-lg bg-[var(--color-primary)] py-2 text-xs font-black text-white disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          Apply
        </button>
      </form>
    </fieldset>
  );
}

function BrandList({ facets, selectedBrands, allBrands, onAllBrandsChange, onBrandsChange, categorySlug }: MaterialFiltersProps) {
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const brands = facets?.brands ?? [];
  const term = search.trim().toLowerCase();
  const matching = term === '' ? brands : brands.filter((brand) => brand.name.toLowerCase().includes(term));
  // A ticked brand stays on screen even past the cut.
  const visible =
    showAll || term !== ''
      ? matching
      : matching.filter((brand, index) => index < COLLAPSED_ROWS || selectedBrands.includes(brand.slug));

  return (
    <fieldset className="space-y-2 border-t border-slate-100 pt-4">
      <legend className="text-xs font-black uppercase tracking-wider text-slate-900">Brands</legend>
      {categorySlug !== '' && (
        <label className="flex items-center justify-between gap-2 text-xs text-slate-600 cursor-pointer">
          <span>Only this category&apos;s brands</span>
          <input
            type="checkbox"
            role="switch"
            checked={!allBrands}
            onChange={(event) => onAllBrandsChange(!event.target.checked)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
        </label>
      )}
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search brands…"
        aria-label="Search brands"
        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
      />
      {facets === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <p className="text-xs text-slate-500">{term ? `No brand matches "${search.trim()}".` : 'No brands here yet.'}</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {visible.map((brand) => {
            const isChecked = selectedBrands.includes(brand.slug);
            return (
              <li key={brand.slug}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      onBrandsChange(
                        isChecked ? selectedBrands.filter((slug) => slug !== brand.slug) : [...selectedBrands, brand.slug],
                      )
                    }
                    className="h-4 w-4 rounded accent-[var(--color-primary)]"
                  />
                  <span className={`flex-1 ${isChecked ? 'font-bold text-slate-900' : 'text-slate-700'}`}>{brand.name}</span>
                  <span className="text-xs text-slate-400">({brand.count})</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {term === '' && brands.length > COLLAPSED_ROWS && (
        <ShowAllButton isOpen={showAll} onToggle={() => setShowAll((open) => !open)} />
      )}
    </fieldset>
  );
}

function ShowAllButton({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="text-xs font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
    >
      {isOpen ? 'Show less' : 'Show all'}
    </button>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {[0, 1, 2, 3].map((key) => (
        <div key={key} className="h-5 animate-pulse rounded bg-slate-100" />
      ))}
    </div>
  );
}
