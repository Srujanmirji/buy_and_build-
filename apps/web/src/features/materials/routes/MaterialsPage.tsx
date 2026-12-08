import type { MetaFunction } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { fetchCataloguePage, type CatalogueQuery, type CatalogueSort } from '../../../shared/api/orders.api';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { CATEGORY_LABEL, CATEGORY_SLUG, toMaterialSKU } from '../../../shared/lib/catalogue';
import { groupByProduct } from '../grouping';
import { isBuyable, type BuyableSKU, type MaterialSKU } from '../../../shared/types/materials';
import { formatINR } from '@buybuild/utils/formatters';
import {
  FREE_DELIVERY_THRESHOLD_PAISE,
  addToCart as storeAddToCart,
  clearCart,
  setQuantity,
  useCart,
} from '../../../shared/stores/cart.store';
import { type MarketplaceIconName, MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export const meta: MetaFunction = () => [
  { title: 'Construction Materials — Buy N Build' },
  { name: 'description', content: 'Cement, steel, plywood, paint, electrical and plumbing supplies from local sellers, priced for your pincode.' },
];

/**
 * The same shell for every visitor: location and sign-in are read in the
 * browser after hydration, so the edge can serve it instead of a cold render.
 */
export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

/** Products per request, and per press of "Show more". */
const PAGE_SIZE = 24;

/** A pause after typing, so a search is one request rather than one per key. */
const SEARCH_PAUSE_MS = 250;

/** The sort menu's choices, and what each asks the server for. */
const SORT_PARAM: Record<string, CatalogueSort> = {
  Relevance: 'relevance',
  PriceLowHigh: 'price_asc',
  PriceHighLow: 'price_desc',
};

/** The brands offered as filters, by the slug the server matches on. */
const FILTER_BRANDS = [
  { slug: 'ultratech', name: 'UltraTech' },
  { slug: 'centuryply', name: 'CenturyPly' },
  { slug: 'polycab', name: 'Polycab' },
  { slug: 'finolex', name: 'Finolex' },
  { slug: 'action_tesa', name: 'Action TESA' },
  { slug: 'asian_paints', name: 'Asian Paints' },
  { slug: 'bosch', name: 'Bosch' },
  { slug: 'astral', name: 'Astral' },
  { slug: 'acc', name: 'ACC' },
  { slug: 'ambuja', name: 'Ambuja' },
  { slug: 'jindal_panther', name: 'Jindal Panther' },
  { slug: 'nirali', name: 'Nirali' },
] as const;

export function MaterialsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  /**
   * The catalogue, from the server.
   *
   * Browsing used to read a hard-coded list while checkout priced from the
   * database. Two sources for one set of prices is how a customer sees Rs380
   * and is billed Rs400 — checkout still guards against that, but the real fix
   * is for both to read the same rows.
   */
  // What is on sale depends on where the buyer is: sellers register the
  // pincodes they deliver to, and only theirs reach this buyer.
  const place = useSelectedPlace();
  // Filters live in the URL, so a filtered shelf can be shared, bookmarked and
  // crawled, and the back button undoes the last filter.
  const searchQuery = searchParams.get('search') || '';
  const categorySlug = searchParams.get('category') || '';
  const selectedCategory: string = CATEGORY_LABEL[categorySlug as keyof typeof CATEGORY_LABEL] ?? 'All';
  const brandKey = searchParams.get('brand') || '';
  const selectedBrands = brandKey.split(',').filter(Boolean);
  const inStockOnly = searchParams.get('inStock') === 'true';
  const sortParam = searchParams.get('sort') || 'relevance';
  const sortBy = Object.keys(SORT_PARAM).find((key) => SORT_PARAM[key] === sortParam) ?? 'Relevance';

  /** Sets one filter in the URL, keeping the others. Typing replaces history rather than adding to it. */
  const updateFilter = (name: string, value: string | null) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: name === 'search' },
    );
  };

  /**
   * The shelf, a page at a time, filtered and sorted on the server.
   *
   * It used to download the whole catalogue and filter it here: six hundred
   * products then, forty thousand once the scrape lands. Refetched when the
   * buyer moves too, because a shelf left over from the last place shows the
   * wrong sellers at the wrong prices.
   */
  const shelfQuery: CatalogueQuery = useMemo(
    () => ({
      pincode: place.pincode,
      q: searchQuery.trim() || undefined,
      category: categorySlug || undefined,
      brands: brandKey ? brandKey.split(',') : undefined,
      inStock: inStockOnly || undefined,
      sort: SORT_PARAM[sortBy],
    }),
    [place.pincode, searchQuery, categorySlug, brandKey, inStockOnly, sortBy],
  );
  const [catalogue, setCatalogue] = useState<MaterialSKU[]>([]);
  const [total, setTotal] = useState(0);
  const [isCatalogueLoading, setIsCatalogueLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [catalogueError, setCatalogueError] = useState('');
  const [moreError, setMoreError] = useState('');
  // The query a "Show more" belongs to: a page that lands after the filters
  // changed belongs to a shelf nobody is looking at any more.
  const currentQuery = useRef(shelfQuery);

  useEffect(() => {
    currentQuery.current = shelfQuery;
    let isCurrent = true;
    setIsCatalogueLoading(true);
    setMoreError('');
    const timer = setTimeout(() => {
      fetchCataloguePage({ ...shelfQuery, limit: PAGE_SIZE, offset: 0 })
        .then((page) => {
          if (!isCurrent) return;
          setCatalogue(page.items.map(toMaterialSKU));
          setTotal(page.total);
          setCatalogueError('');
        })
        .catch((error: unknown) => {
          if (!isCurrent) return;
          setCatalogueError(
            error instanceof Error ? error.message : 'Could not load the materials catalogue.',
          );
        })
        .finally(() => {
          if (isCurrent) setIsCatalogueLoading(false);
        });
    }, SEARCH_PAUSE_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [shelfQuery]);

  const cart = useCart();
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  // Where the catalogue is priced for: the place the buyer chose in the header.
  const deliveryPincode = place.pincode;
  const [wishlist, setWishlist] = useState<string[]>([]);


  useEffect(() => {
    document.title = 'Construction Materials — Buy N Build';
  }, []);

  const toggleWishlist = (id: string) => {
    setWishlist((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  // Delta-based so the existing +/- steppers keep working unchanged; the store
  // itself only knows absolute quantities.
  /**
   * Nobody sells this here, so the only honest action is to ask.
   *
   * Routed to the support desk that already exists rather than a phone number:
   * the one in the footer is invented, and an enquiry nobody receives is worse
   * than no button at all.
   */
  const setEnquiryFor = (sku: MaterialSKU) => {
    navigate(`/support?about=${encodeURIComponent(`${sku.brand} ${sku.name}`.trim())}`);
  };

  const addToCart = (sku: BuyableSKU, delta = 1) => {
    const existing = cart.find((i) => i.sku.id === sku.id);
    if (existing) {
      setQuantity(sku.id, existing.quantity + delta);
      return;
    }
    if (delta > 0) storeAddToCart(sku, Math.max(sku.minOrderQty || 1, delta));
  };

  const getCartQuantity = (skuId: string) => {
    const found = cart.find((i) => i.sku.id === skuId);
    return found ? found.quantity : 0;
  };

  const cartTotalPaise = cart.reduce((sum, item) => sum + item.sku.pricePaise * item.quantity, 0);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const freeDeliveryThresholdPaise = FREE_DELIVERY_THRESHOLD_PAISE;
  const remainingForFreeDelivery = Math.max(0, freeDeliveryThresholdPaise - cartTotalPaise);

  const clearAllFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const materialCategories: { label: string; icon: MarketplaceIconName; subtitle: string }[] = [
    { label: 'Plywood', icon: 'layers', subtitle: 'BWP & HDHMR' },
    { label: 'Electrical', icon: 'zap', subtitle: 'Wires & Coils' },
    { label: 'Cement', icon: 'brick', subtitle: 'OPC 53 & PPC' },
    { label: 'Plumbing', icon: 'droplet', subtitle: 'CPVC & Pipes' },
    { label: 'Paints', icon: 'brush', subtitle: 'Emulsion & Primer' },
    { label: 'Hardware', icon: 'tool', subtitle: 'Tools & Cutters' },
    { label: 'Kitchen & Bath', icon: 'home', subtitle: 'Sinks & Fittings' },
    { label: 'Steel', icon: 'crane', subtitle: 'TMT Rebars' },
  ];


  /**
   * One card per product, not per offer.
   *
   * The catalogue arrives one row per offer, so a bag of cement three sellers
   * stock came back as three near-identical cards — and a buyer never learned
   * the same cement was cheaper two cards down, which is the one thing a
   * marketplace is for. The cheapest offer represents the product; the rest are
   * on its page.
   */
  /** A product as the shelf shows it: cheapest offer, plus how many sellers. */
  type ShelfItem = MaterialSKU & { sellerCount: number };

  const shelf: ShelfItem[] = useMemo(
    () =>
      groupByProduct(catalogue).map((group) => ({
        ...(group.offers[0] as MaterialSKU),
        pricePaise: group.fromPricePaise,
        sellerCount: group.sellerCount,
      })),
    [catalogue],
  );

  /** The next page, appended. Products are counted, not offer rows. */
  const loadMore = () => {
    const query = shelfQuery;
    setIsLoadingMore(true);
    setMoreError('');
    fetchCataloguePage({ ...query, limit: PAGE_SIZE, offset: shelf.length })
      .then((page) => {
        if (currentQuery.current !== query) return;
        setCatalogue((current) => [...current, ...page.items.map(toMaterialSKU)]);
        setTotal(page.total);
      })
      .catch((error: unknown) => {
        if (currentQuery.current !== query) return;
        setMoreError(error instanceof Error ? error.message : 'Could not load more materials.');
      })
      .finally(() => setIsLoadingMore(false));
  };

  return (
    <div
      className="bg-slate-50 min-h-screen pb-24 font-sans text-slate-900"
      data-testid="materials-page"
    >
      <h1 className="sr-only">Construction Materials Marketplace</h1>

      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center gap-2">
              <span className="text-slate-950 font-black text-xl tracking-tighter">Materials</span>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200 text-xs">
              <MarketplaceIcon name="pin" className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-bold text-slate-700">Prices for</span>
              {/* Read-only: the place is chosen in the header, and the catalogue follows it. */}
              <span className="font-black text-slate-900">{deliveryPincode}</span>
            </div>
          </div>

          <div className="w-full md:max-w-xl relative">
            <div className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 py-2.5 border border-slate-200 focus-within:border-brand-ink focus-within:bg-white transition shadow-sm">
              <MarketplaceIcon name="search" className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => updateFilter('search', e.target.value || null)}
                placeholder="Search Cement, CenturyPly, Polycab wire, Asian Paints, Sinks..."
                className="w-full bg-transparent text-xs md:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => updateFilter('search', null)}
                  aria-label="Clear search"
                  className="text-slate-400 hover:text-slate-600 font-bold text-xs cursor-pointer"
                >
                  <MarketplaceIcon name="close" className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsCartDrawerOpen(true)}
              className="bg-brand-ink hover:bg-slate-950 text-white px-4 py-2.5 rounded-2xl font-black text-xs flex items-center gap-2.5 transition-colors shadow-sm cursor-pointer border-none"
            >
              <MarketplaceIcon name="cart" className="h-4 w-4" />
              <span>Cart</span>
              {cartItemCount > 0 && (
                <span className="bg-brand-gold text-slate-950 px-2 py-0.5 rounded-full text-[11px] font-black">
                  {cartItemCount}
                </span>
              )}
              {cartTotalPaise > 0 && (
                <span className="text-emerald-200 border-l border-emerald-800 pl-2 font-bold">
                  {formatINR(cartTotalPaise)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <section className="relative bg-slate-900 text-white overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-ink via-emerald-900 to-slate-950 opacity-95" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/40 to-transparent pointer-events-none" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-10">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-heading font-black text-2xl md:text-3xl tracking-tight leading-tight">
              Building materials from sellers near you
            </h2>
            <p className="text-slate-300 text-xs md:text-sm font-medium leading-relaxed max-w-xl">
              Cement, steel, plywood, wiring and fittings, priced by local sellers and delivered to
              your site.
            </p>
            <Link
              to="/seller"
              className="inline-flex items-center gap-2 bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs px-5 py-2.5 rounded-xl transition-colors no-underline shadow-sm mt-1"
            >
              Become a seller
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-white border-b border-slate-200 py-6 px-4 md:px-8">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-black text-base text-slate-900 uppercase tracking-wide">
              Explore Building Categories
            </h3>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => updateFilter('category', null)}
                className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                View All Categories
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-8 gap-3">
            {materialCategories.map((cat) => {
              const isSelected = selectedCategory === cat.label;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => updateFilter('category', isSelected ? null : (CATEGORY_SLUG[cat.label] ?? null))}
                  className={`p-3 rounded-2xl text-center transition cursor-pointer border flex flex-col items-center justify-center gap-1.5 ${
                    isSelected
                      ? 'bg-brand-ink text-white border-brand-ink shadow-md scale-105'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      isSelected ? 'bg-white/20' : 'bg-white border border-slate-200'
                    }`}
                  >
                    <MarketplaceIcon name={cat.icon} className="h-6 w-6" />
                  </div>
                  <span className="font-black text-xs leading-tight block">{cat.label}</span>
                  <span
                    className={`text-[9px] font-semibold block ${
                      isSelected ? 'text-emerald-200' : 'text-slate-400'
                    }`}
                  >
                    {cat.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 space-y-6 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm h-fit">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-heading font-black text-base text-slate-900">Filter Materials</h2>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-bold text-brand-ink hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>

          <div className="pb-4 border-b border-slate-100">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-black text-slate-900">In Stock at Hub Only</span>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => updateFilter('inStock', e.target.checked ? 'true' : null)}
                className="w-4 h-4 text-brand-ink rounded focus:ring-brand-ink"
              />
            </label>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Brand
            </h3>
            <div className="space-y-2 text-xs font-semibold text-slate-700 max-h-60 overflow-y-auto pr-1">
              {FILTER_BRANDS.map((brand) => {
                const isChecked = selectedBrands.includes(brand.slug);
                return (
                  <label
                    key={brand.slug}
                    className="flex items-center justify-between cursor-pointer hover:text-slate-900"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          const next = isChecked
                            ? selectedBrands.filter((slug) => slug !== brand.slug)
                            : [...selectedBrands, brand.slug];
                          updateFilter('brand', next.join(',') || null);
                        }}
                        className="w-4 h-4 rounded text-brand-ink focus:ring-brand-ink"
                      />
                      <span>{brand.name}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-3xl border border-slate-200 shadow-sm">
            <div>
              <h3 className="font-heading font-black text-base text-slate-900">
                Materials
              </h3>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                Showing {shelf.length} of {total} products priced for {deliveryPincode}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="materials-sort" className="text-xs font-extrabold text-slate-500">Sort by:</label>
              <select
                id="materials-sort"
                value={sortBy}
                onChange={(e) => updateFilter('sort', SORT_PARAM[e.target.value] === 'relevance' ? null : (SORT_PARAM[e.target.value] ?? null))}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="Relevance">Relevance</option>
                <option value="PriceLowHigh">Price: Low to High</option>
                <option value="PriceHighLow">Price: High to Low</option>
              </select>
            </div>
          </div>

          {isCatalogueLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              <Skeleton variant="rectangular" className="h-80 rounded-3xl" />
              <Skeleton variant="rectangular" className="h-80 rounded-3xl" />
              <Skeleton variant="rectangular" className="h-80 rounded-3xl" />
            </div>
          ) : catalogueError ? (
            <div
              role="alert"
              data-testid="catalogue-error"
              className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
            >
              {catalogueError}
            </div>
          ) : shelf.length === 0 ? (
            <EmptyState
              title="No Construction Materials Found"
              description={`No materials match your filters or query "${searchQuery}".`}
            />
          ) : (
            <>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              {shelf.map((prod) => {
                const qtyInCart = getCartQuantity(prod.id);
                const isWishlisted = wishlist.includes(prod.id);
                return (
                  <div
                    key={prod.id}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow group"
                  >
                    <div className="relative bg-surface h-52 w-full flex items-center justify-center p-4">
                      <button
                        type="button"
                        onClick={() => toggleWishlist(prod.id)}
                        className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm shadow-sm flex items-center justify-center text-xs hover:bg-white cursor-pointer"
                        aria-label="Wishlist"
                        aria-pressed={isWishlisted}
                      >
                        <MarketplaceIcon
                          name="heart"
                          className={`h-4 w-4 ${isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-slate-500'}`}
                        />
                      </button>

                      {prod.imageUrl ? (
                        <Link
                          to={`/materials/${prod.id}`}
                          aria-label={`View details for ${prod.name}`}
                          className="flex h-full w-full items-center justify-center"
                        >
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            loading="lazy"
                            decoding="async"
                            className="max-h-44 object-contain drop-shadow-sm group-hover:scale-105 transition-transform duration-300"
                          />
                        </Link>
                      ) : (
                        <Link
                          to={`/materials/${prod.id}`}
                          aria-label={`View details for ${prod.name}`}
                          className="flex h-full w-full items-center justify-center"
                        >
                          {/* No photograph yet. A monogram reads as a product
                              awaiting its picture; six hundred identical parcel
                              emoji read as a broken page. */}
                          <span
                            aria-hidden
                            className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200/70 font-heading text-2xl font-black text-slate-400"
                          >
                            {prod.name.trim().charAt(0).toUpperCase()}
                          </span>
                        </Link>
                      )}

                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            {prod.brand === 'Unbranded' ? prod.category : prod.brand}
                          </span>
                        </div>

                        <h3 className="font-heading font-black text-sm text-slate-900 leading-snug line-clamp-2">
                          <Link
                            to={`/materials/${prod.id}`}
                            className="transition-colors hover:text-primary"
                          >
                            {prod.name}
                          </Link>
                        </h3>
                        <p className="text-xs text-slate-500 font-medium line-clamp-1">
                          {prod.specification}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex items-baseline justify-between">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl font-black font-heading text-slate-900">
                              {prod.pricePaise === null ? (
                                'Price on request'
                              ) : (
                                <>
                                  {/* "from" only when there is something to be
                                      cheaper than. On a single-seller product
                                      it would imply a choice that is not there. */}
                                  {prod.sellerCount > 1 && (
                                    <span className="mr-1 text-xs font-bold text-slate-500">
                                      from
                                    </span>
                                  )}
                                  {formatINR(prod.pricePaise)}
                                </>
                              )}
                            </span>
                            {prod.pricePaise !== null && prod.mrpPaise && (
                              <span className="text-xs text-slate-400 line-through font-semibold">
                                {formatINR(prod.mrpPaise)}
                              </span>
                            )}
                          </div>
                          {prod.discountPercent && (
                            <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                              {prod.discountPercent}% OFF
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] font-extrabold text-emerald-700 flex items-center gap-1">
                          {prod.isEnquiryOnly ? (
                            <span className="text-slate-500">No seller in your area yet</span>
                          ) : prod.sellerCount > 1 ? (
                            // The reason to open the page: somebody else may be
                            // cheaper, and the card cannot show three prices.
                            <span className="text-slate-600">
                              {prod.sellerCount} sellers · compare prices
                            </span>
                          ) : (
                            <span className="text-slate-600">Delivered by the seller</span>
                          )}
                        </div>

                        {/* No seller, so no basket. Asking is the only honest action. */}
                        {prod.isEnquiryOnly || !isBuyable(prod) ? (
                          <button
                            type="button"
                            onClick={() => setEnquiryFor(prod)}
                            className="w-full bg-white hover:bg-slate-50 text-brand-ink border border-slate-300 font-black text-xs py-3 rounded-2xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Get a quote</span>
                          </button>
                        ) : qtyInCart > 0 ? (
                          <div className="flex items-center justify-between bg-slate-100 p-1.5 rounded-2xl">
                            <button
                              type="button"
                              onClick={() => addToCart(prod, -1)}
                              className="w-9 h-9 rounded-xl bg-white font-black text-slate-800 shadow-sm hover:bg-slate-50 cursor-pointer text-sm"
                            >
                              -
                            </button>
                            <span className="font-heading font-black text-sm text-slate-900 px-3">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => addToCart(prod, 1)}
                              className="w-9 h-9 rounded-xl bg-white font-black text-slate-800 shadow-sm hover:bg-slate-50 cursor-pointer text-sm"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(prod, prod.minOrderQty || 1)}
                            className="w-full bg-brand-ink hover:bg-slate-950 text-white font-black text-xs py-3 rounded-2xl transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer border-none"
                          >
                            <MarketplaceIcon name="cart" className="h-4 w-4" />
                            <span>Add to Order</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {shelf.length < total && (
              <div className="flex flex-col items-center gap-2 pt-2">
                {moreError && (
                  <p role="alert" className="text-sm font-bold text-rose-800">
                    {moreError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className="min-h-11 rounded-2xl border border-slate-300 bg-white px-6 text-sm font-black text-slate-900 hover:border-slate-900 disabled:cursor-wait disabled:opacity-60"
                >
                  {isLoadingMore ? 'Loading…' : `Show ${Math.min(PAGE_SIZE, total - shelf.length)} more`}
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  {shelf.length} of {total} shown
                </p>
              </div>
            )}
            </>
          )}
        </div>
      </div>

      {cartItemCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 md:hidden z-40">
          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            className="w-full bg-brand-ink text-white py-3.5 px-6 rounded-2xl font-black text-sm flex items-center justify-between shadow-2xl border border-emerald-800 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="bg-brand-gold text-slate-950 px-2.5 py-0.5 rounded-full text-xs font-black">
                {cartItemCount} items
              </span>
              <span>View Cart</span>
            </div>
            <span className="text-brand-gold text-base">{formatINR(cartTotalPaise)} →</span>
          </button>
        </div>
      )}

      {isCartDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col justify-between transform transition-transform animate-in slide-in-from-right duration-200">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
                <h3 className="font-heading font-black text-lg text-slate-900">Your Order</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(false)}
                aria-label="Close cart"
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 font-bold text-slate-700 flex items-center justify-center text-sm cursor-pointer"
              >
                <MarketplaceIcon name="close" className="h-4 w-4" />
              </button>
            </div>

            {/* The platform's free-delivery rule; it matches what checkout charges. */}
            <div className="bg-emerald-50 border-b border-emerald-100 p-4 text-xs font-bold text-emerald-900 space-y-1.5">
              {remainingForFreeDelivery > 0 ? (
                <p>
                  Add{' '}
                  <span className="font-black text-brand-ink">
                    {formatINR(remainingForFreeDelivery)}
                  </span>{' '}
                  more for free delivery.
                </p>
              ) : (
                <p className="text-emerald-800">Delivery is free on this order.</p>
              )}
              <div className="w-full bg-emerald-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-brand-ink h-full transition-[width] duration-300"
                  style={{
                    width: `${Math.min(100, (cartTotalPaise / freeDeliveryThresholdPaise) * 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 divide-y divide-slate-100">
              {cart.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <MarketplaceIcon name="cart" className="mx-auto h-12 w-12 text-slate-300" />
                  <p className="font-bold text-slate-700 text-sm">Your order cart is empty.</p>
                  <p className="text-xs text-slate-400">
                    Add UltraTech cement, CenturyPly, or Polycab wires for 60-min delivery.
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.sku.id} className="py-4 flex gap-3 items-center">
                    {item.sku.imageUrl ? (
                      <img
                        src={item.sku.imageUrl}
                        alt={item.sku.name}
                        loading="lazy"
                        className="w-14 h-14 object-contain bg-slate-50 p-1 rounded-xl border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div
                        aria-hidden
                        className="w-14 h-14 bg-slate-100 rounded-xl flex items-center justify-center font-heading text-lg font-black text-slate-400 shrink-0"
                      >
                        {item.sku.name.trim().charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 space-y-1">
                      <h4 className="font-bold text-xs text-slate-900 leading-snug line-clamp-1">
                        {item.sku.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 font-semibold">
                        {formatINR(item.sku.pricePaise)} / {item.sku.unit}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => addToCart(item.sku, -1)}
                          className="w-6 h-6 rounded bg-slate-200 font-black text-slate-700 text-xs"
                        >
                          -
                        </button>
                        <span className="font-mono font-bold text-xs text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(item.sku, 1)}
                          className="w-6 h-6 rounded bg-slate-200 font-black text-slate-700 text-xs"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-black text-xs text-slate-900 block">
                        {formatINR(item.sku.pricePaise * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-4">
                <div className="flex justify-between items-center text-base font-black text-slate-900 pt-1">
                  <span>Total Payable:</span>
                  <span className="text-brand-ink text-xl font-heading">
                    {formatINR(cartTotalPaise)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigate('/checkout');
                  }}
                  className="w-full bg-brand-ink hover:bg-slate-950 text-white font-black py-3.5 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer border-none"
                >
                  <MarketplaceIcon name="zap" className="h-4 w-4" />
                  <span>Proceed to checkout</span>
                </button>

                <button
                  type="button"
                  onClick={clearCart}
                  className="w-full text-xs font-bold text-slate-500 hover:text-slate-800 bg-transparent border-none cursor-pointer"
                >
                  Empty cart
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default MaterialsPage;
