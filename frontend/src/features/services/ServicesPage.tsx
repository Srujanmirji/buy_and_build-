import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { CITIES_LIST } from '../../lib/locationStore';
import { ContactPanel } from '@buybuild/ui/ContactPanel';
import { ServiceDetailModal } from './components/ServiceDetailModal';
import { SERVICE_PROVIDERS } from './fixtures';
import type { ServiceProvider } from './types';
import { ServiceSponsoredStrip } from './components/ServiceSponsoredStrip';
import { ServiceSidebarAd } from './components/ServiceSidebarAd';
import { ServiceAdvertiseModal } from './components/ServiceAdvertiseModal';
import {
  SERVICE_FEATURED_STRIP_ADS,
  SERVICE_SPONSORED_PROVIDERS,
  SERVICE_SIDEBAR_ADS,
} from './ads/serviceAdFixtures';

export function ServicesPage() {
  const [providers, setProviders] = useState<ServiceProvider[]>(SERVICE_PROVIDERS);
  const [selectedProvider, setSelectedProvider] = useState<ServiceProvider | null>(null);

  const [params, setParams] = useSearchParams();
  const selectedCity = params.get('city') || 'Hyderabad';
  const searchQuery = params.get('search') || '';
  const activeCategory = params.get('category') || 'All';
  const setFilter = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(name, value);
    setParams(next, { replace: true });
  };
  const isSearch = params.has('search') || params.has('category');
  const matchingProviders = providers.filter(
    (provider) =>
      (!params.has('city') ||
        provider.city === selectedCity ||
        (selectedCity === 'Hubballi–Dharwad' && provider.city === 'Hubballi')) &&
      (activeCategory === 'All' || provider.category === activeCategory) &&
      `${provider.name} ${provider.category} ${provider.locality}`
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase()),
  );
  const [activeTab, setActiveTab] = useState<'all' | 'today' | 'rated'>('all');
  const [isAdvertiseModalOpen, setIsAdvertiseModalOpen] = useState(false);

  useEffect(() => {
    document.title = 'Local Services Directory — Buy N Build';
  }, []);

  const handleRevealContact = (id: string) => {
    setProviders((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              contactState: {
                status: 'unlocked',
                phone: '+91 98860 77889',
                revealQuotaRemaining: 3,
              },
            }
          : item,
      ),
    );

    if (selectedProvider && selectedProvider.id === id) {
      setSelectedProvider((prev) =>
        prev
          ? {
              ...prev,
              contactState: {
                status: 'unlocked',
                phone: '+91 98860 77889',
                revealQuotaRemaining: 3,
              },
            }
          : null,
      );
    }
  };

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
          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-2 py-4 rounded-l-xl tracking-wider uppercase shadow-lg border-none cursor-pointer [writing-mode:vertical-rl]"
        >
          📢 Advertise With Us
        </button>
        <button
          type="button"
          aria-label="Free Provider Listing"
          className="bg-[#053A35] hover:bg-[#032924] text-white font-black text-xs px-2 py-4 rounded-l-xl tracking-wider uppercase shadow-lg border-none cursor-pointer [writing-mode:vertical-rl]"
        >
          📑 Free Listing
        </button>
      </div>

      {/* Top Deep Forest Teal Hero Search Section (Buy N Build Unified Theme) */}
      <div className="bg-[#053A35] text-white py-10 px-4 md:px-8 border-b border-emerald-950">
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
            {/* City Selector */}
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 w-full md:w-56 shrink-0">
              <span className="text-emerald-700 text-sm">📍</span>
              <label className="sr-only" htmlFor="service-search-city">
                Service city
              </label>
              <select
                id="service-search-city"
                value={selectedCity}
                onChange={(e) => setFilter('city', e.target.value)}
                className="w-full bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer"
              >
                {CITIES_LIST.map((city) => (
                  <option key={city.name} value={city.name}>
                    {city.name}
                  </option>
                ))}
                <option value="Hubballi">Hubballi</option>
              </select>
            </div>

            {/* Main Search Input */}
            <div className="flex items-center gap-3 px-3 py-2 w-full flex-1 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-400 text-sm">🔍</span>
              <label className="sr-only" htmlFor="service-search-query">
                Search service providers
              </label>
              <input
                id="service-search-query"
                type="text"
                value={searchQuery}
                onChange={(e) => setFilter('search', e.target.value)}
                placeholder="Search for Architects, Electricians, Plumbers, Contractors..."
                className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              <span className="text-slate-400 text-sm cursor-pointer hover:text-slate-600">🎙️</span>
            </div>

            {/* Search Action Button */}
            <button
              type="button"
              onClick={() => setFilter('search', searchQuery)}
              className="w-full md:w-auto px-6 py-3 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs rounded-xl transition-colors shadow-md cursor-pointer border-none flex items-center justify-center gap-2 shrink-0"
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
        onSelectCampaign={() => setSelectedProvider(providers[0])}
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
                className="bg-[#053A35] hover:bg-[#032924] text-white font-extrabold text-xs px-4 py-2 rounded-xl transition-colors shadow-xs cursor-pointer border-none"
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
          <div className="md:col-span-2 bg-[#053A35] rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-xs border border-emerald-950">
            <div>
              <span className="font-black text-xl tracking-tight block">B2B</span>
              <span className="text-xs font-semibold text-emerald-200 block">Quick Quotes</span>
            </div>
            <button
              type="button"
              className="bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white text-[11px] font-bold px-3 py-1 rounded-lg self-start cursor-pointer border-none"
            >
              Explore &gt;
            </button>
          </div>

          {/* Card 3: Repairs & Services */}
          <div className="md:col-span-2 bg-slate-900 rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-xs">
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
          <div className="md:col-span-2 bg-gradient-to-b from-[#053A35] to-emerald-900 rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-xs">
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
          <div className="md:col-span-2 bg-gradient-to-b from-emerald-800 to-teal-900 rounded-2xl p-4 text-white flex flex-col justify-between relative overflow-hidden min-h-[190px] shadow-xs">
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
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-6">
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-10 gap-4 text-center">
            {categoryIcons.map((item) => {
              const isSelected = activeCategory === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setFilter('category', isSelected ? 'All' : item.label)}
                  className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 border border-emerald-300 scale-105'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-13 h-13 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-2xl shadow-2xs">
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
                  ? 'bg-[#053A35] text-white font-extrabold'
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
                  ? 'bg-[#053A35] text-white font-extrabold'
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
                  ? 'bg-[#053A35] text-white font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ⭐ Top Rated
            </button>
          </div>
        </div>

        {/* Main 2-Column Section: Service Providers + Directory Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Directory Provider List */}
          <main className="lg:col-span-8 space-y-6">
            {isSearch ? (
              <div className="space-y-4" aria-label="Service search results">
                <p role="status" className="text-sm text-slate-600">
                  {matchingProviders.length} sample providers match your search.
                </p>
                {matchingProviders.length === 0 ? (
                  <EmptyState
                    title="No matching service providers"
                    description="Try another trade or choose Hubballi–Dharwad to explore the sample directory."
                  />
                ) : (
                  matchingProviders.map((provider) => (
                    <article
                      key={provider.id}
                      className="bg-white rounded-xl border border-slate-200 p-5"
                    >
                      <h3 className="font-heading font-bold text-slate-900">{provider.name}</h3>
                      <p className="text-sm text-slate-600 mt-2">
                        {provider.category} · {provider.locality}, {provider.city}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedProvider(provider)}
                        className="min-h-11 mt-3 font-bold text-sm text-emerald-800 hover:underline"
                      >
                        View provider profile
                      </button>
                    </article>
                  ))
                )}
              </div>
            ) : (
              <>
                {/* Card 1: Ramesh Kumar */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-4 relative h-48 md:h-full min-h-[180px] rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src="/ramesh_electrician.jpg"
                      alt="Ramesh Kumar - Master Electrician"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Wishlist"
                      className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs text-slate-700 flex items-center justify-center text-xs shadow-sm hover:bg-white transition-colors cursor-pointer"
                    >
                      🤍
                    </button>
                  </div>

                  <div className="md:col-span-8 flex flex-col justify-between space-y-3">
                    <div>
                      <h3 className="font-heading font-extrabold text-xl text-slate-900 flex items-center gap-1.5">
                        <span className="text-emerald-600 text-lg">👍</span>
                        <span>Ramesh Kumar - Master Electrician</span>
                      </h3>

                      <div className="flex items-center gap-2.5 mt-1.5">
                        <span className="bg-emerald-700 text-white text-xs font-black px-2 py-0.5 rounded flex items-center gap-1">
                          <span>4.9</span>
                          <span>★</span>
                        </span>
                        <span className="text-xs font-semibold text-slate-500">142 Ratings</span>
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                          <span>✓</span>
                          <span>Verified</span>
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 font-medium mt-2">
                        📍 HITEC City (4km) • Less than 5 mins walk to Metro
                      </p>

                      <div className="flex flex-wrap gap-1.5 mt-3">
                        <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200/60">
                          Panel Upgrades
                        </span>
                        <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200/60">
                          Smart Wiring
                        </span>
                        <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200/60">
                          Troubleshooting
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleRevealContact(providers[0]?.id || 'srv-1')}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 border-none shadow-xs"
                      >
                        <span>📞</span>
                        <span>
                          {providers[0]?.contactState.status === 'unlocked'
                            ? providers[0].contactState.phone
                            : '+91 98••• ••210'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedProvider(providers[0] || null)}
                        className="px-5 py-2 bg-[#053A35] hover:bg-[#032924] text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                      >
                        Contact Provider
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedProvider(providers[0] || null)}
                        className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <span>💬</span>
                        <span>WhatsApp</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedProvider(providers[0] || null)}
                        className="text-xs text-[#053A35] font-bold hover:underline ml-auto cursor-pointer"
                      >
                        View Provider Profile &amp; Portfolio →
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card 2: Priya Sharma Tech Services */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-4 relative h-48 md:h-full min-h-[180px] rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src="/priya_tech_services.jpg"
                      alt="Priya Sharma Tech Services"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="md:col-span-8 flex flex-col justify-between space-y-3">
                    <div>
                      <h3 className="font-heading font-extrabold text-xl text-slate-900 flex items-center gap-1.5">
                        <span className="text-emerald-600 text-lg">👍</span>
                        <span>Priya Sharma Tech Services</span>
                      </h3>

                      <div className="flex items-center gap-2.5 mt-1.5">
                        <span className="bg-emerald-700 text-white text-xs font-black px-2 py-0.5 rounded flex items-center gap-1">
                          <span>4.7</span>
                          <span>★</span>
                        </span>
                        <span className="text-xs font-semibold text-slate-500">89 Ratings</span>
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                          <span>✓</span>
                          <span>Verified</span>
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 font-medium mt-2">
                        📍 Gachibowli (7km) • Near Station
                      </p>

                      <div className="flex flex-wrap gap-1.5 mt-3">
                        <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200/60">
                          IoT Setup
                        </span>
                        <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200/60">
                          Commercial Lighting
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleRevealContact(providers[1]?.id || 'srv-2')}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 border-none shadow-xs"
                      >
                        <span>📞</span>
                        <span>
                          {providers[1]?.contactState.status === 'unlocked'
                            ? providers[1].contactState.phone
                            : '+91 97••• ••882'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedProvider(providers[1] || null)}
                        className="px-5 py-2 bg-[#053A35] hover:bg-[#032924] text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                      >
                        Contact Provider
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedProvider(providers[1] || null)}
                        className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <span>💬</span>
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Sponsored Provider Card Placement (Injected after organic providers) */}
                {(() => {
                  const activeSponsoredProvider = SERVICE_SPONSORED_PROVIDERS.find((c) => c.active);
                  if (!activeSponsoredProvider) return null;
                  return (
                    <div
                      data-testid="sponsored-provider-card"
                      className="bg-white rounded-2xl border border-amber-300/80 shadow-xs p-5 hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12 gap-5"
                    >
                      <div className="md:col-span-4 relative h-48 md:h-full min-h-[180px] rounded-xl overflow-hidden bg-slate-100">
                        <img
                          src={activeSponsoredProvider.image || '/trade_contractor_banner.jpg'}
                          alt={activeSponsoredProvider.headline}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2.5 left-2.5">
                          <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                            <span>⚡</span>
                            <span>{activeSponsoredProvider.disclosureLabel} Provider</span>
                          </span>
                        </div>
                      </div>

                      <div className="md:col-span-8 flex flex-col justify-between space-y-3 text-left">
                        <div>
                          <span className="text-[10px] font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded uppercase tracking-wider block w-fit mb-1">
                            Sponsored by {activeSponsoredProvider.advertiserName}
                          </span>
                          <h3
                            onClick={() => setSelectedProvider(providers[0])}
                            className="font-heading font-extrabold text-xl text-slate-900 cursor-pointer hover:text-[#053A35]"
                          >
                            {activeSponsoredProvider.headline}
                          </h3>

                          <div className="flex items-center gap-2.5 mt-1.5">
                            <span className="bg-amber-500 text-slate-950 text-xs font-black px-2 py-0.5 rounded flex items-center gap-1">
                              <span>4.9</span>
                              <span>★</span>
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              120+ Verified Reviews
                            </span>
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                              <span>✓</span>
                              <span>Verified</span>
                            </span>
                          </div>

                          <p className="text-xs text-slate-500 font-medium mt-2">
                            {activeSponsoredProvider.supportingText}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedProvider(providers[0])}
                            className="px-5 py-2 bg-[#053A35] hover:bg-[#032924] text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                          >
                            Contact Provider
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedProvider(providers[0])}
                            className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                          >
                            View Profile →
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Card 3: BuildRight Architects & Interior Designers */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-4 relative h-48 md:h-full min-h-[180px] rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src="/electrical_plumbing_works.jpg"
                      alt="BuildRight Architects & Interior Designers"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="md:col-span-8 flex flex-col justify-between space-y-3">
                    <div>
                      <h3 className="font-heading font-extrabold text-xl text-slate-900">
                        BuildRight Architects &amp; Interior Designers
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="bg-emerald-700 text-white text-xs font-black px-2 py-0.5 rounded">
                          4.8 ★
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">
                          Architects &amp; Interior Designers
                        </span>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setSelectedProvider(providers[0] || null)}
                        className="text-xs text-[#053A35] font-bold hover:underline cursor-pointer"
                      >
                        View Provider Profile &amp; Portfolio →
                      </button>
                      <ContactPanel
                        contactState={providers[0]?.contactState || { status: 'locked' }}
                        ownerName="BuildRight Lead"
                        ownerRole="Architect"
                        onReveal={() => handleRevealContact(providers[0]?.id || 'srv-1')}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
            {/* Mobile Sidebar Ad Placement (Shown below results on mobile screens) */}
            <ServiceSidebarAd
              campaign={SERVICE_SIDEBAR_ADS.find((b) => b.active)}
              className="block lg:hidden"
            />
          </main>

          {/* Directory Insights & Ad Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Widget: Directory Stats */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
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
                  <span className="font-black text-[#053A35]">1,240+</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="font-bold text-slate-700">Licensed Electricians</span>
                  <span className="font-black text-[#053A35]">890+</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="font-bold text-slate-700">Architectural Practices</span>
                  <span className="font-black text-[#053A35]">450+</span>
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
      <ServiceDetailModal
        provider={selectedProvider}
        isOpen={Boolean(selectedProvider)}
        onClose={() => setSelectedProvider(null)}
        onRevealContact={handleRevealContact}
      />

      {/* Advertise With Us Modal */}
      <ServiceAdvertiseModal
        isOpen={isAdvertiseModalOpen}
        onClose={() => setIsAdvertiseModalOpen(false)}
      />
    </div>
  );
}
