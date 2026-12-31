import { useEffect, useState, type ReactNode, useId } from 'react';
import type { CatalogueFacet, CatalogueFacets } from '@buybuild/contracts/types';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import type { CatalogueQuery } from '../../../shared/api/orders.api';
import { byDemand } from '../categories';

/** Rows of a list shown before "Show all". */
const COLLAPSED_ROWS = 6;

interface MaterialFiltersProps {
  /** The categories and brands with their counts; null while they load. */
  facets: CatalogueFacets | null;
  /** The place and filters those counts are for: not always the ones just chosen. */
  facetsQuery: CatalogueQuery | null;
  facetsError: string;
  onRetryFacets: () => void;
  categorySlug: string;
  /** Sub-categories, and types inside them, ticked in the category. */
  selectedSubcategories: string[];
  selectedBrands: string[];
  /** Sellers ticked, by id: GoBuildMart's "Vendor" filter. */
  selectedSellers: string[];
  inStockOnly: boolean;
  /** Whole rupees with GST, as typed into the URL; empty for no bound. */
  minPrice: string;
  maxPrice: string;
  /** Brands from every category rather than the one chosen. */
  allBrands: boolean;
  onAllBrandsChange: (allBrands: boolean) => void;
  onCategoryChange: (slug: string | null) => void;
  /** Ticks sub-categories, moving to their category first if it is another. */
  onSubcategoriesChange: (categorySlug: string, slugs: string[]) => void;
  onBrandsChange: (slugs: string[]) => void;
  onSellersChange: (ids: string[]) => void;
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
    <div className="space-y-3" data-testid="material-filters">
      {facetsError !== '' && (
        <p role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-800">
          <span>The filters could not be loaded.</span>
          <button type="button" onClick={onRetryFacets} className="min-h-11 underline cursor-pointer">
            Try again
          </button>
        </p>
      )}

      <CategoryList {...props} />
      <PriceRange {...props} />
      <BrandList {...props} />

      <SellerList {...props} />

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <span className="text-sm font-semibold text-slate-900">In stock only</span>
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

/** One filter in its own box, under its own heading. */
function FilterBox({ title, testId, children }: { title: string; testId?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4" data-testid={testId}>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-slate-900">{title}</legend>
        {children}
      </fieldset>
    </div>
  );
}

function CategoryList({
  facets,
  categorySlug,
  selectedSubcategories,
  onCategoryChange,
  onSubcategoriesChange,
}: MaterialFiltersProps) {
  // Which categories and sub-categories are opened to what is inside them; a
  // chosen one is, until it is folded away.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const isOpen = (slug: string, isChosen: boolean) => (opened.has(slug) ? true : isChosen && !opened.has(`-${slug}`));
  const toggle = (slug: string, isChosen: boolean) =>
    setOpened((current) => {
      const next = new Set(current);
      const wasOpen = isOpen(slug, isChosen);
      next.delete(slug);
      next.delete(`-${slug}`);
      next.add(wasOpen ? `-${slug}` : slug);
      return next;
    });
  // Every category, as GoBuildMart lists them, in a box that scrolls rather
  // than a cut that hides most of them behind "Show all".
  const visible = byDemand(facets?.categories ?? []);

  return (
    <FilterBox title="Categories">
      {facets === null ? (
        <ListSkeleton />
      ) : (
        <ul className="max-h-80 space-y-0.5 overflow-y-auto pr-1" data-testid="category-list">
          {visible.map((category) => {
            const isChecked = category.slug === categorySlug;
            const subs = category.subcategories ?? [];
            const open = subs.length > 0 && isOpen(category.slug, isChecked);
            return (
              <li key={category.slug}>
                <div className="flex items-center gap-1">
                  <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-[13px] hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      // One category at a time: ticking another moves to it.
                      onChange={() => onCategoryChange(isChecked ? null : category.slug)}
                      className="h-4 w-4 rounded accent-[var(--color-primary)]"
                    />
                    <span className={`flex-1 leading-snug ${isChecked ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                      {category.name} <Count value={category.count} />
                    </span>
                  </label>
                  {subs.length > 0 && (
                    <OpenButton
                      isOpen={open}
                      label={`${category.name} sub-categories`}
                      onClick={() => toggle(category.slug, isChecked)}
                    />
                  )}
                </div>
                {open && (
                  <ul className="ml-6 mt-0.5 space-y-0.5 border-l border-slate-100 pl-2" data-testid={`subcategories-${category.slug}`}>
                    {subs.map((sub) => {
                      const types = sub.subcategories ?? [];
                      const current = isChecked ? selectedSubcategories : [];
                      const isSubChecked = current.includes(sub.slug);
                      const hasTypeChecked = types.some((type) => current.includes(type.slug));
                      const isChosen = isSubChecked || hasTypeChecked;
                      const key = `sub:${sub.slug}`;
                      const typesOpen = types.length > 0 && isOpen(key, isChosen);
                      // A sub-category is all of its types, so it and one of
                      // them are never ticked together.
                      const others = current.filter(
                        (slug) => slug !== sub.slug && !types.some((type) => type.slug === slug),
                      );
                      return (
                        <li key={sub.slug}>
                          <div className="flex items-center gap-1">
                            <ShelfTick
                              shelf={sub}
                              isChecked={isSubChecked}
                              isPartly={hasTypeChecked}
                              onToggle={() => onSubcategoriesChange(category.slug, isSubChecked ? others : [...others, sub.slug])}
                            />
                            {types.length > 0 && (
                              <OpenButton isOpen={typesOpen} label={`${sub.name} types`} onClick={() => toggle(key, isChosen)} />
                            )}
                          </div>
                          {typesOpen && (
                            <ul className="ml-5 space-y-0.5 border-l border-slate-100 pl-2" data-testid={`types-${sub.slug}`}>
                              {types.map((type) => {
                                const isTypeChecked = current.includes(type.slug);
                                return (
                                  <li key={type.slug}>
                                    <ShelfTick
                                      shelf={type}
                                      isChecked={isTypeChecked}
                                      onToggle={() =>
                                        onSubcategoriesChange(
                                          category.slug,
                                          isTypeChecked
                                            ? current.filter((slug) => slug !== type.slug)
                                            : [...current.filter((slug) => slug !== sub.slug), type.slug],
                                        )
                                      }
                                    />
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </FilterBox>
  );
}

/** The arrow that opens a category to its sub-categories, or one of those to its types. */
function OpenButton({ isOpen, label, onClick }: { isOpen: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={isOpen}
      aria-label={`${isOpen ? 'Hide' : 'Show'} ${label}`}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
    >
      <MarketplaceIcon name="chevron" className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
    </button>
  );
}

/** One sub-category or type to tick, with its count. `isPartly` when only some of its types are ticked. */
function ShelfTick({
  shelf,
  isChecked,
  isPartly = false,
  onToggle,
}: {
  shelf: CatalogueFacet;
  isChecked: boolean;
  isPartly?: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg px-1 py-0.5 text-[13px] hover:bg-slate-50">
      <input
        type="checkbox"
        checked={isChecked}
        ref={(box) => {
          if (box) box.indeterminate = isPartly;
        }}
        onChange={onToggle}
        className="h-3.5 w-3.5 rounded accent-[var(--color-primary)]"
      />
      <span className={`flex-1 leading-snug ${isChecked || isPartly ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
        {shelf.name} <Count value={shelf.count} />
      </span>
    </label>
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

  const whyId = useId();
  const isBackwards = min !== '' && max !== '' && Number(min) > Number(max);

  return (
    <FilterBox title="Price range">
      <p className="text-[11px] text-slate-600">Per unit, with GST.</p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isBackwards) onPriceChange(min, max);
        }}
      >
        <div className="flex items-center gap-2">
          <label className="flex-1">
            <span className="block text-[11px] font-bold text-slate-600">Min</span>
            <input
              value={min}
              inputMode="numeric"
              aria-label="Minimum price in rupees"
              placeholder="₹ 0"
              onChange={(event) => setMin(event.target.value.replace(/\D/g, '').slice(0, 9))}
              className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm placeholder:text-slate-600"
            />
          </label>
          <span className="pt-4 text-xs text-slate-600">to</span>
          <label className="flex-1">
            <span className="block text-[11px] font-bold text-slate-600">Max</span>
            <input
              value={max}
              inputMode="numeric"
              aria-label="Maximum price in rupees"
              placeholder="₹ Any"
              onChange={(event) => setMax(event.target.value.replace(/\D/g, '').slice(0, 9))}
              className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm placeholder:text-slate-600"
            />
          </label>
        </div>
        {isBackwards && (
          <p id={whyId} role="alert" className="text-[11px] font-bold text-rose-700">The minimum is above the maximum.</p>
        )}
        {!isBackwards && min === minPrice && max === maxPrice && (
          <p id={whyId} className="text-[11px] font-semibold text-slate-600">Type a new price to apply it.</p>
        )}
        <button
          type="submit"
          disabled={isBackwards || (min === minPrice && max === maxPrice)}
          aria-describedby={isBackwards || (min === minPrice && max === maxPrice) ? whyId : undefined}
          className="w-full min-h-11 rounded-lg bg-primary py-2 text-xs font-black text-white disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          Apply
        </button>
      </form>
    </FilterBox>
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
    <FilterBox title="Brands">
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
        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm placeholder:text-slate-600"
      />
      {facets === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <p className="text-xs text-slate-600">{term ? `No brand matches "${search.trim()}".` : 'No brands here yet.'}</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {visible.map((brand) => {
            const isChecked = selectedBrands.includes(brand.slug);
            return (
              <li key={brand.slug}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-[13px] hover:bg-slate-50">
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
                  <span className={`flex-1 leading-snug ${isChecked ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                    {brand.name} <Count value={brand.count} />
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {term === '' && brands.length > COLLAPSED_ROWS && (
        <ShowAllButton isOpen={showAll} onToggle={() => setShowAll((open) => !open)} />
      )}
    </FilterBox>
  );
}

/**
 * Why the seller list is empty. The server counts sellers under every other
 * filter, so an empty list says nobody is here only when nothing was filtered.
 */
function noSellersText(query: CatalogueQuery | null): string {
  if (!query?.pincode) return 'Choose your place in the header to see its sellers.';
  const isNarrowed = Object.entries(query).some(
    ([name, value]) => value !== undefined && !['pincode', 'sort', 'sellers'].includes(name),
  );
  return isNarrowed ? `No seller near ${query.pincode} has a match.` : `No sellers serve ${query.pincode} yet.`;
}

/** The sellers who serve this pincode, each with how many products it would show. */
function SellerList({ facets, facetsQuery, selectedSellers, onSellersChange }: MaterialFiltersProps) {
  const [showAll, setShowAll] = useState(false);
  const sellers = facets?.sellers ?? [];
  // A ticked seller stays on screen even past the cut.
  const visible = showAll
    ? sellers
    : sellers.filter((seller, index) => index < COLLAPSED_ROWS || selectedSellers.includes(seller.id));

  return (
    <FilterBox title="Sellers" testId="seller-filter">
      {facets === null ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <p className="text-xs text-slate-600">{noSellersText(facetsQuery)}</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {visible.map((seller) => {
            const isChecked = selectedSellers.includes(seller.id);
            return (
              <li key={seller.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-[13px] hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      onSellersChange(
                        isChecked ? selectedSellers.filter((id) => id !== seller.id) : [...selectedSellers, seller.id],
                      )
                    }
                    className="h-4 w-4 rounded accent-[var(--color-primary)]"
                  />
                  <span className={`flex-1 leading-snug ${isChecked ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                    {seller.name} <Count value={seller.count} />
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {sellers.length > COLLAPSED_ROWS && (
        <ShowAllButton isOpen={showAll} onToggle={() => setShowAll((open) => !open)} />
      )}
    </FilterBox>
  );
}

function ShowAllButton({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="min-h-11 text-xs font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
    >
      {isOpen ? 'Show less' : 'Show all'}
    </button>
  );
}

function Count({ value }: { value: number }) {
  return <span className="whitespace-nowrap text-xs font-normal text-slate-600">({value})</span>;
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
