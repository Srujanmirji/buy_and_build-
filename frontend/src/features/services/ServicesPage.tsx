import { Fragment, useEffect, useState } from 'react';
import { useUrlFilter } from '../../lib/useUrlFilter';
import { placeLabel, useSelectedPlace } from '../../lib/locationStore';
import { LocationPickerModal } from '../../app/LocationPickerModal';
import { ProviderCard } from './components/ProviderCard';
import { SponsoredProviderCard } from './components/SponsoredProviderCard';
import { searchProviders } from './providers.search';
import type { ProviderSearchResult } from '@buybuild/contracts/types';
import { ServiceSponsoredStrip } from './components/ServiceSponsoredStrip';
import { ServiceSidebarAd } from './components/ServiceSidebarAd';
import {
  SERVICE_FEATURED_STRIP_ADS,
  SERVICE_SPONSORED_PROVIDERS,
  SERVICE_SIDEBAR_ADS,
} from './ads/serviceAdFixtures';

export function ServicesPage() {

  // Filters live in the URL — see PropertiesPage for why.
  /**
   * The city defaults to wherever the user has said they are, not to a fixed
   * city. It stays in the URL so a filtered page is still shareable — the
   * default simply is not written there.
   */
  const place = useSelectedPlace();
  const [selectedCity, setSelectedCity] = useUrlFilter('city', placeLabel(place));
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useUrlFilter('q', '');
  const [activeCategory, setActiveCategory] = useUrlFilter('category', 'All');

  const sponsoredProvider = SERVICE_SPONSORED_PROVIDERS.find((campaign) => campaign.active);

  const [results, setResults] = useState<ProviderSearchResult>({ items: [], total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  /**
   * The chips are a customer's words; the API has its own. "Architects" is a
   * category, but "All" means no filter rather than a category called All.
   */
  const query = {
    city: selectedCity,
    q: searchQuery || undefined,
    category: activeCategory === 'All' ? undefined : activeCategory.toLowerCase(),
    // Newest first. There is no way to review a business yet, so any rating
    // order would rank on numbers nobody earned.
    sort: 'recent',
  };
  const queryKey = JSON.stringify(query);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);

    searchProviders(JSON.parse(queryKey) as typeof query)
      .then((found) => {
        // Filters change faster than requests return; without this an earlier
        // search can land after a later one and show the wrong list.
        if (!isCurrent) return;
        setResults(found);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load providers.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [queryKey]);

  useEffect(() => {
    document.title = 'Local Services Directory — Buy N Build';
  }, []);


  const categoryIcons = [
    { icon: '🏗️', label: 'Contractors' },
    { icon: '📐', label: 'Architects' },
    { icon: '⚡', label: 'Electricians' },
    { icon: '🔧', label: 'Plumbers' },
    { icon: '🎨', label: 'Interior Design' },
    { icon: '🏠', label: 'Civil Works' },
    { icon: '🪜', label: 'Carpenters' },
    { icon: '🧱', label: 'Masonry' },
    { icon: '🧹', label: 'Pest Control' },
    { icon: '📦', label: 'Packers & Movers' },
    { icon: '🏬', label: 'Commercial' },
    { icon: '🔑', label: 'Estate Agents' },
    { icon: '🏦', label: 'Loans' },
    { icon: '🛠️', label: 'Equipment Hire' },
    { icon: '🚪', label: 'Doors & Windows' },
    { icon: '🔌', label: 'Solar Energy' },
    { icon: '🚰', label: 'Waterproofing' },
    { icon: '🔒', label: 'Security CCTV' },
    { icon: '🚚', label: 'Transport' },
    { icon: '📑', label: 'Popular Categories' },
  ];

  return (
    <div className="bg-slate-50 min-h-screen pb-20 relative" data-testid="services-page">
      {/* Hidden Accessible H1 for Automated Test Suite */}
      <h1 className="sr-only">Local Services Directory</h1>

      {/* Top Deep Forest Teal Hero Search Section (Buy N Build Unified Theme) */}
      <div className="bg-brand-ink text-white py-10 px-4 md:px-8 border-b border-emerald-950">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="space-y-1">
            <h2 className="font-heading font-black text-3xl md:text-4xl text-white tracking-tight pt-1">
              Trades and services in {selectedCity}
            </h2>
            <p className="text-emerald-100/80 text-sm font-medium">
              Plumbers, electricians, contractors and architects who work in your area.
            </p>
          </div>

          {/* Unified Dual-Search Bar */}
          <div className="bg-white rounded-2xl p-2.5 shadow-2xl flex flex-col md:flex-row items-center gap-2 border border-slate-100 text-slate-800">
            {/* Opens the shared picker — see PropertiesPage for why. */}
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              aria-label={`Searching in ${selectedCity}. Change location`}
              className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 w-full md:w-56 shrink-0 cursor-pointer hover:border-slate-300 transition-colors"
            >
              <span className="text-emerald-700 text-sm" aria-hidden="true">📍</span>
              <span className="w-full truncate text-left text-xs font-extrabold text-slate-800">
                {selectedCity}
              </span>
              <span className="text-slate-400 text-xs" aria-hidden="true">▾</span>
            </button>

            {/* Main Search Input */}
            <div className="flex items-center gap-3 px-3 py-2 w-full flex-1 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-400 text-sm">🔍</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for Architects, Electricians, Plumbers, Contractors..."
                className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            {/* Search Action Button */}
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('provider-results')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="w-full md:w-auto px-6 py-3 bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs rounded-xl transition-colors shadow-md cursor-pointer border-none flex items-center justify-center gap-2 shrink-0"
            >
              <span>Find Specialists</span>
              <span>🔍</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sponsored Provider Strip Placement (Immediately below Search Hero section) */}
      <ServiceSponsoredStrip
        campaigns={SERVICE_FEATURED_STRIP_ADS}
      />

      {/* Iconic Category Grid (20 Items) */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-10">
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-6">
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-10 gap-4 text-center">
            {categoryIcons.map((item) => {
              const isSelected = activeCategory === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setActiveCategory(isSelected ? 'All' : item.label)}
                  className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 border border-emerald-300 scale-105'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-13 h-13 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-2xl shadow-sm">
                    {item.icon}
                  </div>
                  <span className="text-[11px] font-bold text-slate-700 leading-tight">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Service Provider Directory Section */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h3 className="font-heading font-extrabold text-xl text-slate-900">
              Verified Trade Specialists &amp; Service Directory
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Connect directly with verified professionals in {selectedCity}
            </p>
          </div>

        </div>

        {/* Main 2-Column Section: Service Providers + Directory Sidebar */}
        <div id="provider-results" className="grid grid-cols-1 lg:grid-cols-12 gap-8 scroll-mt-24">
          {/* Directory Provider List */}
          <main className="lg:col-span-12 space-y-6">
            {/* Providers, from the database. Previously three fixed cards. */}
            {isLoading && (
              <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
                Loading providers…
              </div>
            )}

            {!isLoading && loadError && (
              <div
                role="alert"
                data-testid="providers-error"
                className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
              >
                {loadError}
              </div>
            )}

            {!isLoading && !loadError && results.items.length === 0 && (
              <div className="py-16 text-center" data-testid="providers-empty">
                <p className="text-sm font-bold text-slate-700">
                  No providers match these filters.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Try another trade, or clear the search.
                </p>
              </div>
            )}

            {!isLoading &&
              !loadError &&
              results.items.map((provider, index) => (
                <Fragment key={provider.id}>
                  <ProviderCard provider={provider} />
                  {/* After the first organic result, never before it. */}
                  {index === 0 && sponsoredProvider && (
                    <SponsoredProviderCard campaign={sponsoredProvider} />
                  )}
                </Fragment>
              ))}

            {/* Mobile Sidebar Ad Placement (Shown below results on mobile screens) */}
            <ServiceSidebarAd
              campaign={SERVICE_SIDEBAR_ADS.find((b) => b.active)}
              className="block lg:hidden"
            />
          </main>

        </div>
      </div>

      {/* Service Detail Modal */}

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
export default ServicesPage;
