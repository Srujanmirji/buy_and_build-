import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { AdminOverview as AdminOverviewData } from '@buybuild/contracts/types';
import { fetchAdminOverview } from './admin.client';
import { AdminOverview } from './components/AdminOverview';
import { ListingModerationQueue } from './components/ListingModerationQueue';
import { SellerKycQueue } from './components/SellerKycQueue';
import { DeliveryAreasView } from './components/DeliveryAreasView';
import { PremiumSettingsView } from './components/PremiumSettingsView';
import { SupportQueueView } from './components/SupportQueueView';
import { AuditLogView } from './components/AuditLogView';
import { UsersManager } from './components/UsersManager';
import { LedgerView } from './components/LedgerView';
import { ReferralAdminView } from './components/ReferralAdminView';
import { AbuseQueueView } from './components/AbuseQueueView';
import { AdsManagerView } from './components/AdsManagerView';
import { useAdsStore } from '../../lib/adsStore';

type AdminTab =
  | 'overview'
  | 'kyc'
  | 'moderation'
  | 'users'
  | 'ledger'
  | 'abuse'
  | 'management'
  | 'audit'
  | 'premium'
  | 'support'
  | 'localities'
  | 'ads'
  | 'referrals';

export function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { ads } = useAdsStore();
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
      return next;
    });
  };

  const activeAdsCount = ads.filter((a) => a.isActive).length;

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

  const navMenuItems = [
    { id: 'overview' as AdminTab, label: 'Dashboard', icon: '🎛️' },
    { id: 'ads' as AdminTab, label: 'Ads & Banners', icon: '📢', badge: badge(activeAdsCount) },
    { id: 'kyc' as AdminTab, label: 'Seller KYC', icon: '🛡️', badge: badge(overview?.pendingKycCount) },
    { id: 'moderation' as AdminTab, label: 'Listings', icon: '📑', badge: badge(overview?.awaitingReview) },
    { id: 'users' as AdminTab, label: 'Users', icon: '👥' },
    { id: 'ledger' as AdminTab, label: 'Ledger', icon: '💳' },
    { id: 'referrals' as AdminTab, label: 'Referrals', icon: '💰' },
    { id: 'abuse' as AdminTab, label: 'Abuse Queue', icon: '⚠️' },
    { id: 'localities' as AdminTab, label: 'Delivery areas', icon: '🚚' },
    { id: 'support' as AdminTab, label: 'Support', icon: '🎧' },
    { id: 'premium' as AdminTab, label: 'Premium', icon: '👑' },
    { id: 'audit' as AdminTab, label: 'Audit Log', icon: '📜' },
  ];

  return (
    <div className="bg-surface min-h-screen flex text-slate-800" data-testid="admin-page">
      {/* Left Sidebar Operations Portal Shell */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 hidden md:flex sticky top-0 h-screen z-30">
        <div className="p-5 space-y-6">
          {/* Logo & Portal Branding */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-ink text-white flex items-center justify-center font-black text-lg shadow-sm">
              🏢
            </div>
            <div>
              <h1 className="font-heading font-black text-base text-brand-ink leading-tight">
                BuildAdmin
              </h1>
              <p className="text-[11px] font-semibold text-slate-400">Ops Portal v2.0</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1" aria-label="Admin Navigation">
            {navMenuItems.map((item) => {
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border-none ${
                    isActive
                      ? 'bg-brand-ink text-white shadow-sm font-black'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-brand-ink'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm">{item.icon}</span>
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

        {/* Support Ticket Bottom Button */}
        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-brand-ink font-extrabold text-xs rounded-xl transition-colors cursor-pointer border border-slate-200 flex items-center justify-center gap-2"
          >
            <span>🎧</span>
            <span>Support Ticket</span>
          </button>
        </div>
      </aside>

      {/* Main Operations Portal Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="bg-white border-b border-slate-200 h-16 px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-4 flex-1">
            <span className="font-heading font-extrabold text-base text-brand-ink">Ops Portal</span>

            {/* Global Admin Search Bar */}
            <div className="relative max-w-md w-full">
              <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
              <input
                type="text"
                placeholder="Search listing ID, user, or report..."
                className="w-full pl-8 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-ink"
              />
            </div>
          </div>

          {/* Quick Action Notification Icons & User Avatar */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center text-sm cursor-pointer relative"
            >
              🔔
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
            </button>
            <button
              type="button"
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center text-sm cursor-pointer"
            >
              ⚙️
            </button>
            <button
              type="button"
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center text-sm cursor-pointer"
            >
              ❓
            </button>
            <div className="w-8 h-8 rounded-full bg-brand-ink text-white flex items-center justify-center font-bold text-xs shadow-sm">
              AD
            </div>
          </div>
        </header>

        {/* Main Content Workspace Panes */}
        <main className="p-6 md:p-8 flex-1">
          {currentTab === 'overview' && (
            <AdminOverview
              onNavigateTab={(tab) => handleTabChange(tab as AdminTab)}
            />
          )}

          {currentTab === 'ads' && <AdsManagerView />}

          {currentTab === 'kyc' && <SellerKycQueue />}

          {currentTab === 'moderation' && <ListingModerationQueue />}

          {currentTab === 'users' && <UsersManager />}

          {currentTab === 'ledger' && <LedgerView />}

          {currentTab === 'referrals' && <ReferralAdminView />}

          {currentTab === 'abuse' && <AbuseQueueView />}

          {currentTab === 'localities' && <DeliveryAreasView />}

          {currentTab === 'support' && <SupportQueueView />}
          {currentTab === 'premium' && <PremiumSettingsView />}
          {currentTab === 'audit' && <AuditLogView />}
        </main>
      </div>
    </div>
  );
}
