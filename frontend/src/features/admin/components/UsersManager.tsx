import { useState } from 'react';

export function UsersManager() {
  const [selectedUser, setSelectedUser] = useState('USR-9982');
  const [userFilter, setUserFilter] = useState<'all' | 'buyers' | 'sellers'>('all');

  return (
    <div className="space-y-6" data-testid="users-manager">
      {/* Title & Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            User &amp; Seller Management
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Manage platform participants, review histories, and enforce compliance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            🎛️ Filters
          </button>
          <button
            type="button"
            className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs rounded-xl transition-colors shadow-sm cursor-pointer border-none"
          >
            Export Data
          </button>
        </div>
      </div>

      {/* 4 Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            TOTAL USERS
          </span>
          <p className="font-heading font-black text-3xl text-slate-900">42,891</p>
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
            <span>↗</span>
            <span>+2.4% this week</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            ACTIVE SELLERS
          </span>
          <p className="font-heading font-black text-3xl text-slate-900">3,450</p>
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
            <span>↗</span>
            <span>+1.1% this week</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            FLAGGED ACCOUNTS
          </span>
          <p className="font-heading font-black text-3xl text-red-600">128</p>
          <p className="text-xs font-bold text-amber-700 flex items-center gap-1">
            <span>⚠️</span>
            <span>Needs review</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            SUSPENDED
          </span>
          <p className="font-heading font-black text-3xl text-slate-900">45</p>
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <span>🚫</span>
            <span>Last 30 days</span>
          </p>
        </div>
      </div>

      {/* Main 2-Column Section: Directory List Left + Detail Inspection Pane Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Directory Panel */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-heading font-extrabold text-base text-slate-900">Directory</h3>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-700">
              <button
                type="button"
                onClick={() => setUserFilter('all')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  userFilter === 'all'
                    ? 'bg-white text-slate-900 font-extrabold shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('buyers')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  userFilter === 'buyers'
                    ? 'bg-white text-slate-900 font-extrabold shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Buyers
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('sellers')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  userFilter === 'sellers'
                    ? 'bg-white text-slate-900 font-extrabold shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Sellers
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {/* User Row 1 */}
            <div
              onClick={() => setSelectedUser('USR-9982')}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                selectedUser === 'USR-9982'
                  ? 'bg-emerald-50/60 border-brand-ink shadow-sm'
                  : 'bg-white border-slate-200/80 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-black text-xs">
                  RR
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Ramesh Reality Corp</h4>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                      Seller
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold">ID: USR-9982</span>
                  </div>
                </div>
              </div>

              <div className="text-right">
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-emerald-200">
                  ● Active
                </span>
                <p className="text-[10px] text-slate-500 font-bold mt-1">4.8 ★ (142 Reviews)</p>
              </div>
            </div>

            {/* User Row 2 */}
            <div
              onClick={() => setSelectedUser('USR-8741')}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                selectedUser === 'USR-8741'
                  ? 'bg-emerald-50/60 border-brand-ink shadow-sm'
                  : 'bg-white border-slate-200/80 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs">
                  VS
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Vikram Singh</h4>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                      Buyer
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold">ID: USR-8741</span>
                  </div>
                </div>
              </div>

              <div className="text-right">
                <span className="bg-red-100 text-red-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-red-200">
                  🚩 Flagged
                </span>
              </div>
            </div>

            {/* User Row 3 */}
            <div
              onClick={() => setSelectedUser('USR-5542')}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                selectedUser === 'USR-5542'
                  ? 'bg-emerald-50/60 border-brand-ink shadow-sm'
                  : 'bg-white border-slate-200/80 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-black text-xs">
                  BT
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">BuildTech Solutions</h4>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                      Seller
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold">ID: USR-5542</span>
                  </div>
                </div>
              </div>

              <div className="text-right">
                <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-slate-300">
                  🚫 Suspended
                </span>
                <p className="text-[10px] text-slate-500 font-bold mt-1">2.1 ★ (45 Reviews)</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Detail Inspection Pane */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-6">
          <div className="text-center space-y-3 border-b border-slate-100 pb-5">
            <div className="w-20 h-20 rounded-full bg-brand-ink text-white font-black text-2xl flex items-center justify-center mx-auto shadow-md">
              RR
            </div>
            <div>
              <h3 className="font-heading font-black text-xl text-slate-900">
                Ramesh Reality Corp
              </h3>
              <p className="text-xs text-slate-500 font-medium">Joined Oct 2022 • Mumbai, India</p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-3 py-1 rounded-full border border-emerald-200">
                ✓ Verified Seller
              </span>
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-3 py-1 rounded-full border border-emerald-200">
                ● Active
              </span>
            </div>
          </div>

          {/* Platform Performance Widget */}
          <div className="space-y-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              PLATFORM PERFORMANCE
            </span>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-bold block">Total Reveals</span>
                <span className="text-base font-black text-slate-900">1,245</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-bold block">Est. Trans. Vol.</span>
                <span className="text-base font-black text-brand-ink">₹4.2Cr</span>
              </div>
            </div>
          </div>

          {/* Compliance History Widget */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              COMPLIANCE HISTORY
            </span>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
              <p className="font-extrabold flex items-center gap-1">
                <span>⚠️</span>
                <span>Listing Description Misleading</span>
              </p>
              <p className="text-[11px] text-amber-800">
                Reported by Buyer (USR-342) • 2 months ago
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer border border-slate-200"
            >
              Message
            </button>
            <button
              type="button"
              className="flex-1 py-2.5 bg-white hover:bg-red-50 text-red-600 border border-red-300 text-xs font-extrabold rounded-xl transition-colors cursor-pointer"
            >
              Suspend Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
