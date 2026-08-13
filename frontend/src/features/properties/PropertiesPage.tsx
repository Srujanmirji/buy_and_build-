import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ContactPanel } from '@buybuild/ui/ContactPanel';
import { PROPERTY_LISTINGS } from './fixtures';
import type { PropertyListing } from './types';
import { PropertySponsoredBanner } from './components/PropertySponsoredBanner';
import { PropertySidebarAd } from './components/PropertySidebarAd';
import {
  PROPERTY_SPONSORED_BANNERS,
  PROPERTY_SPONSORED_LISTINGS,
  PROPERTY_SIDEBAR_ADS,
} from './ads/propertyAdFixtures';

export function PropertiesPage() {
  const [listings, setListings] = useState<PropertyListing[]>(PROPERTY_LISTINGS);

  const [selectedCity, setSelectedCity] = useState('Hyderabad');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePropertyTab, setActivePropertyTab] = useState<
    'buy' | 'rent' | 'commercial' | 'plots'
  >('buy');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [sortBy, setSortBy] = useState('Relevance');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All');

  useEffect(() => {
    document.title = 'Properties Marketplace — Buy N Build';
  }, []);

  const handleRevealContact = (id: string) => {
    setListings((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              contactState: {
                status: 'unlocked',
                phone: '+91 98450 88776',
                revealQuotaRemaining: 3,
              },
            }
          : item,
      ),
    );

  };

  const quickFilterPills = [
    { label: 'Owner Properties', icon: '🏢' },
    { label: 'Verified Listings', icon: '🌟' },
    { label: 'Under Construction', icon: '🏗️' },
    { label: 'Ready to Move', icon: '🔑' },
    { label: 'Luxury Villas', icon: '🏛️' },
    { label: 'Plots & Land', icon: '🌾' },
    { label: 'Commercial Hubs', icon: '🏢' },
  ];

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
              <span className="bg-emerald-800/80 text-emerald-300 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full border border-emerald-700/60 inline-block">
                🏠 VERIFIED REAL ESTATE MARKETPLACE
              </span>
              <h2 className="font-heading font-black text-3xl md:text-4xl text-white tracking-tight pt-1">
                Find your Dream Property in India
              </h2>
              <p className="text-emerald-100/80 text-xs md:text-sm font-medium">
                Explore 5,000+ verified apartments, villas, plots, and commercial projects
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
              {/* City Selector Dropdown */}
              <div className="md:col-span-3 flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-emerald-700 text-sm">📍</span>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  className="w-full bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Mumbai">Mumbai</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Hubballi">Hubballi</option>
                </select>
              </div>

              {/* Keyword / Locality Search Input */}
              <div className="md:col-span-4 flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 text-sm">🔍</span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder='Search "HITEC City", "Gachibowli", "3 BHK"...'
                  className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              {/* Budget Range Selector */}
              <div className="md:col-span-3 flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 text-xs font-bold">₹</span>
                <select className="w-full bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer">
                  <option value="all">Budget: All</option>
                  <option value="50l-1cr">₹50 Lac - ₹1 Cr</option>
                  <option value="1cr-2.5cr">₹1 Cr - ₹2.5 Cr</option>
                  <option value="2.5cr+">₹2.5 Cr &amp; Above</option>
                </select>
              </div>

              {/* Search Action Button */}
              <div className="md:col-span-2">
                <button
                  type="button"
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
      <div className="bg-white border-b border-slate-200 py-3 px-4 md:px-8 sticky top-16 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto scrollbar-none">
          <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
            Quick Filters:
          </span>
          {quickFilterPills.map((pill) => {
            const isSelected = activeCategoryFilter === pill.label;
            return (
              <button
                key={pill.label}
                type="button"
                onClick={() => setActiveCategoryFilter(isSelected ? 'All' : pill.label)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border shrink-0 flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-brand-ink text-white border-brand-ink shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{pill.icon}</span>
                <span>{pill.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sponsored Banner Placement (Immediately after Quick Filters) */}
      <PropertySponsoredBanner campaign={PROPERTY_SPONSORED_BANNERS.find((b) => b.active)} />

      {/* Main 2-Column Section: Property Listings + Locality Insights Sidebar */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Real Estate Listings Cards */}
        <main className="lg:col-span-8 space-y-6">
          {/* Results Header Control Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
            <div>
              <h3 className="font-heading font-extrabold text-lg text-slate-900">
                Properties for Sale in {selectedCity}
              </h3>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                Showing 1,245 premium and verified listings
              </p>
            </div>

            <div className="flex items-center gap-3">
              {/* List / Map View Toggle */}
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold text-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                    viewMode === 'list'
                      ? 'bg-white text-slate-900 shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>📑</span>
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                    viewMode === 'map'
                      ? 'bg-white text-slate-900 shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>🗺️</span>
                  <span>Map</span>
                </button>
              </div>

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

          {/* Property Card 1: Lodha Bellevue */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 hover:shadow-md transition-shadow">
            <div className="md:col-span-5 relative h-64 md:h-full bg-slate-100 min-h-[240px]">
              <Link
                to="/properties/lodha-bellevue"
                aria-label="View Lodha Bellevue details"
                className="block h-full"
              >
                <img
                  src="/lodha_bellevue.jpg"
                  alt="Lodha Bellevue"
                  className="w-full h-full object-cover"
                />
              </Link>
              <div className="absolute top-3 left-3 flex flex-col gap-1.5">
                <span className="bg-amber-400 text-brand-ink text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                  <span>⭐</span>
                  <span>Featured Project</span>
                </span>
                <span className="bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                  <span>✓</span>
                  <span>Verified Listing</span>
                </span>
              </div>
              <button
                type="button"
                aria-label="Wishlist"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs text-slate-700 flex items-center justify-center text-xs shadow-sm hover:bg-white transition-colors cursor-pointer"
              >
                🤍
              </button>
            </div>

            <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-heading font-extrabold text-xl text-slate-900">
                      <Link
                        to="/properties/lodha-bellevue"
                        className="transition-colors hover:text-primary"
                      >
                        3 &amp; 4 BHK Luxury Apartments in Lodha Bellevue
                      </Link>
                    </h3>
                    <p className="text-xs text-slate-500 font-semibold mt-1">
                      By Lodha Group • 📍 HITEC City, Hyderabad
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-2xl font-black font-heading text-brand-ink block">
                      ₹3.5 Cr
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold block">
                      ₹19,444 / sq.ft
                    </span>
                  </div>
                </div>

                {/* 3-Column Highlights Grid */}
                <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-100 bg-slate-50/80 p-3 rounded-xl text-center">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Carpet Area
                    </span>
                    <span className="text-xs font-black text-slate-800 block mt-0.5">
                      1,800 - 2,400 sq.ft
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Status
                    </span>
                    <span className="text-xs font-black text-emerald-700 block mt-0.5">
                      Under Construction
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Floor
                    </span>
                    <span className="text-xs font-black text-slate-800 block mt-0.5">
                      18th of 42
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2.5 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
                  <span>🛡️</span>
                  <span>Govt. RERA Approved</span>
                </span>

                <div className="flex items-center gap-2">
                  <Link
                    to="/properties/lodha-bellevue"
                    className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    View Details
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleRevealContact(listings[0].id)}
                    className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors shadow-xs cursor-pointer border-none"
                  >
                    Contact Builder
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Property Card 2: Prestige High Fields */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 hover:shadow-md transition-shadow">
            <div className="md:col-span-5 relative h-64 md:h-full bg-slate-100 min-h-[240px]">
              <Link
                to="/properties/prestige-high-fields"
                aria-label="View Prestige High Fields details"
                className="block h-full"
              >
                <img
                  src="/prestige_high_fields.jpg"
                  alt="Prestige High Fields"
                  className="w-full h-full object-cover"
                />
              </Link>
              <div className="absolute top-3 left-3">
                <span className="bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                  <span>✓</span>
                  <span>Verified Listing</span>
                </span>
              </div>
              <button
                type="button"
                aria-label="Wishlist"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs text-slate-700 flex items-center justify-center text-xs shadow-sm hover:bg-white transition-colors cursor-pointer"
              >
                🤍
              </button>
            </div>

            <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-heading font-extrabold text-xl text-slate-900">
                      <Link
                        to="/properties/prestige-high-fields"
                        className="transition-colors hover:text-primary"
                      >
                        3 BHK Independent Luxury Villa
                      </Link>
                    </h3>
                    <p className="text-xs text-slate-500 font-semibold mt-1">
                      Prestige High Fields • 📍 Gachibowli, Hyderabad
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-2xl font-black font-heading text-brand-ink block">
                      ₹2.5 Cr
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold block">
                      ₹16,233 / sq.ft
                    </span>
                  </div>
                </div>

                {/* 3-Column Highlights Grid */}
                <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-100 bg-slate-50/80 p-3 rounded-xl text-center">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Type
                    </span>
                    <span className="text-xs font-black text-slate-800 block mt-0.5">
                      3 BHK Villa
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Area
                    </span>
                    <span className="text-xs font-black text-slate-800 block mt-0.5">
                      1,540 sq.ft
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Status
                    </span>
                    <span className="text-xs font-black text-emerald-700 block mt-0.5">
                      Ready to Move
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <Link
                    to="/properties/prestige-high-fields"
                    className="text-xs text-brand-ink font-bold hover:underline cursor-pointer"
                  >
                    View Property Specifications →
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleRevealContact(listings[0].id)}
                    className="px-5 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                  >
                    Contact Lister
                  </button>
                </div>

                <ContactPanel
                  contactState={listings[0].contactState}
                  ownerName={listings[0].ownerName}
                  ownerRole="Property Lister"
                  onReveal={() => handleRevealContact(listings[0].id)}
                />
              </div>
            </div>
          </div>

          {/* Sponsored Property Listing (Injected into regular results grid) */}
          {(() => {
            const activeListingAd = PROPERTY_SPONSORED_LISTINGS.find((c) => c.active);
            if (!activeListingAd) return null;
            return (
              <div
                data-testid="sponsored-property-listing"
                className="bg-white rounded-2xl border border-amber-300/80 shadow-xs bg-amber-50/10 overflow-hidden grid grid-cols-1 md:grid-cols-12 hover:shadow-md transition-shadow"
              >
                <div className="md:col-span-5 relative h-64 md:h-full bg-slate-100 min-h-[240px]">
                  <img
                    src={activeListingAd.image || '/lodha_bellevue.jpg'}
                    alt={activeListingAd.headline}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 flex flex-col gap-1.5">
                    <span className="bg-amber-400 text-brand-ink text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                      <span>⚡</span>
                      <span>{activeListingAd.disclosureLabel} Listing</span>
                    </span>
                    <span className="bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                      <span>✓</span>
                      <span>Verified Listing</span>
                    </span>
                  </div>
                </div>

                <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-4 text-left">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded uppercase tracking-wider block w-fit mb-1">
                          Sponsored by {activeListingAd.advertiserName}
                        </span>
                        <h3 className="font-heading font-extrabold text-xl text-slate-900">
                          <Link
                            to="/properties/lodha-bellevue"
                            className="transition-colors hover:text-primary"
                          >
                            {activeListingAd.headline}
                          </Link>
                        </h3>
                        <p className="text-xs text-slate-500 font-semibold mt-1">
                          {activeListingAd.supportingText}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-2xl font-black font-heading text-brand-ink block">
                          ₹1.85 Cr
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold block">
                          ₹12,200 / sq.ft
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-100 bg-slate-50/80 p-3 rounded-xl text-center">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase block">
                          Type
                        </span>
                        <span className="text-xs font-black text-slate-800 block mt-0.5">
                          3 BHK Township
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase block">
                          Area
                        </span>
                        <span className="text-xs font-black text-slate-800 block mt-0.5">
                          1,850 sq.ft
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase block">
                          Status
                        </span>
                        <span className="text-xs font-black text-emerald-700 block mt-0.5">
                          Under Construction
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <Link
                      to="/properties/lodha-bellevue"
                      className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      View Details
                    </Link>
                    <a
                      href={activeListingAd.destination}
                      className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors shadow-xs cursor-pointer no-underline flex items-center gap-1"
                    >
                      <span>Explore Project</span>
                      <span>→</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Property Card 3: Unlock Premium Owner Listings */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col md:flex-row items-center justify-between gap-6 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-2xl shrink-0 shadow-xs">
                🔒
              </div>
              <div className="space-y-1">
                <h4 className="font-heading font-extrabold text-lg text-slate-900">
                  Unlock 500+ Zero Brokerage Owner Listings
                </h4>
                <p className="text-xs text-slate-500 font-medium">
                  Connect directly with verified property owners without paying any brokerage fees.
                </p>
              </div>
            </div>

            <button
              type="button"
              className="bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs px-6 py-3 rounded-xl transition-colors shadow-xs cursor-pointer border-none shrink-0"
            >
              👑 Get Premium Access
            </button>
          </div>

          {/* Mobile Sidebar Ad Placement (Shown below results on mobile screens) */}
          <PropertySidebarAd
            campaign={PROPERTY_SIDEBAR_ADS.find((b) => b.active)}
            className="block lg:hidden"
          />
        </main>

        {/* Right Column: Locality Trends & Home Loan Assistance Widgets */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Widget 1: Locality Price Trends */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h4 className="font-heading font-extrabold text-base text-slate-900 flex items-center gap-2">
                <span>📊</span>
                <span>Locality Price Trends</span>
              </h4>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Average property rates in {selectedCity}
              </p>
            </div>

            <div className="space-y-3">
              {[
                { locality: 'HITEC City', rate: '₹12,500 / sq.ft', change: '▲ 8.4% YoY' },
                { locality: 'Gachibowli', rate: '₹10,200 / sq.ft', change: '▲ 6.2% YoY' },
                { locality: 'Kondapur', rate: '₹9,400 / sq.ft', change: '▲ 9.1% YoY' },
                { locality: 'Jubilee Hills', rate: '₹18,000 / sq.ft', change: '▲ 5.5% YoY' },
              ].map((item) => (
                <div
                  key={item.locality}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/70 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-slate-900 block">{item.locality}</span>
                    <span className="text-[10px] text-slate-500 font-medium">{item.rate}</span>
                  </div>
                  <span className="text-emerald-700 font-black text-[11px] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                    {item.change}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Widget 2: Pre-Approved Home Loans Assistance */}
          <div className="bg-brand-ink rounded-2xl p-6 text-white shadow-sm space-y-4 border border-emerald-950">
            <div className="space-y-1">
              <span className="text-[10px] font-black tracking-widest text-emerald-300 uppercase block">
                FINANCIAL SERVICES
              </span>
              <h4 className="font-heading font-black text-xl text-white">
                Pre-Approved Home Loans
              </h4>
              <p className="text-xs text-emerald-100/80 font-medium">
                Interest rates starting from{' '}
                <span className="text-amber-400 font-bold">8.35% p.a.</span> with zero processing
                fee.
              </p>
            </div>

            <button
              type="button"
              className="w-full py-3 bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs rounded-xl transition-colors shadow-sm cursor-pointer border-none text-center"
            >
              Check Eligibility →
            </button>
          </div>

          {/* Desktop Sidebar Ad Placement (Shown below market insights on desktop) */}
          <PropertySidebarAd
            campaign={PROPERTY_SIDEBAR_ADS.find((b) => b.active)}
            className="hidden lg:block"
          />
        </aside>
      </div>
    </div>
  );
}
