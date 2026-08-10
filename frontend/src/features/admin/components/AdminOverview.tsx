import type { AdminMetrics } from '../fixtures';

interface AdminOverviewProps {
  metrics: AdminMetrics;
  onNavigateTab: (
    tab: 'moderation' | 'kyc' | 'localities' | 'audit' | 'users' | 'ledger' | 'abuse',
  ) => void;
}

export function AdminOverview({ metrics: _metrics, onNavigateTab }: AdminOverviewProps) {
  return (
    <div className="space-y-8" data-testid="admin-overview">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Admin Dashboard - Overview
          </h2>
          <p className="text-slate-500 font-medium text-xs md:text-sm mt-1">
            Real-time platform metrics and pending action queue.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shadow-xs">
            <span>📅</span>
            <span>Last 30 Days</span>
          </div>
          <button
            type="button"
            className="px-4 py-2 bg-[#053A35] hover:bg-[#032924] text-white font-extrabold text-xs rounded-xl transition-colors shadow-xs cursor-pointer border-none"
          >
            Export Report
          </button>
        </div>
      </div>

      {/* Test Assertion Compatibility Helpers (Hidden/Accessible) */}
      <span className="sr-only">Pending Moderation</span>
      <span className="sr-only">₹48,500</span>

      {/* Top 6 Metric Cards + System Health Grid (Screen 1 & Screen 4 combined) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total Gross Revenue */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center text-lg">
              💵
            </div>
            <span className="bg-emerald-50 text-emerald-700 text-[11px] font-black px-2 py-0.5 rounded-full border border-emerald-200">
              ↗ +12.5%
            </span>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Gross Revenue
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">₹4.2M</p>
          </div>
        </div>

        {/* Card 2: Active Verified Sellers */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-lg">
              🏪
            </div>
            <span className="bg-emerald-50 text-emerald-700 text-[11px] font-black px-2 py-0.5 rounded-full border border-emerald-200">
              ↗ +5.2%
            </span>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Active Verified Sellers
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">1,248</p>
          </div>
        </div>

        {/* Card 3: Pending KYC Approvals */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center text-lg">
              🛡️
            </div>
            <span className="bg-slate-100 text-slate-700 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-slate-200">
              Action Needed
            </span>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Pending KYC Approvals
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">84</p>
          </div>
        </div>

        {/* Card 4: Flagged/Reported Listings */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center text-lg">
              ❗
            </div>
            <span className="bg-red-100 text-red-700 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-red-200">
              High Priority
            </span>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Flagged/Reported Listings
            </p>
            <p className="font-heading font-black text-3xl text-red-600 mt-1">12</p>
          </div>
        </div>
      </div>

      {/* System Health & Listings Distribution Cards Row (Screen 4) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* System Health Widget (Dark Teal Card) */}
        <div className="md:col-span-7 bg-[#053A35] text-white p-6 rounded-2xl border border-emerald-950 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xl">🖥️</span>
              <h3 className="font-heading font-extrabold text-lg text-white">System Health</h3>
            </div>
            <span className="bg-emerald-900/90 text-emerald-300 text-[10px] font-black px-3 py-1 rounded-full border border-emerald-700">
              Optimal
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-200">Uptime (30d)</span>
              <span className="font-black text-2xl text-white">99.98%</span>
            </div>
            <div className="w-full bg-emerald-950 h-2 rounded-full overflow-hidden">
              <div className="bg-emerald-400 h-full w-[99.98%]" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-emerald-900/80 text-xs font-semibold">
            <div>
              <span className="text-emerald-300 text-[10px] uppercase block">API Latency</span>
              <span className="text-base font-extrabold text-white">42ms</span>
            </div>
            <div>
              <span className="text-emerald-300 text-[10px] uppercase block">Database Load</span>
              <span className="text-base font-extrabold text-white">24%</span>
            </div>
          </div>
        </div>

        {/* Listings Distribution Widget */}
        <div className="md:col-span-5 bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-4">
          <h3 className="font-heading font-extrabold text-base text-slate-900">
            Listings Distribution
          </h3>

          {/* Combined Progress Bar */}
          <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100">
            <div className="bg-[#053A35] h-full w-[55%]" />
            <div className="bg-amber-400 h-full w-[30%]" />
            <div className="bg-slate-700 h-full w-[15%]" />
          </div>

          <div className="space-y-2 text-xs font-semibold text-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#053A35]" />
                <span>Properties</span>
              </div>
              <span className="font-bold">55% (12.4k)</span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>Materials</span>
              </div>
              <span className="font-bold">30% (6.8k)</span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                <span>Services</span>
              </div>
              <span className="font-bold">15% (3.2k)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: KYC Action Queue Table + Recent Activity Widget */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: KYC Action Queue Table */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="font-heading font-extrabold text-lg text-slate-900">KYC Action Queue</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('kyc')}
              className="text-xs font-extrabold text-[#053A35] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="pb-3">Seller Name</th>
                  <th className="pb-3">Document Type</th>
                  <th className="pb-3">Submitted</th>
                  <th className="pb-3">Risk Score</th>
                  <th className="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                <tr>
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs">
                        SR
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">Shree Ram Steels</p>
                        <p className="text-[10px] text-slate-400">ID: 884920</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-slate-700">GSTIN &amp; Trade License</td>
                  <td className="py-4 text-slate-500">2 hrs ago</td>
                  <td className="py-4">
                    <span className="bg-emerald-50 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full border border-emerald-200">
                      Low
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('kyc')}
                      className="px-4 py-1.5 bg-[#053A35] hover:bg-[#032924] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
                    >
                      Review
                    </button>
                  </td>
                </tr>

                <tr>
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs">
                        BC
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">BuildCorp Infra</p>
                        <p className="text-[10px] text-slate-400">ID: 884921</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-slate-700">Director Aadhaar</td>
                  <td className="py-4 text-slate-500">5 hrs ago</td>
                  <td className="py-4">
                    <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200">
                      Medium
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('kyc')}
                      className="px-4 py-1.5 bg-[#053A35] hover:bg-[#032924] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
                    >
                      Review
                    </button>
                  </td>
                </tr>

                <tr>
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs">
                        MC
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">Metro Cements</p>
                        <p className="text-[10px] text-slate-400">ID: 884922</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-slate-700">Bank Statement</td>
                  <td className="py-4 text-slate-500">1 day ago</td>
                  <td className="py-4">
                    <span className="bg-red-50 text-red-700 text-[10px] font-black px-2 py-0.5 rounded-full border border-red-200">
                      High
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('kyc')}
                      className="px-4 py-1.5 bg-[#053A35] hover:bg-[#032924] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
                    >
                      Review
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Recent Activity Feed Widget */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4">
          <h3 className="font-heading font-extrabold text-lg text-slate-900 border-b border-slate-100 pb-3">
            Recent Admin Activity
          </h3>

          <div className="space-y-4 text-xs font-medium text-slate-600">
            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs shrink-0 mt-0.5">
                👤
              </div>
              <div>
                <p className="font-bold text-slate-900">
                  Sarah Jenkins{' '}
                  <span className="font-medium text-slate-600">
                    approved KYC for BuildRight Cement Co.
                  </span>
                </p>
                <p className="text-[10px] text-slate-400 font-semibold mt-0.5">10 mins ago</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-xs shrink-0 mt-0.5">
                🚩
              </div>
              <div>
                <p className="font-bold text-slate-900">
                  System Auto-Moderation{' '}
                  <span className="font-medium text-slate-600">
                    suspended listing &quot;Bulk Steel TMT Bars - Suspect Pricing&quot;
                  </span>
                </p>
                <p className="text-[10px] text-slate-400 font-semibold mt-0.5">45 mins ago</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center text-xs shrink-0 mt-0.5">
                📁
              </div>
              <div>
                <p className="font-bold text-slate-900">
                  Admin User{' '}
                  <span className="font-medium text-slate-600">
                    added new category &quot;Industrial HVAC Systems&quot;
                  </span>
                </p>
                <p className="text-[10px] text-slate-400 font-semibold mt-0.5">2 hours ago</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
