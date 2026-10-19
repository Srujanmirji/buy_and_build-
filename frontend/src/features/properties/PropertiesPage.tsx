import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { useUrlFilter } from '../../lib/useUrlFilter';
import { budgetsFor, findBand } from './budgetBands';
import { RouteErrorBoundary } from '../../app/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../lib/publicPageCache';
import { DEFAULT_PLACE, placeLabel, useSelectedPlace } from '../../lib/locationStore';
import { LocationPickerModal } from '../../app/LocationPickerModal';
import { PropertyCard } from './components/PropertyCard';
import { PropertyFilterBar } from './components/PropertyFilterBar';
import { listingQueryFromParams, type PropertyFilterState } from './propertyFilters';
import { SponsoredPropertyListing } from './components/SponsoredPropertyListing';
import { searchListings } from './listings.search';
import type { ListingSearchResult } from '@buybuild/contracts/types';
import { PropertySponsoredBanner } from './components/PropertySponsoredBanner';
import { PropertySidebarAd } from './components/PropertySidebarAd';
import {
  PROPERTY_SPONSORED_BANNERS,
  PROPERTY_SPONSORED_LISTINGS,
  PROPERTY_SIDEBAR_ADS,
} from './ads/propertyAdFixtures';
import { usePremium } from '../../lib/premium.api';

interface PropertiesLoaderData {
  /** The query these results answer, so the browser knows not to repeat it. */
  queryKey: string;
  results: ListingSearchResult;
}

/**
 * The search, run on the server.
 *
 * Fetched raw, this page used to contain no listing text at all — a crawler
 * saw an empty shell, which is what blocked every locality page we plan to
 * build. The browser takes over from here: changing a filter writes the URL,
 * and the loader runs again.
 *
 * A failure is thrown rather than rendered. An outage should answer 500, not
 * serve a cacheable page that says there are no properties.
 */
export async function loader({ request }: LoaderFunctionArgs): Promise<PropertiesLoaderData> {
  // The server does not know where the visitor said they are — that lives in
  // their browser — so it answers for the default place and the browser
  // re-runs the search once it knows better.
  const query = listingQueryFromParams(
    new URL(request.url).searchParams,
    placeLabel(DEFAULT_PLACE),
    new Date(),
  );

  return { queryKey: JSON.stringify(query), results: await searchListings(query) };
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data }) => {
  const total = data?.results.total ?? 0;

  return [
    { title: 'Properties for sale and rent — Buy N Build' },
    {
      name: 'description',
      content: total
        ? `${total} propert${total === 1 ? 'y' : 'ies'} for sale and rent on Buy N Build. Filter by locality, budget, BHK and furnishing, and contact the owner.`
        : 'Properties for sale and rent on Buy N Build. Filter by locality, budget, BHK and furnishing, and contact the owner.',
    },
  ];
};

export function PropertiesPage({ loaderData }: { loaderData?: PropertiesLoaderData }) {
  const premium = usePremium();

  // Filters live in the URL, so a filtered page can be shared, bookmarked and
  // indexed. For a marketplace those links are how people arrive.
  /**
   * The city defaults to wherever the user has said they are, not to a fixed
   * city. It stays in the URL so a filtered page is still shareable — the
   * default simply is not written there.
   */
  const place = useSelectedPlace();
  const [selectedCity, setSelectedCity] = useUrlFilter('city', placeLabel(place));
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useUrlFilter('q', '');
  const [activePropertyTab, setActivePropertyTab] = useUrlFilter(
    'tab',
    'buy',
    ['buy', 'rent', 'commercial', 'plots'] as const,
  );
  const [sortBy, setSortBy] = useUrlFilter('sort', 'Relevance');
  const [bhk, setBhk] = useUrlFilter('bhk', '');
  const [furnishing, setFurnishing] = useUrlFilter('furnishing', '');
  const [possession, setPossession] = useUrlFilter('possession', '');
  const [owner, setOwner] = useUrlFilter('owner', '');
  const [verified, setVerified] = useUrlFilter('verified', '');
  const [available, setAvailable] = useUrlFilter('available', '');
  const filterState: PropertyFilterState = {
    bhk,
    furnishing,
    possession,
    ownerOnly: owner === '1',
    verifiedOnly: verified === '1',
    available,
  };
  const changeFilters = (next: Partial<PropertyFilterState>) => {
    if (next.bhk !== undefined) setBhk(next.bhk);
    if (next.furnishing !== undefined) setFurnishing(next.furnishing);
    if (next.possession !== undefined) setPossession(next.possession);
    if (next.ownerOnly !== undefined) setOwner(next.ownerOnly ? '1' : '');
    if (next.verifiedOnly !== undefined) setVerified(next.verifiedOnly ? '1' : '');
    if (next.available !== undefined) setAvailable(next.available);
  };
  /**
   * One URL write for all six keys. Six separate setter calls in a row would
   * each start from the same stale URL, and only the last would land.
   */
  const [, setSearchParams] = useSearchParams();
  const clearFilters = () =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of ['bhk', 'furnishing', 'possession', 'owner', 'verified', 'available']) {
          next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  const sponsoredListing = PROPERTY_SPONSORED_LISTINGS.find((campaign) => campaign.active);

  const [results, setResults] = useState<ListingSearchResult>(
    loaderData?.results ?? { items: [], total: 0 },
  );
  const [isLoading, setIsLoading] = useState(!loaderData);
  const [loadError, setLoadError] = useState('');
  const [budgetId, setBudgetId] = useUrlFilter('budget', 'all');

  /**
   * The tabs are a shopper's language; the API speaks its own. Commercial and
   * plots are property types rather than purposes, so they map across rather
   * than one-to-one.
   */
  const isRenting = activePropertyTab === 'rent';
  const budgets = budgetsFor(isRenting);
  const budget = findBand(budgets, budgetId);

  /**
   * The same derivation the loader used, from the same URL — see
   * listingQueryFromParams. The filters are all in the URL already; only the
   * chosen place is not, and that is the one thing the server cannot know.
   */
  const [searchParamsForQuery] = useSearchParams();
  const query = listingQueryFromParams(searchParamsForQuery, placeLabel(place), new Date());
  const queryKey = JSON.stringify(query);

  /**
   * The server already ran this exact search, so the first render does not run
   * it again. Anything else — a filter, a place, a different tab — does.
   */
  const servedQueryKey = useRef(loaderData?.queryKey);

  useEffect(() => {
    if (servedQueryKey.current === queryKey) {
      servedQueryKey.current = undefined;
      return;
    }

    let isCurrent = true;
    setIsLoading(true);

    searchListings(JSON.parse(queryKey) as typeof query)
      .then((found) => {
        // Filters change faster than requests return; without this an earlier
        // search can land after a later one and show the wrong list.
        if (!isCurrent) return;
        setResults(found);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load listings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [queryKey]);




  return (
    <div className="bg-slate-50 min-h-screen pb-20" data-testid="properties-page">
      {/* Hidden Accessible H1 for Automated Route Test Suite */}
      <h1 className="sr-only">Properties for Buy &amp; Rent</h1>

      {/* Top Forest Teal Search Hero Section (Buy N Build Unified Theme) */}
      <div className="bg-brand-ink text-white py-10 px-4 md:px-8 border-b border-emerald-950">
        <div className="max-w-7xl mx-auto lg:flex lg:items-start lg:justify-between lg:gap-8">
          {/* Left: Search & Filters */}
          <div className="flex-1 space-y-6">
            <div className="space-y-1">
              <h2 className="font-heading font-black text-3xl md:text-4xl text-white tracking-tight pt-1">
                Properties in {selectedCity}
              </h2>
              <p className="text-emerald-100/80 text-sm font-medium">
                Homes, plots and commercial space, listed by owners, agents and builders.{' '}
                <Link to="/properties/in" className="font-bold text-white underline underline-offset-2">
                  Browse by city and locality
                </Link>
              </p>
            </div>

            {/* Property Search Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {[
                { id: 'buy', label: 'BUY' },
                { id: 'rent', label: 'RENT' },
                { id: 'commercial', label: 'COMMERCIAL' },
                { id: 'plots', label: 'PLOTS / LAND' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePropertyTab(tab.id as typeof activePropertyTab)}
                  className={`px-5 py-2 rounded-t-xl font-black text-xs transition-all cursor-pointer border-b-2 ${
                    activePropertyTab === tab.id
                      ? 'bg-white text-slate-900 border-amber-500 shadow-md'
                      : 'bg-emerald-900/60 text-emerald-200 hover:bg-emerald-900 border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Multi-Input Search Container */}
            <div className="bg-white rounded-2xl p-2.5 shadow-2xl grid grid-cols-1 md:grid-cols-12 gap-2 border border-slate-100 text-slate-800">
              {/*
                Opens the same picker the header uses. This was a list of four
                cities, so a buyer in Belagavi or Mysuru could not search where
                they actually were — and it disagreed with the header, which had
                already moved on to the whole country.
              */}
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                aria-label={`Searching in ${selectedCity}. Change location`}
                className="md:col-span-3 flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:border-slate-300 transition-colors"
              >
                <span className="text-emerald-700 text-sm" aria-hidden="true">📍</span>
                <span className="w-full truncate text-left text-xs font-extrabold text-slate-800">
                  {selectedCity}
                </span>
                <span className="text-slate-400 text-xs" aria-hidden="true">▾</span>
              </button>

              {/* Keyword / Locality Search Input */}
              <div className="md:col-span-4 flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 text-sm">🔍</span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder='Search a locality, project or "3 BHK"'
                  className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              {/* Budget Range Selector */}
              <div className="md:col-span-3 flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 text-xs font-bold">₹</span>
                <select
                  aria-label="Budget"
                  value={budget.id}
                  onChange={(event) => setBudgetId(event.target.value)}
                  className="w-full bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer"
                >
                  {budgets.map((band) => (
                    <option key={band.id} value={band.id}>
                      {band.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Search Action Button */}
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('property-results')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="w-full h-full py-3 bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs rounded-xl transition-colors shadow-md cursor-pointer border-none flex items-center justify-center gap-2"
                >
                  <span>Search</span>
                  <span>🔍</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Hero Ad Slot (desktop only) */}
          {(() => {
            const activeAds = PROPERTY_SIDEBAR_ADS.filter((b) => b.active);
            const heroAd = activeAds[1] || activeAds[0];
            if (!heroAd) return null;
            return (
              <div className="hidden lg:block w-[300px] shrink-0 mt-6 lg:mt-0">
                <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 overflow-hidden">
                  {heroAd.image && (
                    <img
                      src={heroAd.image}
                      alt={heroAd.headline}
                      className="w-full h-36 object-cover"
                    />
                  )}
                  <div className="p-4 space-y-2">
                    <span className="text-[10px] font-black text-emerald-300/80 uppercase tracking-wider">
                      {heroAd.disclosureLabel}
                    </span>
                    <h4 className="font-heading font-black text-sm text-white leading-tight">
                      {heroAd.headline}
                    </h4>
                    <p className="text-[11px] text-emerald-100/70 font-medium leading-relaxed">
                      {heroAd.supportingText}
                    </p>
                    <a
                      href={heroAd.destination}
                      className="inline-block mt-1 px-4 py-2 bg-amber-400 hover:bg-amber-500 text-brand-ink text-xs font-black rounded-lg transition-colors no-underline shadow-sm"
                    >
                      Click Here
                    </a>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Quick Filter Pills Bar */}
      <div className="bg-white border-b border-slate-200 py-3 px-4 md:px-8 sticky top-16 z-30 shadow-sm">
        <PropertyFilterBar
          state={filterState}
          tab={activePropertyTab}
          onChange={changeFilters}
          onClear={clearFilters}
        />
      </div>

      {/* Sponsored Banner Placement (Immediately after Quick Filters) */}
      <PropertySponsoredBanner campaign={PROPERTY_SPONSORED_BANNERS.find((b) => b.active)} />

      {/* Main 2-Column Section: Property Listings + Locality Insights Sidebar */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Real Estate Listings Cards */}
        <main className="lg:col-span-12 space-y-6">
          {/* Results Header Control Strip */}
          <div
            id="property-results"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm scroll-mt-24"
          >
            <div>
              <h3 className="font-heading font-extrabold text-lg text-slate-900">
                {/* The heading said "for Sale" on the rent tab too. */}
                Properties {isRenting ? 'to Rent' : 'for Sale'} in {selectedCity}
              </h3>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                {isLoading
                  ? 'Loading listings…'
                  : `Showing ${results.items.length} of ${results.total} published ${
                      results.total === 1 ? 'listing' : 'listings'
                    }`}
              </p>
            </div>

            <div className="flex items-center gap-3">
              {/* Sort Dropdown */}
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800">
                <span className="text-slate-400 font-medium">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="bg-transparent font-bold focus:outline-none cursor-pointer"
                >
                  <option value="Relevance">Relevance ▾</option>
                  <option value="PriceLowHigh">Price: Low to High ▾</option>
                  <option value="PriceHighLow">Price: High to Low ▾</option>
                </select>
              </div>
            </div>
          </div>

          {/* Listings, from the server. Previously two hand-written cards. */}
          {isLoading && (
            <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
              Loading listings…
            </div>
          )}

          {!isLoading && loadError && (
            <div
              role="alert"
              data-testid="listings-error"
              className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
            >
              {loadError}
            </div>
          )}

          {!isLoading && !loadError && results.items.length === 0 && (
            <div className="py-16 text-center" data-testid="listings-empty">
              <p className="text-sm font-bold text-slate-700">
                No properties match these filters.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try a different city, or clear the search.
              </p>
            </div>
          )}

          {!isLoading &&
            !loadError &&
            results.items.map((listing, index) => (
              <Fragment key={listing.id}>
                <PropertyCard listing={listing} />
                {/*
                  After the first organic result, never before it. An advertiser
                  may sit among the listings but may not buy the top of the page.
                */}
                {index === 0 && sponsoredListing && (
                  <SponsoredPropertyListing campaign={sponsoredListing} />
                )}
              </Fragment>
            ))}

          {/* Property Card 3: Unlock Premium Owner Listings */}
          {premium?.isEnabled && (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col md:flex-row items-center justify-between gap-6 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-2xl shrink-0 shadow-sm">
                🔒
              </div>
              <div className="space-y-1">
                <h4 className="font-heading font-extrabold text-lg text-slate-900">
                  Contact more owners each month
                </h4>
                <p className="text-sm text-slate-600 font-medium">
                  Free accounts see five contact numbers a month. Premium lifts that limit.
                </p>
              </div>
            </div>

            <Link
              to="/account"
              className="bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs px-6 py-3 rounded-xl transition-colors shadow-sm no-underline shrink-0"
            >
              See Premium
            </Link>
          </div>
          )}

          {/* Mobile Sidebar Ad Placement (Shown below results on mobile screens) */}
          <PropertySidebarAd
            campaign={PROPERTY_SIDEBAR_ADS.find((b) => b.active)}
            className="block lg:hidden"
          />
        </main>

      </div>

      {/*
        Choosing here updates the shared location as well as this page's filter,
        so the header and the search agree instead of holding separate opinions.
      */}
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        onSelectCity={setSelectedCity}
      />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PropertiesPage;

/**
 * A failure here renders inside the shell, not instead of it: the header,
 * footer and navigation stay, so a visitor who hits a dead listing can go
 * somewhere else.
 */
export { RouteErrorBoundary as ErrorBoundary };
