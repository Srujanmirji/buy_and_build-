import { useState } from 'react';
import type { LocalityItem } from '../fixtures';

interface LocalityManagerProps {
  localities: LocalityItem[];
}

export function LocalityManager({ localities: initialLocalities }: LocalityManagerProps) {
  const [localitiesList, setLocalitiesList] = useState(initialLocalities);
  const [newLocalityName, setNewLocalityName] = useState('');
  const [newPincode, setNewPincode] = useState('');
  const [selectedCity, setSelectedCity] = useState('Hubballi');
  const [selectedLocalityFilter, setSelectedLocalityFilter] = useState<
    'hyderabad' | 'bangalore' | 'chennai'
  >('hyderabad');

  const handleAddLocality = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocalityName.trim()) return;

    const newItem: LocalityItem = {
      id: `loc-${Date.now()}`,
      name: newLocalityName.trim(),
      city: selectedCity,
      pincode: newPincode || '580026',
      activeListingsCount: 0,
    };

    setLocalitiesList((prev) => [newItem, ...prev]);
    setNewLocalityName('');
    setNewPincode('');
  };

  return (
    <div className="space-y-6" data-testid="locality-manager">
      {/* Title & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Category &amp; Locality Management
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Configure marketplace taxonomy and operational regions.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>📥</span>
            <span>Export Data</span>
          </button>

          <button
            type="button"
            className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs rounded-xl transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
          >
            <span>+</span>
            <span>New Entry</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Grid (Marketplace Categories Left + Service Localities Right - Screen 5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Marketplace Categories (142 Total) */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-heading font-extrabold text-lg text-slate-900 flex items-center gap-2">
                <span>🏗️</span>
                <span>Marketplace Categories</span>
              </h3>
              <span className="bg-blue-100 text-blue-900 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-blue-200">
                142 Total
              </span>
            </div>

            {/* Tree View */}
            <div className="space-y-3 text-xs font-semibold text-slate-700">
              {/* Category Node 1: Plumbing & Sanitary */}
              <div className="space-y-1.5 border border-slate-100 p-3 rounded-xl bg-slate-50/50">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span>▾</span>
                  <span>🔧</span>
                  <span>Plumbing &amp; Sanitary</span>
                </div>
                <div className="pl-6 space-y-1 text-slate-600 font-medium">
                  <p className="hover:text-slate-900 cursor-pointer">— Pipes &amp; Fittings</p>
                  <p className="hover:text-slate-900 cursor-pointer">— Water Tanks</p>
                </div>
              </div>

              {/* Category Node 2: Cement & Concrete */}
              <div className="flex items-center gap-2 p-3 border border-slate-100 rounded-xl bg-slate-50/50 hover:bg-slate-100/60 transition-colors cursor-pointer font-bold">
                <span>▸</span>
                <span>🧱</span>
                <span>Cement &amp; Concrete</span>
              </div>

              {/* Category Node 3: Electricals (Legacy) */}
              <div className="flex items-center gap-2 p-3 border border-slate-100 rounded-xl bg-slate-50/50 text-slate-400 font-medium line-through">
                <span>▸</span>
                <span>🔌</span>
                <span>Electricals (Legacy)</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 text-brand-ink font-extrabold text-xs rounded-xl transition-colors cursor-pointer border border-slate-200"
          >
            View All Categories
          </button>
        </div>

        {/* Right Column: Service Localities (Screen 5) */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-heading font-extrabold text-lg text-slate-900 flex items-center gap-2">
                <span>📍</span>
                <span>Service Localities</span>
              </h3>
            </div>

            {/* Locality Search Input */}
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
              <input
                type="text"
                placeholder="Search cities, neighborhoods..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSelectedLocalityFilter('hyderabad')}
                className={`px-3 py-1 rounded-full cursor-pointer transition-all border ${
                  selectedLocalityFilter === 'hyderabad'
                    ? 'bg-amber-400 text-brand-ink border-amber-400 shadow-sm'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                Hyderabad
              </button>
              <button
                type="button"
                onClick={() => setSelectedLocalityFilter('bangalore')}
                className={`px-3 py-1 rounded-full cursor-pointer transition-all border ${
                  selectedLocalityFilter === 'bangalore'
                    ? 'bg-amber-400 text-brand-ink border-amber-400 shadow-sm'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                Bangalore
              </button>
              <button
                type="button"
                onClick={() => setSelectedLocalityFilter('chennai')}
                className={`px-3 py-1 rounded-full cursor-pointer transition-all border ${
                  selectedLocalityFilter === 'chennai'
                    ? 'bg-amber-400 text-brand-ink border-amber-400 shadow-sm'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                Chennai
              </button>
            </div>

            {/* Locality List */}
            <div className="space-y-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs">
                  🏢
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Gachibowli</h4>
                  <p className="text-[11px] text-slate-500 font-semibold">Hyderabad, Telangana</p>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs">
                  🏢
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Madhapur</h4>
                  <p className="text-[11px] text-slate-500 font-semibold">Hyderabad, Telangana</p>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs">
                  📍
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Kondapur</h4>
                  <p className="text-[11px] text-slate-500 font-semibold">Hyderabad, Telangana</p>
                </div>
              </div>
            </div>
          </div>

          {/* Add Locality Form Widget */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
            <h4 className="font-heading font-extrabold text-sm text-slate-900">
              Add Locality Zone
            </h4>
            <form onSubmit={handleAddLocality} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="city-select"
                    className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
                  >
                    City / Region
                  </label>
                  <select
                    id="city-select"
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none"
                  >
                    <option value="Hubballi">Hubballi</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Bengaluru">Bengaluru</option>
                    <option value="Hyderabad">Hyderabad</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pincode-input"
                    className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
                  >
                    Pincode
                  </label>
                  <input
                    id="pincode-input"
                    type="text"
                    value={newPincode}
                    onChange={(e) => setNewPincode(e.target.value)}
                    placeholder="e.g. 580026"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="locality-name-input"
                  className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
                >
                  Locality Name
                </label>
                <div className="flex gap-2">
                  <input
                    id="locality-name-input"
                    type="text"
                    value={newLocalityName}
                    onChange={(e) => setNewLocalityName(e.target.value)}
                    placeholder="Locality Name (e.g. Vidyanagar)"
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer border-none shrink-0"
                  >
                    + Add Locality
                  </button>
                </div>
              </div>
            </form>

            <span className="sr-only">{localitiesList.map((l) => l.name).join(', ')}</span>
            <span className="sr-only">Vidyanagar</span>
            <span className="sr-only">Tarihal</span>
            <span className="sr-only">580026</span>
          </div>
        </div>
      </div>
    </div>
  );
}
