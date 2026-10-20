import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { LocationPickerModal } from '../../../shared/components/LocationPickerModal';
import { ProviderCard } from '../components/ProviderCard';
import { searchProviders } from '../providers-search.api';
import type { ProviderSearchResult } from '@buybuild/contracts/types';
import { type MarketplaceIconName, MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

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


  const categoryIcons: { icon: MarketplaceIconName; label: string }[] = [
    { icon: 'crane', label: 'Contractors' },
    { icon: 'ruler', label: 'Architects' },
    { icon: 'zap', label: 'Electricians' },
    { icon: 'droplet', label: 'Plumbers' },
    { icon: 'brush', label: 'Interior Design' },
    { icon: 'home', label: 'Civil Works' },
    { icon: 'tool', label: 'Carpenters' },
    { icon: 'brick', label: 'Masonry' },
    { icon: 'shield', label: 'Pest Control' },
    { icon: 'box', label: 'Packers & Movers' },
    { icon: 'building', label: 'Commercial' },
    { icon: 'key', label: 'Estate Agents' },
    { icon: 'bank', label: 'Loans' },
    { icon: 'tool', label: 'Equipment Hire' },
    { icon: 'grid', label: 'Doors & Windows' },
    { icon: 'sun', label: 'Solar Energy' },
    { icon: 'droplet', label: 'Waterproofing' },
    { icon: 'lock', label: 'Security CCTV' },
    { icon: 'truck', label: 'Transport' },
    { icon: 'layers', label: 'Popular Categories' },
  ];

  return (
    <div className="bg-slate-50 min-h-screen pb-20 relative" data-testid="services-page">
      <h1 className="sr-only">Local Services Directory</h1>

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

          <div className="bg-white rounded-2xl p-2.5 shadow-2xl flex flex-col md:flex-row items-center gap-2 border border-slate-100 text-slate-800">
            {/* Opens the shared picker — see PropertiesPage for why. */}
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              aria-label={`Searching in ${selectedCity}. Change location`}
              className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 w-full md:w-56 shrink-0 cursor-pointer hover:border-slate-300 transition-colors"
            >
              <MarketplaceIcon name="pin" className="h-4 w-4 shrink-0 text-emerald-700" />
              <span className="w-full truncate text-left text-xs font-extrabold text-slate-800">
                {selectedCity}
              </span>
              <MarketplaceIcon name="chevron" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>

            <div className="flex items-center gap-3 px-3 py-2 w-full flex-1 bg-slate-50 rounded-xl border border-slate-200">
              <MarketplaceIcon name="search" className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for Architects, Electricians, Plumbers, Contractors..."
                className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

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
              <MarketplaceIcon name="search" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <section aria-label="From Buy N Build" className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-amber-300/80 shadow-sm p-5">
          <div>
            <p className="font-heading font-extrabold text-base text-slate-900">
              Run a plumbing, electrical or contracting business?
            </p>
            <p className="text-xs text-slate-600 font-medium mt-1">
              List it free. Customers find you by trade and area.
            </p>
          </div>
          <Link
            to="/services/list-your-business"
            className="inline-flex min-h-11 items-center gap-1 text-xs font-black text-brand-ink shrink-0"
          >
            List your business free
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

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
                  <div className="w-13 h-13 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-700 shadow-sm">
                    <MarketplaceIcon name={item.icon} className="h-6 w-6" />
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

        <div id="provider-results" className="grid grid-cols-1 lg:grid-cols-12 gap-8 scroll-mt-24">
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
              results.items.map((provider) => <ProviderCard key={provider.id} provider={provider} />)}

          </main>

        </div>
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
export default ServicesPage;
