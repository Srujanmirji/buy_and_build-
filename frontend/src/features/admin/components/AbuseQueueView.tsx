import { useState } from 'react';
import { MarketplaceIcon } from '../../home/components/MarketplaceIcon';

export function AbuseQueueView() {
  const [selectedReportId, setSelectedReportId] = useState('REP-88902');
  const [reportAction, setReportAction] = useState<'pending' | 'warned' | 'dismissed' | 'removed'>(
    'pending',
  );

  return (
    <div className="space-y-6" data-testid="abuse-queue">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Abuse Queue
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Review and resolve reported listings and user complaints.
          </p>
        </div>

        <span className="bg-red-100 text-red-700 text-xs font-extrabold px-3 py-1.5 rounded-full border border-red-200 self-start sm:self-auto flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
          <span>12 High Priority</span>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <div
            onClick={() => setSelectedReportId('REP-88902')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
              selectedReportId === 'REP-88902'
                ? 'bg-white border-red-500 ring-2 ring-red-500/20 shadow-md'
                : 'bg-white border-slate-200/90 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="bg-red-50 text-red-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-red-200 flex items-center gap-1">
                <MarketplaceIcon name="alert" className="h-3.5 w-3.5 shrink-0" />
                <span>High Severity</span>
              </span>
              <span className="text-[11px] text-slate-400 font-semibold">2h ago</span>
            </div>

            <div>
              <h4 className="font-heading font-extrabold text-base text-slate-900">
                Fraudulent Materials
              </h4>
              <p className="text-xs text-slate-600 font-medium line-clamp-2 mt-1">
                User claims the listed &apos;Premium Grade TMT Bars&apos; are counterfeit and
                rusted...
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1">
                <MarketplaceIcon name="tag" className="h-3.5 w-3.5 shrink-0" />
                LST-9982
              </span>
              <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                Fraud
              </span>
            </div>
          </div>

          <div
            onClick={() => setSelectedReportId('REP-44120')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
              selectedReportId === 'REP-44120'
                ? 'bg-white border-red-500 ring-2 ring-red-500/20 shadow-md'
                : 'bg-white border-slate-200/90 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-amber-200 flex items-center gap-1">
                <MarketplaceIcon name="alert" className="h-3.5 w-3.5 shrink-0" />
                <span>Medium Severity</span>
              </span>
              <span className="text-[11px] text-slate-400 font-semibold">4h ago</span>
            </div>

            <div>
              <h4 className="font-heading font-extrabold text-base text-slate-900">
                Wrong Category
              </h4>
              <p className="text-xs text-slate-600 font-medium line-clamp-2 mt-1">
                Excavator rental listed under &apos;Small Hand Tools&apos; to avoid premium category
                fee...
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1">
                <MarketplaceIcon name="tag" className="h-3.5 w-3.5 shrink-0" />
                LST-4412
              </span>
              <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                Category
              </span>
            </div>
          </div>

          <div
            onClick={() => setSelectedReportId('REP-11090')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
              selectedReportId === 'REP-11090'
                ? 'bg-white border-red-500 ring-2 ring-red-500/20 shadow-md'
                : 'bg-white border-slate-200/90 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-slate-200 flex items-center gap-1">
                <MarketplaceIcon name="sliders" className="h-3.5 w-3.5 shrink-0" />
                <span>Low Severity</span>
              </span>
              <span className="text-[11px] text-slate-400 font-semibold">1d ago</span>
            </div>

            <div>
              <h4 className="font-heading font-extrabold text-base text-slate-900">Out of Stock</h4>
              <p className="text-xs text-slate-600 font-medium line-clamp-2 mt-1">
                Seller constantly marks items out of stock after order placement to force higher
                pricing...
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1">
                <MarketplaceIcon name="user" className="h-3.5 w-3.5 shrink-0" />
                USR-1109
              </span>
              <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                Stock
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-heading font-black text-2xl text-slate-900">
                  Report #REP-88902
                </h3>
                <span className="bg-red-100 text-red-700 text-[10px] font-black px-2.5 py-0.5 rounded border border-red-200">
                  High Severity
                </span>
              </div>
              <p className="text-xs text-slate-500 font-semibold mt-1">
                Submitted by user <span className="text-brand-ink font-bold">U-4991</span> on Oct
                24, 2023
              </p>
            </div>

            <button
              type="button"
              className="px-3.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition-colors cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
            >
              <MarketplaceIcon name="arrow" className="h-3.5 w-3.5 -rotate-45" />
              <span>View Listing</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200/80 rounded-xl p-4 space-y-3 bg-slate-50/40">
              <h4 className="font-heading font-extrabold text-xs text-slate-900 flex items-center gap-1.5 border-b border-slate-200/60 pb-2">
                <MarketplaceIcon name="file" className="h-3.5 w-3.5 shrink-0" />
                <span>Original Listing</span>
              </h4>

              <div className="h-32 rounded-lg overflow-hidden bg-slate-200 relative">
                <img
                  src="/jindal_tmt_steel_1785894652670.jpg"
                  alt="TMT Bars"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">
                  Listing Title
                </span>
                <p className="font-extrabold text-xs text-slate-900 leading-tight">
                  Premium Grade 500W TMT Bars - 12mm
                </p>
              </div>

              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Seller</span>
                <p className="font-bold text-xs text-slate-800 flex items-center gap-1">
                  <span>Raj Steel Distributors</span>
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 text-emerald-700" />
                </p>
              </div>

              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Price</span>
                <p className="font-black text-brand-ink text-sm">₹68,000 / Ton</p>
              </div>
            </div>

            <div className="border border-red-200 rounded-xl p-4 space-y-3 bg-red-50/20">
              <h4 className="font-heading font-extrabold text-xs text-red-800 flex items-center gap-1.5 border-b border-red-200/60 pb-2">
                <MarketplaceIcon name="alert" className="h-3.5 w-3.5 shrink-0" />
                <span>User&apos;s Report</span>
              </h4>

              <div className="h-32 rounded-lg overflow-hidden bg-red-100 relative">
                <img
                  src="/electrical_plumbing_works_1785894745668.jpg"
                  alt="User Report Photo"
                  className="w-full h-full object-cover contrast-125"
                />
              </div>

              <div>
                <span className="text-[10px] text-red-700 font-bold uppercase block">
                  Report Reason
                </span>
                <div className="p-2 bg-white rounded-lg border border-red-200 text-xs font-bold text-slate-900 mt-1">
                  Fraud / Counterfeit Goods
                </div>
              </div>

              <div>
                <span className="text-[10px] text-red-700 font-bold uppercase block">
                  User Comments
                </span>
                <p className="text-[11px] text-slate-700 italic font-medium leading-relaxed mt-1 bg-white p-2.5 rounded-lg border border-slate-200">
                  &quot;The material delivered does not match the photos at all. It is heavily
                  rusted, lacks the proper ISI stamping, and appears to be scrap metal rather than
                  new TMT bars. Seller is refusing to return calls.&quot;
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setReportAction('dismissed')}
              className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Dismiss Report
            </button>

            <button
              type="button"
              onClick={() => setReportAction('warned')}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none"
            >
              Warn Seller
            </button>

            <button
              type="button"
              onClick={() => setReportAction('removed')}
              className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-black rounded-xl transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
            >
              <MarketplaceIcon name="ban" className="h-3.5 w-3.5 shrink-0" />
              <span>Remove Listing</span>
            </button>
          </div>

          {reportAction !== 'pending' && (
            <p className="text-xs text-emerald-800 font-bold text-center bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
              <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
              Action taken: Report set to {reportAction.toUpperCase()}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
