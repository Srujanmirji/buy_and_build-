import type { MetaFunction } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { EmptyState } from '@buybuild/ui/EmptyState';
import type { CatalogueFacets } from '@buybuild/contracts/types';
import {
  fetchCatalogueFacets,
  fetchCataloguePage,
  type CatalogueQuery,
  type CatalogueSort,
} from '../../../shared/api/orders.api';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { CATEGORY_LABEL, toMaterialSKU } from '../../../shared/lib/catalogue';
import { MATERIAL_CATEGORIES } from '../categories';
import { groupByProduct, mergeOptions } from '../grouping';
import { groupCartBySeller } from '../pricing';
import type { BuyableSKU, MaterialSKU } from '../../../shared/types/materials';
import { formatINR } from '@buybuild/utils/formatters';
import {
  addToCart as storeAddToCart,
  clearCart,
  setQuantity,
  useCart,
} from '../../../shared/stores/cart.store';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt } from '../../../shared/lib/photo-size';
import { EnquireDialog, type EnquiryTarget } from '../components/EnquireDialog';
import { MaterialFilters } from '../components/MaterialFilters';
import { ProductCard } from '../components/ProductCard';
import { ProductRow } from '../components/ProductRow';
import { SellersNearYou } from '../components/SellersNearYou';
import { YourListLink } from '../components/YourListLink';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import {
  BrandGrid,
  BulkStrip,
  FeaturedProducts,
  HowItWorks,
  SellerBand,
  StorefrontHero,
  WhyBuyHere,
} from '../components/MaterialsStorefront';
import { isPlainAddress, pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches, location }) =>
  publicPageTags({
    title: 'Construction Materials — Buy N Build',
    description:
      'Cement, steel, plywood, paint, electrical and plumbing supplies from local sellers who serve your pincode.',
    url: pageUrl(matches, '/materials'),
    isIndexed: isPlainAddress(location.search),
  });

/**
 * The same shell for every visitor: location and sign-in are read in the
 * browser after hydration, so the edge can serve it instead of a cold render.
 */
export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

/**
 * Products per request, and per press of "Show more": the most the server gives.
 * Sizes of one product share a card, so a page of 24 often added one card or none.
 */
const PAGE_SIZE = 100;


/** Category cards shown before "Show all", so the products are not pushed off the screen. */
const COLLAPSED_CATEGORY_COUNT = 10;


/** 44px to tap round the 24px square; the margin keeps the cart row as tall as it was. */
const CART_STEP = `relative -m-2.5 flex h-11 w-11 items-center justify-center rounded font-black text-slate-700 text-xs ${ICON_TIP} after:!bottom-full after:!top-auto after:!mb-1 after:!mt-0`;

/** One applied filter, with a way to take it off. */
function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-xs font-bold text-slate-800">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        data-tip="Remove"
        className={`relative -my-3 -mr-1.5 flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:text-slate-900 cursor-pointer ${ICON_TIP}`}
      >
        ×
      </button>
    </span>
  );
}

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
  const MATERIALS_ORDERING = useMaterialsOrdering();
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
  const selectedCategory: string = CATEGORY_LABEL[categorySlug] ?? 'All';
  const subcategoryKey = searchParams.get('subcategory') || '';
  const selectedSubcategories = subcategoryKey.split(',').filter(Boolean);
  const brandKey = searchParams.get('brand') || '';
  const selectedBrands = brandKey.split(',').filter(Boolean);
  const sellerKey = searchParams.get('seller') || '';
  const selectedSellers = sellerKey.split(',').filter(Boolean);
  const inStockOnly = searchParams.get('inStock') === 'true';
  const sortParam = searchParams.get('sort') || 'relevance';
  // Whole rupees with GST, as a buyer types them; the server is asked in paise.
  const minPrice = /^\d{1,9}$/.test(searchParams.get('minPrice') ?? '') ? (searchParams.get('minPrice') as string) : '';
  const maxPrice = /^\d{1,9}$/.test(searchParams.get('maxPrice') ?? '') ? (searchParams.get('maxPrice') as string) : '';
  // Grid cards unless the buyer asks for rows, kept in the URL like the rest.
  const layout = searchParams.get('layout') === 'list' ? 'list' : 'grid';
  const sortBy = Object.keys(SORT_PARAM).find((key) => SORT_PARAM[key] === sortParam) ?? 'Relevance';

  /**
   * The storefront is the page until the buyer asks for something: a search, a
   * filter, a sort, or "View all products". It is all in the URL, so a filtered
   * listing is shareable and the storefront is what a bare /materials shows.
   */
  const isBrowsing =
    searchQuery.trim() !== '' ||
    categorySlug !== '' ||
    brandKey !== '' ||
    sellerKey !== '' ||
    inStockOnly ||
    minPrice !== '' ||
    maxPrice !== '' ||
    sortParam !== 'relevance' ||
    searchParams.get('view') === 'all';

  /**
   * A filter changes the list, not the page: the buyer stays by the filter,
   * ready for the next one. Scrolled past the start of the list, they are
   * brought back to it, or a shorter list would leave an empty screen.
   */
  const results = useRef<HTMLDivElement>(null);
  const showResults = () => {
    if ((results.current?.getBoundingClientRect().top ?? 0) < 0) results.current?.scrollIntoView();
  };
  const changeFilters = (change: (next: URLSearchParams) => void) => {
    showResults();
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        change(next);
        return next;
      },
      { preventScrollReset: true },
    );
  };

  /**
   * Sets one filter in the URL, keeping the others. Typing replaces history
   * rather than adding to it.
   */
  const updateFilter = (name: string, value: string | null) => {
    if (name !== 'search') showResults();
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: name === 'search', preventScrollReset: name !== 'search' },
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
      subcategories: categorySlug && subcategoryKey ? subcategoryKey.split(',') : undefined,
      brands: brandKey ? brandKey.split(',') : undefined,
      sellers: sellerKey ? sellerKey.split(',') : undefined,
      inStock: inStockOnly || undefined,
      minPricePaise: minPrice === '' ? undefined : Number(minPrice) * 100,
      maxPricePaise: maxPrice === '' ? undefined : Number(maxPrice) * 100,
      sort: SORT_PARAM[sortBy],
    }),
    [place.pincode, searchQuery, categorySlug, subcategoryKey, brandKey, sellerKey, inStockOnly, minPrice, maxPrice, sortBy],
  );

  /**
   * The categories and brands to filter by, with their counts, for the same
   * query as the shelf. Loaded apart from it, so a failure here leaves the
   * products on screen.
   */
  const [facetsLoaded, setFacetsLoaded] = useState<{ facets: CatalogueFacets; query: CatalogueQuery } | null>(null);
  const facets = facetsLoaded?.facets ?? null;
  const [facetsError, setFacetsError] = useState('');
  const [facetsAttempt, setFacetsAttempt] = useState(0);
  // "Only this category's brands", on by default: a display choice, not a filter.
  const [allBrands, setAllBrands] = useState(false);
  useEffect(() => {
    if (!isBrowsing) return;
    let isCurrent = true;
    setFacetsError('');
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchCatalogueFacets(shelfQuery, { allBrands, signal: controller.signal })
        .then((found) => isCurrent && setFacetsLoaded({ facets: found, query: shelfQuery }))
        .catch((error: unknown) => {
          if (isCurrent) setFacetsError(error instanceof Error ? error.message : 'Could not load the filters.');
        });
    }, SEARCH_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [shelfQuery, allBrands, isBrowsing, facetsAttempt]);
  const brandName = (slug: string) =>
    facets?.brands.find((brand) => brand.slug === slug)?.name ??
    FILTER_BRANDS.find((brand) => brand.slug === slug)?.name ??
    slug;
  const sellerName = (id: string) => facets?.sellers?.find((seller) => seller.id === id)?.name ?? 'Seller';
  const categoryFacet = facets?.categories.find((category) => category.slug === categorySlug);
  const categoryName = categoryFacet?.name ?? selectedCategory;
  // A ticked key is a sub-category or a type inside one.
  const subcategoryWith = (slug: string) =>
    categoryFacet?.subcategories?.find((sub) => sub.slug === slug || sub.subcategories?.some((type) => type.slug === slug));
  const subcategoryName = (slug: string) => {
    const sub = subcategoryWith(slug);
    return (sub?.slug === slug ? sub : sub?.subcategories?.find((type) => type.slug === slug))?.name ?? slug;
  };
  // One ticked reads as its own page: in the breadcrumb and heading, a type
  // after the sub-category it is in.
  const onlySlug = selectedSubcategories.length === 1 ? selectedSubcategories[0]! : null;
  const onlySubcategory = onlySlug === null ? null : subcategoryName(onlySlug);
  const typeParent = onlySlug === null ? undefined : subcategoryWith(onlySlug);
  const priceLabel =
    minPrice !== '' && maxPrice !== ''
      ? `${formatINR(Number(minPrice) * 100)} – ${formatINR(Number(maxPrice) * 100)}`
      : minPrice !== ''
        ? `From ${formatINR(Number(minPrice) * 100)}`
        : maxPrice !== ''
          ? `Up to ${formatINR(Number(maxPrice) * 100)}`
          : '';
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [catalogue, setCatalogue] = useState<MaterialSKU[]>([]);
  // Products, for paging; and the cards they make, for what the buyer reads.
  const [total, setTotal] = useState(0);
  const [cardTotal, setCardTotal] = useState(0);
  const [isCatalogueLoading, setIsCatalogueLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [catalogueError, setCatalogueError] = useState('');
  const [catalogueAttempt, setCatalogueAttempt] = useState(0);
  const retryCatalogue = () => setCatalogueAttempt((current) => current + 1);
  const [moreError, setMoreError] = useState('');
  // The query a "Show more" belongs to: a page that lands after the filters
  // changed belongs to a shelf nobody is looking at any more.
  const currentQuery = useRef(shelfQuery);
  const moreRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    currentQuery.current = shelfQuery;
    let isCurrent = true;
    setIsCatalogueLoading(true);
    setMoreError('');
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchCataloguePage({ ...shelfQuery, limit: PAGE_SIZE, offset: 0 }, undefined, controller.signal)
        .then((page) => {
          if (!isCurrent) return;
          setCatalogue(page.items.map(toMaterialSKU));
          setTotal(page.total);
          setCardTotal(page.cardTotal);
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
      controller.abort();
      moreRequest.current?.abort();
    };
  }, [shelfQuery, catalogueAttempt]);

  const cart = useCart();
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  // Where the catalogue is priced for: the place the buyer chose in the header.
  const deliveryPincode = place.pincode;
  // "Enquire now": which product or seller the dialog is open for.
  const [enquiry, setEnquiry] = useState<EnquiryTarget | null>(null);


  useEffect(() => {
    document.title = 'Construction Materials — Buy N Build';
  }, []);

  // Delta-based so the existing +/- steppers keep working unchanged; the store
  // itself only knows absolute quantities.
  const addToCart = (sku: BuyableSKU, delta = 1) => {
    // By offer: the cart holds one line per seller's offer, and the store's
    // quantity setter is keyed the same way. Matching on the product's id never
    // found an existing line, so the plus and minus buttons did nothing.
    const existing = cart.find((i) => i.sku.offerId === sku.offerId);
    if (existing) {
      setQuantity(sku, existing.quantity + delta);
      return;
    }
    if (delta > 0) storeAddToCart(sku, Math.max(sku.minOrderQty || 1, delta));
  };

  const cartTotalPaise = cart.reduce((sum, item) => sum + item.sku.pricePaise * item.quantity, 0);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartGroups = groupCartBySeller(cart);

  const clearAllFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  // Shared with the category page, so a card and the page it opens agree.
  const materialCategories = MATERIAL_CATEGORIES;

  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (categorySlug ? selectedSubcategories.length : 0) +
    selectedBrands.length +
    selectedSellers.length +
    (inStockOnly ? 1 : 0) +
    (priceLabel !== '' ? 1 : 0);


  // The picked category stays on screen even when it is past the cut.
  const visibleCategories = showAllCategories
    ? materialCategories
    : materialCategories.filter(
        (cat, index) => index < COLLAPSED_CATEGORY_COUNT || cat.label === selectedCategory,
      );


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
        // The same range is on every row of a product; any one will do.
        priceRange: group.offers.find((offer) => offer.priceRange)?.priceRange ?? null,
        sellerCount: group.sellerCount,
      })),
    [catalogue],
  );

  // Sizes of one product as one card. `shelf` still counts products, for paging.
  const cards = useMemo(() => mergeOptions(shelf), [shelf]);

  /** The next page, appended. Products are counted, not offer rows. */
  const loadMore = () => {
    const query = shelfQuery;
    setIsLoadingMore(true);
    setMoreError('');
    moreRequest.current = new AbortController();
    fetchCataloguePage({ ...query, limit: PAGE_SIZE, offset: shelf.length }, undefined, moreRequest.current.signal)
      .then((page) => {
        if (currentQuery.current !== query) return;
        setCatalogue((current) => [...current, ...page.items.map(toMaterialSKU)]);
        setTotal(page.total);
        setCardTotal(page.cardTotal);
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

      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-sm [@media(max-height:275px)]:relative">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap md:flex-nowrap items-center gap-x-4 gap-y-2 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center gap-2">
              <span className="text-slate-950 font-black text-xl tracking-tighter">Materials</span>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200 text-xs">
              <MarketplaceIcon name="pin" className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-bold text-slate-700">Sellers near</span>
              {/* Read-only: the place is chosen in the header, and the catalogue follows it. */}
              <span className="font-black text-slate-900">{deliveryPincode}</span>
            </div>
          </div>

          <div className="w-full md:max-w-xl relative">
            <div className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 border border-slate-200 dark:border-slate-400 focus-within:border-brand-ink dark:focus-within:border-emerald-600 focus-within:bg-white transition shadow-sm">
              <MarketplaceIcon name="search" className="h-4 w-4 shrink-0 text-slate-400" />
              <label htmlFor="materials-search" className="sr-only">
                Search materials
              </label>
              <input
                id="materials-search"
                type="text"
                value={searchQuery}
                onChange={(e) => updateFilter('search', e.target.value || null)}
                placeholder="Search Cement, CenturyPly, Polycab wire, Asian Paints, Sinks..."
                className="min-h-11 w-full bg-transparent text-xs md:text-sm font-semibold text-slate-900 placeholder:text-slate-600 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => updateFilter('search', null)}
                  aria-label="Clear search"
                  data-tip="Clear search"
                  className={`relative -mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-slate-600 hover:text-slate-900 font-bold text-xs cursor-pointer ${ICON_TIP}`}
                >
                  <MarketplaceIcon name="close" className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {MATERIALS_ORDERING && (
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
                  {formatINR(cartTotalPaise)} + GST
                </span>
              )}
            </button>
          </div>
          )}
        </div>
      </header>

      <YourListLink className="max-w-7xl mx-auto px-4 md:px-8 py-4" />

      {/* Inside a category or a search the results come straight after the
          header, GoBuildMart's way; the banner is for the Materials home. */}
      {!isBrowsing && <StorefrontHero />}

      {/* The categories as big cards, GoBuildMart's way, on the Materials home
          only: inside a category the sidebar lists them instead. */}
      {!isBrowsing && (
      <section className="bg-white border-b border-slate-200 py-6 px-4 md:px-8" data-testid="category-grid">
        <div className="max-w-7xl mx-auto space-y-4">
          <h3 className="font-heading font-black text-lg md:text-xl text-slate-900">Explore Building Categories</h3>

          {/* --column caps the columns at 2, 3, 4 and 5; the rem minimum makes fewer of them when the text is enlarged. */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(8rem,var(--column))),1fr))] gap-3 [--column:34%] sm:[--column:26%] md:[--column:21%] lg:[--column:17%]">
            {visibleCategories.map((cat) => (
              // Straight to the list of its products, with the filters beside it.
              <Link
                key={cat.slug}
                to={`/materials?category=${encodeURIComponent(cat.slug)}`}
                aria-label={`${cat.label}: shop now`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--color-accent)] hover:shadow-md"
              >
                <span className="relative flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-slate-50 via-white to-slate-100">
                  <ProductPicture
                    src={cat.photo}
                    category={cat.slug}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    artClassName="h-24 w-24 dark:rounded-xl dark:bg-[#F9F9F9] transition-transform duration-300 group-hover:scale-110 sm:h-28 sm:w-28"
                  />
                </span>
                <span className="block px-3 pb-2 pt-1">
                  <span className="block font-heading text-sm font-black leading-tight text-slate-900">{cat.label}</span>
                  <span className="block truncate text-[11px] font-semibold text-slate-600">{cat.subtitle}</span>
                </span>
                <span className="mt-auto flex items-center justify-between bg-[var(--color-accent)] px-3 py-2 text-xs font-black text-white">
                  Shop now
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[var(--color-accent)] transition-transform group-hover:translate-x-0.5"
                  >
                    ›
                  </span>
                </span>
              </Link>
            ))}
          </div>
          {materialCategories.length > COLLAPSED_CATEGORY_COUNT && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllCategories((current) => !current)}
                aria-expanded={showAllCategories}
                className="min-h-11 text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                {showAllCategories ? 'Show fewer categories' : `Show all ${materialCategories.length} categories`}
              </button>
            </div>
          )}
        </div>
      </section>
      )}

      {!isBrowsing ? (
        <>
          <BulkStrip />
          <SellersNearYou pincode={place.pincode} onEnquire={setEnquiry} />
          <FeaturedProducts
            items={cards.slice(0, 8)}
            isLoading={isCatalogueLoading}
            error={catalogueError}
            onRetry={retryCatalogue}
            allProductsHref="/materials?view=all"
          />
          <BrandGrid brands={FILTER_BRANDS} />
          <HowItWorks />
          <WhyBuyHere />
          <SellerBand />
        </>
      ) : (
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-4">
        {/*
          On a phone the filters sit behind one button, as they do in the services
          directory, so the products are the first thing under the categories
          instead of a long box of checkboxes.
        */}
        <div className="lg:hidden flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen((current) => !current)}
            aria-expanded={filtersOpen}
            aria-controls="material-filters"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-black text-slate-900 cursor-pointer"
          >
            <MarketplaceIcon name="sliders" className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[var(--color-accent)] px-2 py-0.5 text-[10px] text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
          {!catalogueError && (
            <p className="text-xs font-semibold text-slate-600">
              {cardTotal} {cardTotal === 1 ? 'product' : 'products'}
            </p>
          )}
        </div>

        <aside
          id="material-filters"
          aria-label="Material filters"
          className={`${filtersOpen ? 'block' : 'hidden'} lg:block lg:col-span-3 space-y-3 h-fit lg:sticky lg:top-40 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto lg:overscroll-contain`}
        >
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-base font-semibold text-slate-900">Filter</h2>
            <div className="flex items-center gap-3">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="min-h-11 text-xs font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  Reset all
                </button>
              )}
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                data-tip="Close filters"
                className={`relative lg:hidden h-11 w-11 text-lg leading-none text-slate-600 cursor-pointer ${ICON_TIP}`}
              >
                ×
              </button>
            </div>
          </div>

          <MaterialFilters
            facets={facets}
            facetsQuery={facetsLoaded?.query ?? null}
            facetsError={facetsError}
            onRetryFacets={() => setFacetsAttempt((n) => n + 1)}
            categorySlug={categorySlug}
            selectedSubcategories={selectedSubcategories}
            selectedBrands={selectedBrands}
            selectedSellers={selectedSellers}
            inStockOnly={inStockOnly}
            minPrice={minPrice}
            maxPrice={maxPrice}
            allBrands={allBrands}
            onAllBrandsChange={setAllBrands}
            onCategoryChange={(slug) =>
              changeFilters((next) => {
                if (slug) next.set('category', slug);
                else next.delete('category');
                // Sub-categories belong to the category they were ticked in.
                next.delete('subcategory');
              })
            }
            onSubcategoriesChange={(slug, subs) =>
              changeFilters((next) => {
                next.set('category', slug);
                if (subs.length > 0) next.set('subcategory', subs.join(','));
                else next.delete('subcategory');
              })
            }
            onBrandsChange={(slugs) => updateFilter('brand', slugs.join(',') || null)}
            onSellersChange={(ids) => updateFilter('seller', ids.join(',') || null)}
            onInStockChange={(inStock) => updateFilter('inStock', inStock ? 'true' : null)}
            onPriceChange={(min, max) =>
              changeFilters((next) => {
                if (min) next.set('minPrice', min);
                else next.delete('minPrice');
                if (max) next.set('maxPrice', max);
                else next.delete('maxPrice');
              })
            }
          />
        </aside>

        <div ref={results} className="lg:col-span-9 space-y-6 scroll-mt-40">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Link to="/" className="hover:text-[var(--color-accent)]">Home</Link>
            <span aria-hidden="true">›</span>
            <Link to="/materials" className="hover:text-[var(--color-accent)]">Materials</Link>
            {categorySlug !== '' && (
              <>
                <span aria-hidden="true">›</span>
                {onlySubcategory ? (
                  <Link to={`/materials?category=${encodeURIComponent(categorySlug)}`} className="hover:text-[var(--color-accent)]">
                    {categoryName}
                  </Link>
                ) : (
                  <span className="text-slate-900">{categoryName}</span>
                )}
              </>
            )}
            {typeParent && typeParent.slug !== onlySlug && (
              <>
                <span aria-hidden="true">›</span>
                <Link
                  to={`/materials?category=${encodeURIComponent(categorySlug)}&subcategory=${encodeURIComponent(typeParent.slug)}`}
                  className="hover:text-[var(--color-accent)]"
                >
                  {typeParent.name}
                </Link>
              </>
            )}
            {onlySubcategory && (
              <>
                <span aria-hidden="true">›</span>
                <span className="text-slate-900">{onlySubcategory}</span>
              </>
            )}
          </nav>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200">
            <div>
              <h2 className="font-heading font-black text-lg text-slate-900" data-testid="shelf-heading">
                {categorySlug !== ''
                  ? (onlySubcategory ?? categoryName)
                  : searchQuery.trim() !== ''
                    ? `Results for "${searchQuery.trim()}"`
                    : 'Building products'}
              </h2>
              {!catalogueError && (
                <p className="text-xs text-slate-600 font-semibold mt-0.5">
                  Showing {cards.length === 0 ? 0 : `1–${cards.length}`} of {cardTotal} {cardTotal === 1 ? 'result' : 'results'} for {deliveryPincode}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="materials-sort" className="text-xs font-extrabold text-slate-600">Sort by:</label>
              <select
                id="materials-sort"
                value={sortBy}
                onChange={(e) => updateFilter('sort', SORT_PARAM[e.target.value] === 'relevance' ? null : (SORT_PARAM[e.target.value] ?? null))}
                className="min-h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 cursor-pointer"
              >
                <option value="Relevance">Recommended</option>
                <option value="PriceLowHigh">Price: Low to High</option>
                <option value="PriceHighLow">Price: High to Low</option>
              </select>
              {/* Grid cards or rows, remembered in the URL. */}
              <div role="group" aria-label="Layout" className="flex overflow-hidden rounded-xl border border-slate-200">
                {(['grid', 'list'] as const).map((each) => (
                  <button
                    key={each}
                    type="button"
                    aria-pressed={layout === each}
                    aria-label={each === 'grid' ? 'Show as grid' : 'Show as list'}
                    onClick={() => updateFilter('layout', each === 'grid' ? null : 'list')}
                    className={`flex h-11 w-11 items-center justify-center cursor-pointer ${
                      layout === each ? 'bg-[var(--color-accent)] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <MarketplaceIcon name={each === 'grid' ? 'grid' : 'menu'} className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
              {selectedCategory !== 'All' && (
                <li>
                  <FilterChip
                    label={categoryName}
                    onRemove={() =>
                      changeFilters((next) => {
                        next.delete('category');
                        next.delete('subcategory');
                      })
                    }
                  />
                </li>
              )}
              {categorySlug !== '' &&
                selectedSubcategories.map((slug) => (
                  <li key={`sub-${slug}`}>
                    <FilterChip
                      label={subcategoryName(slug)}
                      onRemove={() =>
                        updateFilter('subcategory', selectedSubcategories.filter((each) => each !== slug).join(',') || null)
                      }
                    />
                  </li>
                ))}
              {selectedBrands.map((slug) => (
                <li key={slug}>
                  <FilterChip
                    label={brandName(slug)}
                    onRemove={() => {
                      const next = selectedBrands.filter((item) => item !== slug);
                      updateFilter('brand', next.join(',') || null);
                    }}
                  />
                </li>
              ))}
              {selectedSellers.map((id) => (
                <li key={id}>
                  <FilterChip
                    label={sellerName(id)}
                    onRemove={() => updateFilter('seller', selectedSellers.filter((item) => item !== id).join(',') || null)}
                  />
                </li>
              ))}
              {inStockOnly && (
                <li>
                  <FilterChip label="In stock only" onRemove={() => updateFilter('inStock', null)} />
                </li>
              )}
              {priceLabel !== '' && (
                <li>
                  <FilterChip
                    label={priceLabel}
                    onRemove={() =>
                      changeFilters((next) => {
                        next.delete('minPrice');
                        next.delete('maxPrice');
                      })
                    }
                  />
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="min-h-11 text-xs font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  Clear all
                </button>
              </li>
            </ul>
          )}

          {isCatalogueLoading ? (
            <div role="status" aria-label="Loading products" className="space-y-3">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} variant="rectangular" className="h-28 rounded-2xl" />
              ))}
            </div>
          ) : catalogueError ? (
            <div
              role="alert"
              data-testid="catalogue-error"
              className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
            >
              <p>{catalogueError}</p>
              <button
                type="button"
                onClick={retryCatalogue}
                className="mt-2 rounded-full bg-rose-900 px-4 py-2 min-h-11 text-xs font-black text-white cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : shelf.length === 0 ? (
            <EmptyState
              title="No Construction Materials Found"
              description={
                searchQuery
                  ? `No materials match "${searchQuery}" with these filters.`
                  : activeFilterCount > 0
                    ? 'Nothing matches these filters yet. Try another category or brand.'
                    : 'Nothing is listed for this pincode yet.'
              }
              action={
                activeFilterCount > 0 || searchQuery ? (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="min-h-11 rounded-full bg-primary px-5 py-2 text-xs font-black text-white cursor-pointer"
                  >
                    Clear filters
                  </button>
                ) : (
                  <Link
                    to="/support?about=a%20material%20I%20could%20not%20find#ticket"
                    className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-xs font-black text-white no-underline"
                  >
                    Ask our team
                  </Link>
                )
              }
            />
          ) : (
            <>
            <ul
              className={layout === 'grid' ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(8rem,var(--column))),1fr))] gap-3 [--column:34%] sm:[--column:26%]' : 'space-y-3'}
              aria-label="Products"
            >
              {cards.map((prod, index) => {
                const item = {
                  skuCode: prod.id,
                  name: prod.name,
                  brand: prod.brand,
                  category: prod.category,
                  subcategory: prod.subcategory,
                  specification: prod.specification,
                  unit: prod.unit,
                  imageUrl: prod.imageUrl,
                  priceRange: prod.priceRange,
                  sellerCount: prod.sellerCount,
                  inStock: prod.inStock,
                  moreOptions: prod.moreOptions,
                };
                const onEnquire = () =>
                  setEnquiry({ kind: 'product', product: { skuCode: prod.id, name: prod.name, unit: prod.unit } });
                return layout === 'grid' ? (
                  <ProductCard key={prod.id} priority={index < 6} item={item} onEnquire={onEnquire} />
                ) : (
                  <ProductRow key={prod.id} priority={index < 3} item={item} onEnquire={onEnquire} />
                );
              })}
            </ul>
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
                  {/* Not a number: a page of products can be fewer cards. */}
                  {isLoadingMore ? 'Loading…' : 'Show more'}
                </button>
                <p className="text-xs font-semibold text-slate-600">
                  {cards.length} of {cardTotal} shown
                </p>
              </div>
            )}
            </>
          )}
        </div>
      </div>
      )}

      {MATERIALS_ORDERING && cartItemCount > 0 && (
        <div className="fixed bottom-20 left-4 right-4 md:hidden z-40">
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
            <span className="text-brand-gold text-base">{formatINR(cartTotalPaise)} + GST →</span>
          </button>
        </div>
      )}

      {MATERIALS_ORDERING && isCartDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 dark:bg-[#040C12]/65 backdrop-blur-sm flex justify-end">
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
                data-tip="Close cart"
                className={`group relative -m-1.5 flex h-11 w-11 items-center justify-center rounded-full text-slate-700 cursor-pointer ${ICON_TIP}`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 group-hover:bg-slate-300">
                  <MarketplaceIcon name="close" className="h-4 w-4" />
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6" data-testid="cart-drawer-items">
              {cart.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <MarketplaceIcon name="cart" className="mx-auto h-12 w-12 text-slate-300" />
                  <p className="font-bold text-slate-700 text-sm">Your order cart is empty.</p>
                  <p className="text-xs text-slate-600">
                    Add UltraTech cement, CenturyPly or Polycab wires to get started.
                  </p>
                </div>
              ) : (
                <>
                  {cartGroups.length > 1 && (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 leading-relaxed">
                      Your items come from {cartGroups.length} sellers. You check out once; items
                      from each seller are sent separately.
                    </p>
                  )}

                  {cartGroups.map((group) => {
                    return (
                      <section
                        key={group.sellerKey}
                        aria-label={`Sold by ${group.sellerName}`}
                        data-testid="cart-seller-group"
                      >
                        {/* No fee or "free above" here: delivery is this seller's own rate
                            for the pincode, priced by the server when the order is placed. */}
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-xs font-bold text-emerald-900">
                          <span>Sold by {group.sellerName}</span>
                          <span className="font-semibold text-emerald-800">
                            Delivery added when you place the order
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {group.items.map((item) => (
                            <div key={item.sku.offerId} className="py-4 flex gap-3 items-center">
                              <span className="flex w-14 h-14 items-center justify-center bg-slate-50 p-1 rounded-xl border border-slate-200 shrink-0">
                                <ProductPicture
                                  src={photoAt(item.sku.imageUrl, 480)}
                                  category={item.sku.category}
                                  alt={item.sku.name}
                                  className="h-full w-full object-contain"
                                  artClassName="h-full w-full dark:rounded-xl dark:bg-[#F9F9F9]"
                                />
                              </span>
                              <div className="flex-1 space-y-1">
                                <h4 className="font-bold text-xs text-slate-900 leading-snug line-clamp-1">
                                  {item.sku.name}
                                </h4>
                                <p className="text-[11px] text-slate-600 font-semibold">
                                  {formatINR(item.sku.pricePaise)} / {item.sku.unit} + GST
                                </p>

                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => addToCart(item.sku, -1)}
                                    aria-label={`Fewer ${item.sku.name}`}
                                    data-tip="Fewer"
                                    className={CART_STEP}
                                  >
                                    <span className="flex h-6 w-6 items-center justify-center rounded bg-slate-200">-</span>
                                  </button>
                                  <span className="font-mono font-bold text-xs text-slate-900">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => addToCart(item.sku, 1)}
                                    aria-label={`More ${item.sku.name}`}
                                    data-tip="More"
                                    className={CART_STEP}
                                  >
                                    <span className="flex h-6 w-6 items-center justify-center rounded bg-slate-200">+</span>
                                  </button>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-black text-xs text-slate-900 block">
                                  {formatINR(item.sku.pricePaise * item.quantity)} + GST
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-4">
                <div className="flex justify-between items-center text-base font-black text-slate-900 pt-1">
                  <span>Subtotal</span>
                  <span className="text-brand-ink text-xl font-heading">
                    {formatINR(cartTotalPaise)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 -mt-2">
                  GST is added at checkout, and delivery when you place the order.
                </p>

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
                  className="w-full text-xs font-bold text-slate-600 hover:text-slate-800 bg-transparent border-none cursor-pointer"
                >
                  Empty cart
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <EnquireDialog target={enquiry} pincode={place.pincode} onClose={() => setEnquiry(null)} />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default MaterialsPage;
