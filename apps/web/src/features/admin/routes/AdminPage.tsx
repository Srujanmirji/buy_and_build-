import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { AdminOverview as AdminOverviewData, StaffRole } from '@buybuild/contracts/types';
import { adminServicesPath } from '../../../shared/lib/admin-host';
import { fetchAdminOverview } from '../admin.api';
import {
  getStaffCapabilities,
  resolveAdminTab,
  STAFF_ROLE_META,
  visibleNavSections,
  type AdminTab,
} from '../staff-permissions';
import { AdminOverview } from '../components/AdminOverview';
import { RevenueSheetsView } from '../components/RevenueSheetsView';
import { ListingModerationQueue } from '../components/ListingModerationQueue';
import { ReportedListingsQueue } from '../components/ReportedListingsQueue';
import { ProjectReviewQueue } from '../components/ProjectReviewQueue';
import { SellerKycQueue } from '../components/SellerKycQueue';
import { DeliveryAreasView } from '../components/DeliveryAreasView';
import { SellersView } from '../components/SellersView';
import { ProductsView } from '../components/ProductsView';
import { ProductGroupsView } from '../components/ProductGroupsView';
import { BulkProductsView } from '../components/BulkProductsView';
import { SubcategorySuggestionsView } from '../components/SubcategorySuggestionsView';
import { MembershipsView } from '../components/MembershipsView';
import { OrderingSettingsView } from '../components/OrderingSettingsView';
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
import { AppearanceControl } from '../../../shared/components/AppearanceControl';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import {
  effectiveSessionStaffRoles,
  useSession,
} from '../../../shared/stores/session.store';

/** Address keys that go when the tab changes, so each tab opens on its first view. */
const LEFT_WITH_TAB = [
  'offset',
  'view',
  'tickets',
  'role',
  'action',
  'sellers',
  'product-category',
  'product-status',
  'product-needs',
  'product-page',
  'sort-category',
  'sort-page',
];

export function AdminPage({ servicesPanel }: { servicesPanel?: ReactNode } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const session = useSession();

  // Standalone component tests render <AdminPage /> without seeding a session;
  // in production RequireAdminLayout guarantees a signed-in staff session.
  const staffRoles: StaffRole[] = useMemo(() => {
    if (!session) return ['head_admin'];
    const roles = effectiveSessionStaffRoles(session);
    return roles.length > 0 ? roles : ['head_admin'];
  }, [session]);

  const capabilities = useMemo(() => getStaffCapabilities(staffRoles), [staffRoles]);
  const sections = useMemo(() => visibleNavSections(staffRoles), [staffRoles]);

  const rawTab = searchParams.get('tab');
  const currentTab: AdminTab = resolveAdminTab(rawTab, staffRoles);

  useEffect(() => {
    document.title = 'Ops Portal v2.0 — Buy N Build Admin Console';
  }, []);

  const handleTabChange = (tabId: AdminTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabId);
      // Paging, view and these filters belong to the tab being left; Deliveries
      // and Find a listing both page by `offset`.
      for (const key of LEFT_WITH_TAB) next.delete(key);
      return next;
    });
  };

  // The same figures the dashboard shows, counted again on each change of tab and
  // after each decision, so a queue staff have just cleared does not keep its old badge.
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [decisions, setDecisions] = useState(0);
  const countAgain = () => setDecisions((count) => count + 1);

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
  }, [currentTab, decisions]);

  const badgeCount = (tabId: AdminTab): string | undefined => {
    if (!overview) return undefined;
    let n = 0;
    if (tabId === 'kyc') n = overview.pendingKycCount;
    else if (tabId === 'moderation')
      n = overview.awaitingReview + (overview.pendingProjectsCount ?? 0);
    else if (tabId === 'abuse') n = overview.openAbuseCount ?? 0;
    else if (tabId === 'support') n = overview.openSupportCount ?? 0;
    else if (tabId === 'unapplied') n = overview.openUnappliedPaymentsCount ?? 0;
    else if (tabId === 'referrals') n = overview.pendingWithdrawalsCount ?? 0;
    else if (tabId === 'services')
      n =
        (overview.disputedServiceJobsCount ?? 0) +
        (capabilities.canCheckProviders ? (overview.providersToCheckCount ?? 0) : 0);
    return n > 0 ? String(n) : undefined;
  };

  return (
    <div className="bg-surface min-h-screen flex text-slate-800" data-testid="admin-page">
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 hidden md:flex sticky top-0 h-screen z-30">
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-ink text-white flex items-center justify-center font-black text-lg shadow-sm shrink-0">
              <MarketplaceIcon name="building" className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-heading font-black text-base text-brand-ink leading-tight">
                BuildAdmin
              </h1>
              <p className="text-[11px] font-semibold text-slate-600">Ops Portal v2.0</p>
            </div>
          </div>

          <nav className="space-y-4" aria-label="Admin Navigation">
            {sections.map((section) => (
              <div key={section.id} className="space-y-1">
                <p className="px-3 text-[10px] font-black uppercase tracking-wider text-slate-600">
                  {section.title}
                </p>
                {section.items.map((item) => {
                  const isActive = currentTab === item.id;
                  const countText = badgeCount(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTabChange(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border-none ${
                        isActive
                          ? 'bg-brand-ink text-white shadow-sm font-black'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-brand-ink'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MarketplaceIcon name={item.icon} className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {countText && (
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                            isActive ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {countText}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* The rule sits on a wrapper: on a fieldset it would cross the legend. */}
        <div className="border-t border-slate-100 px-4 py-2">
          <AppearanceControl className="text-slate-700" />
        </div>

        {/* Active staff roles footer */}
        <div className="p-4 border-t border-slate-100 space-y-1.5 bg-slate-50/50">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Signed in as
          </p>
          <p className="text-xs font-black text-brand-ink truncate">
            {session?.user.name || 'Operations Staff'}
          </p>
          <div className="flex flex-wrap gap-1 pt-0.5">
            {staffRoles.map((role) => (
              <span
                key={role}
                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700"
              >
                {STAFF_ROLE_META[role].shortLabel}
              </span>
            ))}
          </div>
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
              {sections.map((section) => (
                <optgroup key={section.id} label={section.title}>
                  {section.items.map((item) => {
                    const countText = badgeCount(item.id);
                    return (
                      <option key={item.id} value={item.id}>
                        {countText ? `${item.label} (${countText})` : item.label}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
          </div>
        </header>

        <div className="p-6 md:p-8 flex-1">
          {currentTab === 'overview' && (
            <AdminOverview
              onNavigateTab={(tab) => handleTabChange(tab as AdminTab)}
              staffRoles={staffRoles}
            />
          )}

          {currentTab === 'revenue' && <RevenueSheetsView />}

          {currentTab === 'kyc' && <SellerKycQueue onDecided={countAgain} />}

          {currentTab === 'moderation' && (
            <div className="space-y-10">
              {/* Reports first: a hidden listing is costing its poster enquiries. */}
              <ReportedListingsQueue onDecided={countAgain} />
              <ListingModerationQueue onDecided={countAgain} />
              <ProjectReviewQueue onDecided={countAgain} />
            </div>
          )}

          {currentTab === 'listings' && (
            <ListingSearch canTakeDown={capabilities.canModerateListings} />
          )}

          {currentTab === 'products' && <ProductsView readOnly={!capabilities.canEditCatalogue} />}
          {currentTab === 'product-groups' && <ProductGroupsView />}
          {currentTab === 'bulk-products' && <BulkProductsView />}
          {currentTab === 'subcategory-suggestions' && <SubcategorySuggestionsView />}

          {currentTab === 'sellers' && <SellersView staffRoles={staffRoles} />}

          {currentTab === 'users' && <UsersManager staffRoles={staffRoles} />}

          {currentTab === 'ledger' && <LedgerView />}
          {currentTab === 'deliveries' && <DeliveriesView />}
          {currentTab === 'payouts' && <PayoutsView staffRoles={staffRoles} />}
          {currentTab === 'unapplied' && <UnappliedPaymentsView onDecided={countAgain} />}
          {currentTab === 'brands' && <BrandsView />}
          {currentTab === 'ads' && <AdsManagerView />}
          {currentTab === 'services' &&
            (servicesPanel ?? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h2 className="font-heading font-black text-xl text-brand-ink">
                  Service operations
                </h2>
                <p className="text-sm text-slate-600">
                  Manage service categories, provider enquiries, verification, and disputed jobs.
                </p>
                <Link
                  to={adminServicesPath()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-ink text-white text-xs font-bold no-underline"
                >
                  Open Service operations workspace →
                </Link>
              </div>
            ))}

          {currentTab === 'referrals' && <ReferralAdminView staffRoles={staffRoles} onDecided={countAgain} />}

          {currentTab === 'abuse' && <AbuseQueueView onDecided={countAgain} />}

          {currentTab === 'localities' && <DeliveryAreasView />}

          {currentTab === 'support' && <SupportQueueView onDecided={countAgain} />}
          {currentTab === 'ordering' && <OrderingSettingsView />}
          {currentTab === 'premium' && <PremiumSettingsView />}
          {currentTab === 'memberships' && <MembershipsView />}
          {currentTab === 'audit' && <AuditLogView />}
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AdminPage;
