import { useState } from 'react';
import type { ModerationItem } from '../fixtures';
import { ReferralService } from '../../referral/referralService';
import { PAISE_PER_POINT, POINTS_PER_APPROVED_LISTING } from '../../referral/types';
import { formatINR } from '../../../lib/formatters';

interface ListingModerationQueueProps {
  items: ModerationItem[];
}

export function ListingModerationQueue({ items: initialItems }: ListingModerationQueueProps) {
  const [itemList, setItemList] = useState(initialItems);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('table');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<
    'all' | 'materials' | 'properties' | 'services'
  >('all');
  const [payoutNotice, setPayoutNotice] = useState<string | null>(null);

  /**
   * Approving is now also a spending decision: if the listing quoted a
   * referral code, the referring agent is paid on approval (never on
   * submission — that would be farmable). The service is idempotent, so a
   * double-click cannot pay twice.
   */
  const handleApprove = (id: string) => {
    const item = itemList.find((entry) => entry.id === id);

    if (item?.postedByUserId) {
      // Always call, even with no code: approving marks this account as having
      // listed, so it cannot count as a new user next time.
      const result = ReferralService.awardForApprovedListing({
        listingId: id,
        referralCode: item.referralCode ?? null,
        postedByUserId: item.postedByUserId,
        postedByAgentCode: item.postedByAgentCode ?? null,
      });
      setPayoutNotice(
        result.ok
          ? `Approved. ${formatINR(result.entry.points * PAISE_PER_POINT)} credited to ${result.entry.agentCode}.`
          : result.reason === 'no_referral_code'
            ? null
            : `Approved. No referral payout — ${result.reason.replace(/_/g, ' ')}.`,
      );
    } else {
      setPayoutNotice(null);
    }

    setItemList((prev) => prev.filter((entry) => entry.id !== id));
  };

  return (
    <div className="space-y-6" data-testid="listing-moderation-queue">
      {payoutNotice && (
        <div
          role="status"
          data-testid="payout-notice"
          className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold"
        >
          {payoutNotice}
        </div>
      )}
      {/* Title & Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Listing Moderation
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Review new and flagged submissions across all categories.
          </p>
        </div>

        {/* Filter Pills (Screen 1) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer border-none ${
              activeCategoryFilter === 'all'
                ? 'bg-brand-ink text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Pending (24)
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter('materials')}
            className={`px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer border border-slate-200 ${
              activeCategoryFilter === 'materials'
                ? 'bg-amber-400 text-brand-ink shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            ● Materials (12)
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter('properties')}
            className={`px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer border border-slate-200 ${
              activeCategoryFilter === 'properties'
                ? 'bg-brand-ink text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            ● Properties (8)
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter('services')}
            className={`px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer border border-slate-200 ${
              activeCategoryFilter === 'services'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            ● Services
          </button>

          {/* View Toggle */}
          <div className="ml-2 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              📑 Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              🎴 Cards
            </button>
          </div>
        </div>
      </div>

      {/* Mode A: Queue Table View */}
      {viewMode === 'table' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="pb-3 w-10">
                    <input type="checkbox" className="rounded" />
                  </th>
                  <th className="pb-3">Listing Details</th>
                  <th className="pb-3">Category / ID</th>
                  <th className="pb-3">Seller Info</th>
                  <th className="pb-3">Status &amp; Date</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {itemList.map((item) => (
                  <tr key={item.id}>
                    <td className="py-4">
                      <input type="checkbox" className="rounded" />
                    </td>
                    <td className="py-4">
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{item.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.locality}, {item.city}
                        </p>
                      </div>
                    </td>
                    <td className="py-4">
                      <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-slate-200 inline-block mb-1">
                        {item.category}
                      </span>
                      <p className="text-[10px] text-slate-400 font-mono">#{item.id}</p>
                    </td>
                    <td className="py-4">
                      <p className="font-bold text-slate-800">{item.sellerName}</p>
                      <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 mt-0.5">
                        <span>✓</span>
                        <span>KYC Verified</span>
                      </span>
                    </td>
                    <td className="py-4">
                      <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200">
                        ● {item.status}
                      </span>
                      <p className="text-[10px] text-slate-400 font-medium mt-1">
                        {item.submittedAt}
                      </p>
                      {(() => {
                        // Approving pays real money — show the cost before the
                        // click, whenever a code was quoted.
                        if (!item.referralCode) return null;
                        return (
                          <p
                            data-testid={`referral-cost-${item.id}`}
                            className="text-[10px] font-black text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5 mt-1 inline-block"
                            title={`Referred by ${item.referralCode}`}
                          >
                            Pays {formatINR(POINTS_PER_APPROVED_LISTING * PAISE_PER_POINT)} →{' '}
                            {item.referralCode}
                          </p>
                        );
                      })()}
                    </td>
                    <td className="py-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleApprove(item.id)}
                        className="px-4 py-1.5 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-lg transition-colors cursor-pointer border-none shadow-xs"
                      >
                        Approve Listing
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mode B: Grid Cards View (Screen 1) */}
      {viewMode === 'cards' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Card 1: Luxury Penthouse (Property) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div>
                <div className="relative h-48 bg-slate-200 overflow-hidden">
                  <img
                    src="/lodha_bellevue_1785895753750.jpg"
                    alt="Luxury Penthouse"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="bg-red-500 text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                      <span>🚩</span>
                      <span>Flagged</span>
                    </span>
                    <span className="bg-amber-400 text-brand-ink text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-xs">
                      Property
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading font-extrabold text-base text-slate-900 leading-tight">
                      Luxury Penthouse - The Aura
                    </h3>
                    <span className="font-black text-brand-ink text-lg shrink-0">₹4.5Cr</span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-500 font-semibold">
                    <p className="flex items-center gap-1.5">
                      <span>👤</span>
                      <span>Seller: Apex Builders</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <span>🕒</span>
                      <span>Submitted: 2 hrs ago</span>
                    </p>
                  </div>

                  {/* Flag Alert */}
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-[11px] font-bold text-red-800 flex items-center gap-1.5">
                    <span>⚠️</span>
                    <span>Report: &quot;Misleading images&quot; (3 users)</span>
                  </div>
                </div>
              </div>

              <div className="p-5 pt-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApprove('LST-8903-PR')}
                  className="flex-1 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer border border-slate-200"
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center text-sm cursor-pointer border border-slate-200"
                >
                  ⚖️
                </button>
              </div>
            </div>

            {/* Card 2: Premium Teak Wood Planks (Material) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div>
                <div className="relative h-48 bg-slate-200 overflow-hidden">
                  <img
                    src="/centuryply_plywood_1785894688570.jpg"
                    alt="Teak Wood Planks"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 right-3">
                    <span className="bg-brand-ink text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-xs">
                      Material
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading font-extrabold text-base text-slate-900 leading-tight">
                      Premium Teak Wood Planks - Seasoned
                    </h3>
                    <span className="font-black text-brand-ink text-base shrink-0">₹2,400/cft</span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-500 font-semibold pt-4">
                    <p className="flex items-center gap-1.5">
                      <span>👤</span>
                      <span>Seller: Global Timbers Ltd.</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <span>🕒</span>
                      <span>Submitted: 4 hrs ago</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 pt-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApprove('LST-8901-MT')}
                  className="flex-1 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer border border-slate-200"
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center text-sm cursor-pointer border border-slate-200"
                >
                  🚩
                </button>
              </div>
            </div>

            {/* Card 3: Complete Structural Design (Service) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div>
                <div className="relative h-48 bg-slate-200 overflow-hidden">
                  <img
                    src="/buildright_architects_1785893072771.jpg"
                    alt="Structural Design"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 right-3">
                    <span className="bg-slate-800 text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-xs">
                      Service
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading font-extrabold text-base text-slate-900 leading-tight">
                      Complete Structural Design &amp; Architectural Plan
                    </h3>
                    <span className="font-black text-slate-700 text-base shrink-0">Custom</span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-500 font-semibold pt-4">
                    <p className="flex items-center gap-1.5">
                      <span>👤</span>
                      <span>Seller: ArchiTech Solutions</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <span>🕒</span>
                      <span>Submitted: 1 day ago</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 pt-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApprove('srv-1')}
                  className="flex-1 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none shadow-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer border border-slate-200"
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center text-sm cursor-pointer border border-slate-200"
                >
                  🚩
                </button>
              </div>
            </div>
          </div>

          <div className="text-center pt-4">
            <button
              type="button"
              className="px-6 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-extrabold text-xs rounded-full transition-colors cursor-pointer shadow-xs"
            >
              Load More Listings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
