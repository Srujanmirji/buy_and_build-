export function LedgerView() {
  return (
    <div className="space-y-6" data-testid="ledger-view">
      {/* Title & Export Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Financial Ledger
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Track Buy &amp; Build Gold subscriptions and contact reveals.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            🎛️ Filter
          </button>
          <button
            type="button"
            className="px-4 py-2 bg-[#053A35] hover:bg-[#032924] text-white font-extrabold text-xs rounded-xl transition-colors shadow-xs cursor-pointer border-none flex items-center gap-1.5"
          >
            <span>📥</span>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 3 Financial Metric Cards (Screen 2) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Monthly Revenue (Gold)
            </span>
            <p className="font-heading font-black text-3xl text-slate-900">₹4,25,000</p>
            <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
              <span>↗</span>
              <span>+12% vs last month</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-lg">
            👑
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Contact Reveals (Revenue)
            </span>
            <p className="font-heading font-black text-3xl text-slate-900">₹1,12,500</p>
            <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
              <span>↗</span>
              <span>+8% vs last month</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center text-lg">
            👁️
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Total Transactions
            </span>
            <p className="font-heading font-black text-3xl text-slate-900">1,482</p>
            <p className="text-xs font-bold text-amber-700 flex items-center gap-1">
              <span>ⓘ</span>
              <span>12 Refunds Pending</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center text-lg">
            📑
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden p-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3">Transaction ID</th>
                <th className="pb-3">Date &amp; Time</th>
                <th className="pb-3">User / Entity</th>
                <th className="pb-3">Type</th>
                <th className="pb-3">Amount</th>
                <th className="pb-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold">
              <tr>
                <td className="py-4 font-mono font-bold text-slate-900">#TRX-8921</td>
                <td className="py-4 text-slate-500">Oct 24, 2023 14:32</td>
                <td className="py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px]">
                      SS
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">Sharma Steel Co.</p>
                      <p className="text-[10px] text-slate-400 font-mono">seller_id: 4421</p>
                    </div>
                  </div>
                </td>
                <td className="py-4">
                  <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-amber-200">
                    Gold Subscription (Annual)
                  </span>
                </td>
                <td className="py-4 font-black text-slate-900 text-sm">₹24,000</td>
                <td className="py-4 text-right">
                  <span className="text-emerald-700 font-bold flex items-center justify-end gap-1">
                    <span>✓</span>
                    <span>Success</span>
                  </span>
                </td>
              </tr>

              <tr>
                <td className="py-4 font-mono font-bold text-slate-900">#TRX-8920</td>
                <td className="py-4 text-slate-500">Oct 24, 2023 11:15</td>
                <td className="py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px]">
                      AK
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">Amit Kumar</p>
                      <p className="text-[10px] text-slate-400 font-mono">user_id: 9912</p>
                    </div>
                  </div>
                </td>
                <td className="py-4">
                  <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-slate-200">
                    Contact Reveal
                  </span>
                </td>
                <td className="py-4 font-bold text-slate-900 text-xs">₹50</td>
                <td className="py-4 text-right">
                  <span className="text-emerald-700 font-bold flex items-center justify-end gap-1">
                    <span>✓</span>
                    <span>Success</span>
                  </span>
                </td>
              </tr>

              <tr>
                <td className="py-4 font-mono font-bold text-slate-900">#TRX-8919</td>
                <td className="py-4 text-slate-500">Oct 23, 2023 09:45</td>
                <td className="py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px]">
                      BC
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">BuildCorp India</p>
                      <p className="text-[10px] text-slate-400 font-mono">seller_id: 1102</p>
                    </div>
                  </div>
                </td>
                <td className="py-4">
                  <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-amber-200">
                    Gold Subscription (Monthly)
                  </span>
                </td>
                <td className="py-4 font-bold text-slate-400 line-through">₹2,500</td>
                <td className="py-4 text-right">
                  <span className="bg-red-50 text-red-700 text-[10px] font-black px-2 py-0.5 rounded border border-red-200">
                    🚨 Refunded
                  </span>
                </td>
              </tr>

              <tr>
                <td className="py-4 font-mono font-bold text-slate-900">#TRX-8918</td>
                <td className="py-4 text-slate-500">Oct 23, 2023 08:10</td>
                <td className="py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px]">
                      RJ
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">Rahul Jain</p>
                      <p className="text-[10px] text-slate-400 font-mono">user_id: 8843</p>
                    </div>
                  </div>
                </td>
                <td className="py-4">
                  <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-slate-200">
                    Contact Reveal
                  </span>
                </td>
                <td className="py-4 font-bold text-slate-900 text-xs">₹50</td>
                <td className="py-4 text-right">
                  <span className="text-emerald-700 font-bold flex items-center justify-end gap-1">
                    <span>✓</span>
                    <span>Success</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-xs font-semibold text-slate-500">
          <span>Showing 1 to 4 of 1,482 entries</span>
          <div className="flex items-center gap-1">
            <button type="button" className="px-3 py-1 rounded bg-slate-100 text-slate-700">
              Prev
            </button>
            <button type="button" className="px-3 py-1 rounded bg-[#053A35] text-white font-bold">
              1
            </button>
            <button type="button" className="px-3 py-1 rounded bg-slate-100 text-slate-700">
              2
            </button>
            <button type="button" className="px-3 py-1 rounded bg-slate-100 text-slate-700">
              3
            </button>
            <button type="button" className="px-3 py-1 rounded bg-slate-100 text-slate-700">
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
