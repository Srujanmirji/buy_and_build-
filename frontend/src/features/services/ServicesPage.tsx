import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useUrlFilter } from '../../lib/useUrlFilter';
import { placeLabel, useSelectedPlace } from '../../lib/locationStore';
import { LocationPickerModal } from '../../app/LocationPickerModal';
import { ProviderCard } from './components/ProviderCard';
import { SponsoredProviderCard } from './components/SponsoredProviderCard';
import { searchProviders } from './providers.search';
import type { ProviderSearchResult } from '@buybuild/contracts/types';
import { ServiceSponsoredStrip } from './components/ServiceSponsoredStrip';
import { ServiceSidebarAd } from './components/ServiceSidebarAd';
import { ServiceAdvertiseModal } from './components/ServiceAdvertiseModal';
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
  const [activeTab, setActiveTab] = useUrlFilter('tab', 'all', ['all', 'today', 'rated'] as const);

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
    // The "Top rated" tab is a sort, not a filter — showing only five-star
    // providers would hide everyone else rather than rank them.
    sort: activeTab === 'rated' ? 'rating' : activeTab === 'today' ? 'recent' : 'rating',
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
  const [isAdvertiseModalOpen, setIsAdvertiseModalOpen] = useState(false);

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

      {/* Floating Right Side Action Tabs */}
      <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setIsAdvertiseModalOpen(true)}
          aria-label="Advertise With Us"
          className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-2 py-4 rounded-l-xl tracking-wider uppercase shadow-lg border-none cursor-pointer [writing-mode:vertical-rl]"
        >
          📢 Advertise With Us
        </button>
        {/* Had no onClick at all, so the one route onto the directory did nothing. */}
        <Link
          to="/services/list-your-business"
          aria-label="List your business free"
          className="bg-brand-ink hover:bg-slate-950 text-white font-black text-xs px-2 py-4 rounded-l-xl tracking-wider uppercase shadow-lg cursor-pointer [writing-mode:vertical-rl] no-underline"
        >
          📑 Free Listing
        </Link>
      </div>

      {/* Top Deep Forest Teal Hero Search Section (Buy N Build Unified Theme) */}
      <div className="bg-brand-ink text-white py-10 px-4 md:px-8 border-b border-emerald-950">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="space-y-1">
            <span className="bg-emerald-800/80 text-emerald-300 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full border border-emerald-700/60 inline-block">
              🛠️ VERIFIED TRADE SPECIALISTS &amp; SERVICES DIRECTORY
            </span>
            <h2 className="font-heading font-black text-3xl md:text-4xl text-white tracking-tight pt-1">
              Search across 50,000+ Trade Specialists
            </h2>
            <p className="text-emerald-100/80 text-xs md:text-sm font-medium">
              Connect directly with verified architects, plumbers, electricians, contractors, and
              interior designers.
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
              <span className="text-slate-400 text-sm cursor-pointer hover:text-slate-600">🎙️</span>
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

      {/* Hero Category Banners Row */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Card 1: Main Offer Banner */}
          <div className="md:col-span-4 bg-amber-50/90 rounded-2xl border border-amber-200/80 p-6 flex flex-col justify-between relative overflow-hidden min-h-[190px]">
            <div className="space-y-2 max-w-[65%] z-10">
              <span className="bg-amber-200/70 text-amber-900 text-[10px] font-black uppercase px-2 py-0.5 rounded">
                Special Offer
              </span>
              <h3 className="font-heading font-black text-lg text-slate-900 leading-tight">
                Get Construction &amp; Property Loans
              </h3>
              <p className="text-[11px] text-slate-600 font-medium">
                At competitive interest rate starting from{' '}
                <span className="font-bold text-amber-800">8.50% p.a.</span>
              </p>
            </div>

            <div className="pt-4 z-10">
              <button
                type="button"
                className="bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs px-4 py-2 rounded-xl transition-colors shadow-sm cursor-pointer border-none"
              >
                Apply Now →
              </button>
            </div>

            <div className="absolute right-0 bottom-0 w-36 h-full opacity-90 pointer-events-none">
              <img
                src="/trade_contractor_banner.jpg"
                alt="Promo"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>

          {/* Card 2: B2B Quick Quotes */}
          <div className="md:col-span-2 bg-brand-ink rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-sm border border-emerald-950">
            <div>
              <span className="font-black text-xl tracking-tight block">B2B</span>
              <span className="text-xs font-semibold text-emerald-200 block">Quick Quotes</span>
            </div>
            <button
              type="button"
              className="bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white text-[11px] font-bold px-3 py-1 rounded-lg self-start cursor-pointer border-none"
            >
              Explore &gt;
            </button>
          </div>

          {/* Card 3: Repairs & Services */}
          <div className="md:col-span-2 bg-slate-900 rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-sm">
            <img
              src="/repairs_technician_banner.jpg"
              alt="Repairs"
              className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-overlay"
            />
            <div className="relative z-10">
              <span className="text-[10px] font-black tracking-widest text-emerald-300 block uppercase">
                REPAIRS &amp; SERVICES
              </span>
              <span className="font-extrabold text-sm leading-tight block mt-1">
                Get Nearest Vendor
              </span>
            </div>
            <span className="relative z-10 text-white font-bold text-lg">›</span>
          </div>

          {/* Card 4: Real Estate */}
          <div className="md:col-span-2 bg-gradient-to-b from-brand-ink to-emerald-900 rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-sm">
            <img
              src="/lodha_bellevue.jpg"
              alt="Real Estate"
              className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-overlay"
            />
            <div className="relative z-10">
              <span className="text-[10px] font-black tracking-widest text-emerald-300 block uppercase">
                REAL ESTATE
              </span>
              <span className="font-extrabold text-sm leading-tight block mt-1">Finest Agents</span>
            </div>
            <span className="relative z-10 text-white font-bold text-lg">›</span>
          </div>

          {/* Card 5: Contractors */}
          <div className="md:col-span-2 bg-gradient-to-b from-emerald-800 to-teal-900 rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-sm">
            <img
              src="/trade_contractor_banner.jpg"
              alt="Contractors"
              className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-overlay"
            />
            <div className="relative z-10">
              <span className="text-[10px] font-black tracking-widest text-emerald-200 block uppercase">
                CONTRACTORS
              </span>
              <span className="font-extrabold text-sm leading-tight block mt-1">
                Contact Provider
              </span>
            </div>
            <span className="relative z-10 text-white font-bold text-lg">›</span>
          </div>
        </div>
      </div>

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

          <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-slate-200 text-xs font-bold text-slate-700">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-brand-ink text-white font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Specialists
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'today'
                  ? 'bg-brand-ink text-white font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              📅 Available Today
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rated')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'rated'
                  ? 'bg-brand-ink text-white font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ⭐ Top Rated
            </button>
          </div>
        </div>

        {/* Main 2-Column Section: Service Providers + Directory Sidebar */}
        <div id="provider-results" className="grid grid-cols-1 lg:grid-cols-12 gap-8 scroll-mt-24">
          {/* Directory Provider List */}
          <main className="lg:col-span-8 space-y-6">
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

          {/* Directory Insights & Ad Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Widget: Directory Stats */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h4 className="font-heading font-extrabold text-base text-slate-900 flex items-center gap-2">
                  <span>📊</span>
                  <span>Trade Verification Stats</span>
                </h4>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Verified trade partners in {selectedCity}
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="font-bold text-slate-700">Verified Contractors</span>
                  <span className="font-black text-brand-ink">1,240+</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="font-bold text-slate-700">Licensed Electricians</span>
                  <span className="font-black text-brand-ink">890+</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="font-bold text-slate-700">Architectural Practices</span>
                  <span className="font-black text-brand-ink">450+</span>
                </div>
              </div>
            </div>

            {/* Desktop Sidebar Ad Placement (Shown below verified stats on desktop) */}
            <ServiceSidebarAd
              campaign={SERVICE_SIDEBAR_ADS.find((b) => b.active)}
              className="hidden lg:block"
            />
          </aside>
        </div>
      </div>

      {/* Service Detail Modal */}

      {/* Advertise With Us Modal */}
      <ServiceAdvertiseModal
        isOpen={isAdvertiseModalOpen}
        onClose={() => setIsAdvertiseModalOpen(false)}
      />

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
