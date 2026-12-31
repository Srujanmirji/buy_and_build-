import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { CatalogueFacet, SellerProduct, SellerProductPage } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt } from '../../../shared/lib/photo-size';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useUrlPatch } from '../../../shared/hooks/use-url-filter';
import { CATEGORY_LABEL } from '../../../shared/lib/catalogue';
import { displayName, toListed } from '../listed-products';
import { fetchSellerShelves, type SellerProductQuery } from '../seller.api';
import type { ListedProduct } from '../types';

/** The API's own cap on products saved at once. */
export const MAX_PRODUCTS = 500;
const PAGE_SIZE = 50;
/** The most the API returns in a page, for "Select all". */
const FULL_PAGE = 100;
/** The picker's own keys in the address, for a parent to drop on leaving it. */
export const PICKER_PARAMS = ['pick-category', 'pick-sub', 'pick-type', 'pick-q'];

interface ProductPickerProps {
  chosen: ListedProduct[];
  onChange: (products: ListedProduct[]) => void;
  /** The applicant's catalogue or the seller's: the same shape either way. */
  fetchProducts: (query: SellerProductQuery, signal?: AbortSignal) => Promise<SellerProductPage>;
}

/**
 * A seller choosing what he sells: every category, then its products to tick.
 *
 * Choosing is all there is to do. Names, photos, details and GST are set by our
 * team, so there is nothing to write and no way to add a product of his own.
 *
 * The open shelf and the search are in the URL, so a reload comes back to them.
 */
export function ProductPicker({ chosen, onChange, fetchProducts }: ProductPickerProps) {
  const [shelves, setShelves] = useState<CatalogueFacet[] | null>(null);
  const [params, patch] = useUrlPatch();
  const query = (params.get('pick-q') ?? '').trim();
  const [search, setSearch] = useState(query);
  // A shelf the address names that is not there is ignored.
  const category = shelves?.find((shelf) => shelf.slug === params.get('pick-category')) ?? null;
  const sub = category?.subcategories?.find((shelf) => shelf.slug === params.get('pick-sub')) ?? null;
  const type = sub?.subcategories?.find((shelf) => shelf.slug === params.get('pick-type')) ?? null;
  const categorySlug = category?.slug;
  const shelfSlug = (type ?? sub)?.slug;
  // "Show more" counts for the list it was pressed on; any other starts at page 1.
  const list = JSON.stringify([categorySlug, shelfSlug, query]);
  const [shown, setShown] = useState({ list, page: 1 });
  const page = shown.list === list ? shown.page : 1;
  // Forget it once the list changes, or coming back to the list would resume part way.
  if (shown.list !== list) setShown({ list, page: 1 });
  const [results, setResults] = useState<SellerProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchSellerShelves()
      .then((found) => isCurrent && setShelves(found))
      .catch((cause: unknown) => {
        if (isCurrent) setLoadError(cause instanceof Error ? cause.message : 'Could not load the categories.');
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  // The search waits for a pause in typing, so each letter isn't a request.
  useEffect(() => {
    if (search.trim() === query) return;
    const timer = setTimeout(() => patch({ 'pick-q': search.trim() || undefined }), 300);
    return () => clearTimeout(timer);
    // `params` too, so a shelf opened while the timer runs is kept.
  }, [search, query, params]);

  // A shelf in the address has no name until the shelves load: wait, not fetch everything.
  const isFindingShelf = shelves === null && params.has('pick-category');
  const isBrowsing = !isFindingShelf && (categorySlug !== undefined || query !== '');

  useEffect(() => {
    if (!isBrowsing) return;
    // A newer search cancels this one.
    const controller = new AbortController();
    const { signal } = controller;
    setIsLoading(true);
    setLoadError('');
    if (page === 1) setResults([]);

    fetchProducts({ q: query, category: categorySlug, subcategory: shelfSlug, page, limit: PAGE_SIZE }, signal)
      .then((found) => {
        if (signal.aborted) return;
        setResults((previous) => (page === 1 ? found.items : [...previous, ...found.items]));
        setTotal(found.total);
      })
      .catch((cause: unknown) => {
        if (!signal.aborted) setLoadError(cause instanceof Error ? cause.message : 'Could not load the product list.');
      })
      .finally(() => {
        if (!signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [isBrowsing, fetchProducts, query, categorySlug, shelfSlug, page, attempt]);

  const chosenIds = new Set(chosen.map((product) => product.skuId));

  const open = (next: { category?: CatalogueFacet | null; sub?: CatalogueFacet | null; type?: CatalogueFacet | null }) => {
    patch({
      'pick-category': (next.category === undefined ? category : next.category)?.slug,
      'pick-sub': next.sub?.slug,
      'pick-type': next.type?.slug,
    });
    setNotice('');
  };

  const add = (products: SellerProduct[]) => {
    const fresh = products.filter((product) => !chosenIds.has(product.id) && !product.isMine);
    const room = MAX_PRODUCTS - chosen.length;
    setNotice(fresh.length > room ? `You can choose ${MAX_PRODUCTS} at a time. Save these first, then add more.` : '');
    onChange([...chosen, ...fresh.slice(0, room).map(toListed)]);
  };
  const remove = (ids: ReadonlySet<string>) => {
    setNotice('');
    onChange(chosen.filter((product) => !ids.has(product.skuId)));
  };

  const free = results.filter((product) => !product.isMine);
  const isAllChosen = free.length > 0 && results.length >= total && free.every((product) => chosenIds.has(product.id));

  // Everything on this shelf, not only the page on screen.
  const toggleAll = async () => {
    if (isAllChosen) {
      remove(new Set(free.map((product) => product.id)));
      return;
    }
    setIsSelectingAll(true);
    try {
      const all: SellerProduct[] = [];
      for (let next = 1; all.length < MAX_PRODUCTS; next += 1) {
        const found = await fetchProducts({ q: query, category: categorySlug, subcategory: shelfSlug, page: next, limit: FULL_PAGE });
        all.push(...found.items);
        if (found.items.length === 0 || all.length >= found.total) break;
      }
      add(all);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Could not select them all. Try again.');
    } finally {
      setIsSelectingAll(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="product-picker">
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={category ? `Search in ${category.name}` : 'Search all products: cement, UltraTech, TMT…'}
        aria-label="Search products"
      />

      {loadError !== '' && (
        <div role="alert" className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
          <span>{loadError}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLoadError('');
              setAttempt((count) => count + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {!isBrowsing ? (
        shelves === null ? (
          loadError === '' && <Skeleton label="Loading categories" />
        ) : shelves.length === 0 ? (
          <Empty>There is nothing to choose from yet. Our team is adding products.</Empty>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2" data-testid="picker-categories">
            {shelves.map((shelf) => {
              const picked = chosen.filter((product) => product.category === shelf.slug).length;
              return (
                <li key={shelf.slug}>
                  <button
                    type="button"
                    onClick={() => open({ category: shelf })}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-[var(--color-primary)]"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-50 p-1" aria-hidden="true">
                      <ProductPicture src={null} category={CATEGORY_LABEL[shelf.slug] ?? shelf.name} artClassName="h-full w-full dark:rounded-xl dark:bg-[#F9F9F9]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900">{shelf.name}</span>
                      <span className="block text-xs text-slate-600">
                        {shelf.count} {shelf.count === 1 ? 'product' : 'products'}
                        {picked > 0 && <span className="font-bold text-emerald-700"> · {picked} selected</span>}
                      </span>
                    </span>
                    <MarketplaceIcon name="chevron" className="h-4 w-4 -rotate-90 text-slate-400" />
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : (
        <>
          {category && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => open({ category: null })}
                  className="min-h-11 cursor-pointer text-sm font-bold text-[var(--color-primary)] underline"
                >
                  All categories
                </button>
                <h4 className="text-sm font-extrabold text-slate-900">{category.name}</h4>
              </div>
              <ShelfChips label="Sub-categories" shelves={category.subcategories ?? []} chosen={sub} onChoose={(next) => open({ sub: next })} />
              {sub && (
                <ShelfChips label="Types" shelves={sub.subcategories ?? []} chosen={type} onChoose={(next) => open({ sub, type: next })} />
              )}
            </div>
          )}

          {isLoading && results.length === 0 ? (
            <Skeleton label="Loading products" />
          ) : results.length === 0 ? (
            loadError === '' && (
              <Empty>
                {query ? (
                  <>
                    Nothing we list matches &quot;{query}&quot;. If you sell it,{' '}
                    {/* A new tab, so the products already ticked stay as they are. */}
                    <Link
                      to={`/support?sell=${encodeURIComponent(query)}#ticket`}
                      target="_blank"
                      className="font-bold text-[var(--color-primary)] underline"
                    >
                      ask our team to add it
                    </Link>
                    .
                  </>
                ) : (
                  'Nothing here yet.'
                )}
              </Empty>
            )
          ) : (
            <>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900">
                <input
                  type="checkbox"
                  checked={isAllChosen}
                  disabled={isSelectingAll || free.length === 0}
                  onChange={() => void toggleAll()}
                  className="h-5 w-5 accent-[var(--color-primary)]"
                />
                {isSelectingAll ? 'Selecting…' : `Select all ${total}`}
              </label>
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                {results.map((product) => (
                  <PickRow
                    key={product.id}
                    product={product}
                    isChosen={chosenIds.has(product.id)}
                    onToggle={() => (chosenIds.has(product.id) ? remove(new Set([product.id])) : add([product]))}
                  />
                ))}
              </ul>
              {results.length < total && (
                <Button variant="outline" size="sm" disabled={isLoading} onClick={() => setShown({ list, page: page + 1 })} className="w-full">
                  {isLoading ? 'Loading…' : `Show more (${total - results.length} left)`}
                </Button>
              )}
            </>
          )}
        </>
      )}

      {notice !== '' && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs font-bold text-amber-900">
          {notice}
        </p>
      )}
    </div>
  );
}

/** One product to tick. The whole row is the tick box, so it is easy to hit on a phone. */
function PickRow({ product, isChosen, onToggle }: { product: SellerProduct; isChosen: boolean; onToggle: () => void }) {
  const isMine = product.isMine === true;
  return (
    <li>
      <label className={`flex items-center gap-3 p-3 ${isMine ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}>
        <input
          type="checkbox"
          checked={isChosen || isMine}
          disabled={isMine}
          onChange={onToggle}
          className="h-5 w-5 shrink-0 accent-[var(--color-primary)]"
        />
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 p-1">
          <ProductPicture
            src={photoAt(product.imageUrl ?? null, 480)}
            category={CATEGORY_LABEL[product.category] ?? product.category}
            className="h-full w-full object-contain"
            artClassName="h-full w-full dark:rounded-xl dark:bg-[#F9F9F9]"
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900">{displayName(toListed(product))}</span>
          <span className="block text-xs text-slate-600">
            {product.brand} · per {product.unit}
          </span>
        </span>
        {isMine && <span className="text-xs font-bold text-emerald-700">In your shop</span>}
      </label>
    </li>
  );
}

function ShelfChips({
  label,
  shelves,
  chosen,
  onChoose,
}: {
  label: string;
  shelves: CatalogueFacet[];
  chosen: CatalogueFacet | null;
  onChoose: (shelf: CatalogueFacet | null) => void;
}) {
  if (shelves.length === 0) return null;
  const chip = (isOn: boolean) =>
    `min-h-11 min-w-11 cursor-pointer whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold ${
      isOn ? 'border-[var(--color-primary)] bg-primary text-white' : 'border-slate-300 text-slate-700'
    }`;
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto pb-1">
      <button type="button" aria-pressed={chosen === null} onClick={() => onChoose(null)} className={chip(chosen === null)}>
        All
      </button>
      {shelves.map((shelf) => (
        <button
          key={shelf.slug}
          type="button"
          aria-pressed={chosen?.slug === shelf.slug}
          onClick={() => onChoose(shelf)}
          className={chip(chosen?.slug === shelf.slug)}
        >
          {shelf.name} ({shelf.count})
        </button>
      ))}
    </div>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <div className="space-y-2" aria-label={label} aria-busy="true">
      {[0, 1, 2].map((key) => (
        <div key={key} className="h-16 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">{children}</p>;
}
