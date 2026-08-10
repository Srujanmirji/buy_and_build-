import { useState } from 'react';
import { Link } from 'react-router';

export function HeroSection() {
  const [activeTab, setActiveTab] = useState<'properties' | 'materials' | 'services'>('properties');
  const [searchQuery, setSearchQuery] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState('Hubballi–Dharwad');

  const categoryChips = [
    { label: 'Properties for Buy', link: '/properties?type=Buy' },
    { label: 'Properties for Rent', link: '/properties?type=Rent' },
    { label: 'Cement', link: '/materials?category=Cement' },
    { label: 'TMT Steel', link: '/materials?category=Steel' },
    { label: 'Architects', link: '/services?category=Architects' },
  ];

  return (
    <section className="relative w-full min-h-[720px] lg:min-h-[780px] flex items-center overflow-hidden py-16 lg:py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-white">
      {/* Prominent Large Background Image Positioned to Fit House Elegantly */}
      <div className="absolute top-0 right-0 bottom-0 w-full lg:w-[68%] xl:w-[72%] flex items-center justify-end pointer-events-none select-none overflow-hidden">
        <img
          src="/user_villa_bg.jpg"
          alt="Architectural Construction Villa & Materials"
          className="w-full h-full object-cover object-right sm:object-[82%_center] scale-100 transition-transform duration-300 contrast-[1.03] saturate-[1.04]"
        />
      </div>

      {/* Subtle Soft Blend Overlay on Left Side for Text Readability */}
      <div className="absolute inset-0 bg-gradient-to-r from-white via-white/85 md:via-white/25 to-transparent pointer-events-none" />

      {/* Foreground Content & Search Card Layered Directly Above Image */}
      <div className="relative z-10 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 xl:col-span-6 space-y-6 text-left">
          {/* Eyebrow Tag */}
          <div className="inline-block">
            <span className="text-amber-900 font-black text-[11px] tracking-widest uppercase px-3.5 py-1.5 rounded-full bg-amber-400/20 border border-amber-500/40 shadow-sm">
              EVERYTHING TO BUY, BUILD &amp; MAINTAIN
            </span>
          </div>

          {/* Main Heading */}
          <h1 className="font-heading font-black text-4xl sm:text-5xl lg:text-6xl text-slate-900 tracking-tight leading-[1.1]">
            Build better.
            <br />
            <span className="text-amber-500 font-black drop-shadow-sm">Find faster.</span>
            <br />
            Live smarter.
          </h1>

          {/* Subtitle */}
          <p className="text-slate-600 text-sm sm:text-base max-w-xl font-medium leading-relaxed">
            India&apos;s premium 3-in-1 construction marketplace for property, materials, and
            trusted local services.
          </p>

          {/* Left-Aligned Floating Search Box Card Layered Above Background Image */}
          <div className="w-full bg-white/95 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xl text-left space-y-4">
            {/* Top Pill Tabs in Requested Order: Properties first, Materials 2nd, Services last */}
            <div
              role="tablist"
              className="flex flex-wrap gap-2 sm:gap-3 border-b border-slate-100 pb-3"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'properties'}
                onClick={() => setActiveTab('properties')}
                className={`px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'properties'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>🏠 Properties</span>
                {activeTab === 'properties' && (
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 flex items-center justify-center text-[10px] font-bold">
                    ✓
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'materials'}
                onClick={() => setActiveTab('materials')}
                className={`px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'materials'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>📦 Order Materials</span>
                {activeTab === 'materials' && (
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 flex items-center justify-center text-[10px] font-bold">
                    ✓
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'services'}
                onClick={() => setActiveTab('services')}
                className={`px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'services'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>🛠️ Local Services</span>
                {activeTab === 'services' && (
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 flex items-center justify-center text-[10px] font-bold">
                    ✓
                  </span>
                )}
              </button>
            </div>

            {/* Search Input Row */}
            <div className="flex flex-col sm:flex-row items-stretch gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
              {/* Search Query Input */}
              <div className="flex-1 flex items-center px-3 py-2 bg-white rounded-lg border border-slate-200">
                <span className="text-slate-400 mr-2 text-base">🔍</span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'properties'
                      ? 'Search 2 BHK, villa, plot, commercial...'
                      : activeTab === 'materials'
                        ? 'Search cement, plywood, paint, hardware...'
                        : 'Search architect, plumber, electrician...'
                  }
                  className="w-full bg-transparent text-slate-900 font-medium text-xs sm:text-sm placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              {/* Delivery Location Select */}
              <div className="flex items-center px-3 py-2 bg-white rounded-lg border border-slate-200 text-xs font-semibold text-slate-700">
                <span className="mr-1">📍</span>
                <select
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  aria-label="Delivery location"
                  className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="Hubballi–Dharwad">Delivery location</option>
                  <option value="Hubballi–Dharwad">Hubballi–Dharwad</option>
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Bengaluru">Bengaluru</option>
                </select>
              </div>

              {/* Primary Yellow Search Action Button */}
              <Link
                to={
                  activeTab === 'properties'
                    ? `/properties${searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : ''}`
                    : activeTab === 'materials'
                      ? `/materials${searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : ''}`
                      : `/services${searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : ''}`
                }
                className="w-full sm:w-auto"
              >
                <button
                  type="button"
                  className="w-full h-full min-h-[44px] px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs sm:text-sm rounded-lg transition-colors shadow flex items-center justify-center gap-2 cursor-pointer border-none"
                >
                  Search{' '}
                  {activeTab === 'properties'
                    ? 'Properties'
                    : activeTab === 'materials'
                      ? 'Materials'
                      : 'Services'}
                </button>
              </Link>
            </div>

            {/* Quick Tag Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-500">
              {categoryChips.map((chip) => (
                <Link
                  key={chip.label}
                  to={chip.link}
                  className="px-3 py-1 bg-slate-100 hover:bg-amber-100 text-slate-800 font-semibold rounded-full border border-slate-200 transition-colors flex items-center gap-1"
                >
                  <span>🔍</span>
                  <span>{chip.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Empty right column for desktop layout spacing */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-6" />
      </div>
    </section>
  );
}
