import { Link } from 'react-router';
import { adminServicesPath } from '../../../shared/lib/admin-host';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { AdminOverview as AdminOverviewData } from '@buybuild/contracts/types';
import { fetchAdminOverview } from '../admin.api';
import { AdminOverview } from '../components/AdminOverview';
import { ListingModerationQueue } from '../components/ListingModerationQueue';
import { ReportedListingsQueue } from '../components/ReportedListingsQueue';
import { ProjectReviewQueue } from '../components/ProjectReviewQueue';
import { SellerKycQueue } from '../components/SellerKycQueue';
import { DeliveryAreasView } from '../components/DeliveryAreasView';
import { SellersView } from '../components/SellersView';
import { ProductsView } from '../components/ProductsView';
import { ProductGroupsView } from '../components/ProductGroupsView';
import { PremiumSettingsView } from '../components/PremiumSettingsView';
import { SupportQueueView } from '../components/SupportQueueView';
import { AuditLogView } from '../components/AuditLogView';
import { ListingSearch } from '../components/ListingSearch';
import { UsersManager } from '../components/UsersManager';
import { PayoutsView } from '../components/PayoutsView';
import { BrandsView } from '../components/BrandsView';
import { DeliveriesView } from '../components/DeliveriesView';
import { UnappliedPaymentsView } from '../components/UnappliedPaymentsView';
import { LedgerView } from '../components/LedgerView';
import { ReferralAdminView } from '../components/ReferralAdminView';
import { AbuseQueueView } from '../components/AbuseQueueView';
import { AdsManagerView } from '../components/AdsManagerView';
import { type MarketplaceIconName, MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

type AdminTab =
  | 'overview'
  | 'kyc'
  | 'moderation'
  | 'listings'
  | 'sellers'
  | 'products'
  | 'product-groups'
  | 'users'
  | 'ledger'
  | 'payouts'
  | 'unapplied'
  | 'deliveries'
  | 'brands'
  | 'ads'
  | 'abuse'
  | 'management'
  | 'audit'
  | 'premium'
  | 'support'
  | 'localities'
  | 'referrals';

export function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');

  // Map legacy 'moderation' tab string if needed
  const currentTab: AdminTab = (rawTab as AdminTab) || 'overview';

  useEffect(() => {
    document.title = 'Ops Portal v2.0 — Buy N Build Admin Console';
  }, []);

  const handleTabChange = (tabId: AdminTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabId);
      // Paging and view belong to the tab being left; Deliveries and Find a
      // listing both page by `offset`.
      next.delete('offset');
      next.delete('view');
      return next;
    });
  };


  // The same figures the dashboard shows, so a badge and the card behind it can
  // never disagree.
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchAdminOverview()
      .then((found) => {
        if (isCurrent) setOverview(found);
      })
      .catch(() => {
        // The dashboard reports the failure; a sidebar badge is not the place
        // to raise it, and no badge is the honest fallback.
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  /**
   * Counts, not decoration.
   *
   * These read "84", "45" and "12" — fixed strings against queues that were
   * empty. A badge is a claim that something needs attention; three permanent
   * ones train an admin to ignore all of them, including the real one.
   *
   * A zero shows no badge at all rather than a "0": nothing waiting is not news.
   * Abuse Queue has no badge because nothing counts abuse reports yet, and a
   * number would be invented again.
   */
  const badge = (n: number | undefined) => (n && n > 0 ? String(n) : undefined);

  const navMenuItems: { id: AdminTab; label: string; icon: MarketplaceIconName; badge?: string }[] = [
    { id: 'overview', label: 'Dashboard', icon: 'grid' },
    { id: 'kyc', label: 'KYC', icon: 'shield', badge: badge(overview?.pendingKycCount) },
    { id: 'moderation', label: 'Listings', icon: 'file', badge: badge(overview?.awaitingReview) },
    { id: 'listings', label: 'Find a listing', icon: 'search' },
    { id: 'products', label: 'Products', icon: 'box' },
    { id: 'product-groups', label: 'Product options', icon: 'grid' },
    { id: 'brands', label: 'Brands', icon: 'tag' },
    { id: 'ads', label: 'Ads', icon: 'monitor' },
    { id: 'sellers', label: 'Sellers', icon: 'building' },
    { id: 'users', label: 'Users', icon: 'users' },
    { id: 'ledger', label: 'Ledger', icon: 'card' },
    { id: 'deliveries', label: 'Deliveries', icon: 'truck' },
    { id: 'payouts', label: 'Seller payouts', icon: 'bank' },
    { id: 'unapplied', label: 'Payments to refund', icon: 'rupee' },
    { id: 'referrals', label: 'Referrals', icon: 'rupee' },
    { id: 'abuse', label: 'Abuse Queue', icon: 'alert' },
    { id: 'localities', label: 'Delivery areas', icon: 'truck' },
    { id: 'support', label: 'Support', icon: 'headset' },
    { id: 'premium', label: 'Premium', icon: 'crown' },
    { id: 'audit', label: 'Audit Log', icon: 'file' },
  ];

  return (
    <div className="bg-surface min-h-screen flex text-slate-800" data-testid="admin-page">
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 hidden md:flex sticky top-0 h-screen z-30">
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-ink text-white flex items-center justify-center font-black text-lg shadow-sm">
              <MarketplaceIcon name="building" className="h-5 w-5" />
            </div>
            <div>
              <Link to={adminServicesPath()} className="text-primary font-bold text-sm">Service operations →</Link><h1 className="font-heading font-black text-base text-brand-ink leading-tight">
                BuildAdmin
              </h1>
              <p className="text-[11px] font-semibold text-slate-400">Ops Portal v2.0</p>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Admin Navigation">
            {navMenuItems.map((item) => {
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer border-none ${
                    isActive
                      ? 'bg-brand-ink text-white shadow-sm font-black'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-brand-ink'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MarketplaceIcon name={item.icon} className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        isActive ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Opens the support queue, which now has tickets in it. */}
        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => handleTabChange('support')}
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-brand-ink font-extrabold text-xs rounded-xl transition-colors cursor-pointer border border-slate-200 flex items-center justify-center gap-2"
          >
            <MarketplaceIcon name="headset" className="h-4 w-4" />
            <span>Support Ticket</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 min-h-16 px-6 py-2 flex items-center justify-between gap-3 sticky top-0 z-20">
          <span className="font-heading font-extrabold text-base text-brand-ink">Ops Portal</span>

          {/* The sidebar needs a wide screen; on a phone this is the way to every tab. */}
          <div className="md:hidden flex-1 min-w-0">
            <label htmlFor="admin-section" className="sr-only">
              Admin section
            </label>
            <select
              id="admin-section"
              value={currentTab}
              onChange={(event) => handleTabChange(event.target.value as AdminTab)}
              className="w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300"
            >
              {navMenuItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.badge ? `${item.label} (${item.badge})` : item.label}
                </option>
              ))}
            </select>
          </div>
        </header>

        <div className="p-6 md:p-8 flex-1">
          {currentTab === 'overview' && (
            <AdminOverview
              onNavigateTab={(tab) => handleTabChange(tab as AdminTab)}
            />
          )}


          {currentTab === 'kyc' && <SellerKycQueue />}

          {currentTab === 'moderation' && (
            <div className="space-y-10">
              {/* Reports first: a hidden listing is costing its poster enquiries. */}
              <ReportedListingsQueue />
              <ListingModerationQueue />
              <ProjectReviewQueue />
            </div>
          )}

          {currentTab === 'listings' && <ListingSearch />}

          {currentTab === 'products' && <ProductsView />}
          {currentTab === 'product-groups' && <ProductGroupsView />}

          {currentTab === 'sellers' && <SellersView />}

          {currentTab === 'users' && <UsersManager />}

          {currentTab === 'ledger' && <LedgerView />}
          {currentTab === 'deliveries' && <DeliveriesView />}
          {currentTab === 'payouts' && <PayoutsView />}
          {currentTab === 'unapplied' && <UnappliedPaymentsView />}
          {currentTab === 'brands' && <BrandsView />}
          {currentTab === 'ads' && <AdsManagerView />}

          {currentTab === 'referrals' && <ReferralAdminView />}

          {currentTab === 'abuse' && <AbuseQueueView />}

          {currentTab === 'localities' && <DeliveryAreasView />}

          {currentTab === 'support' && <SupportQueueView />}
          {currentTab === 'premium' && <PremiumSettingsView />}
          {currentTab === 'audit' && <AuditLogView />}
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AdminPage;
