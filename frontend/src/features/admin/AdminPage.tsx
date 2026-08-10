import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { AdminOverview } from './components/AdminOverview';
import { ListingModerationQueue } from './components/ListingModerationQueue';
import { SellerKycQueue } from './components/SellerKycQueue';
import { LocalityManager } from './components/LocalityManager';
import { AuditLogView } from './components/AuditLogView';
import { UsersManager } from './components/UsersManager';
import { LedgerView } from './components/LedgerView';
import { ReferralAdminView } from './components/ReferralAdminView';
import { AbuseQueueView } from './components/AbuseQueueView';
import { AdsManagerView } from './components/AdsManagerView';
import { useAdsStore } from '../../lib/adsStore';
import {
  mockAdminMetrics,
  mockModerationQueue,
  mockKycQueue,
  mockLocalities,
  mockAuditLogs,
} from './fixtures';

type AdminTab =
  | 'overview'
  | 'kyc'
  | 'moderation'
  | 'users'
  | 'ledger'
  | 'abuse'
  | 'management'
  | 'audit'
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

  const navMenuItems = [
    { id: 'overview' as AdminTab, label: 'Dashboard', icon: '🎛️' },
    { id: 'ads' as AdminTab, label: 'Ads & Banners', icon: '📢', badge: String(activeAdsCount) },
    { id: 'kyc' as AdminTab, label: 'Seller KYC', icon: '🛡️', badge: '84' },
    { id: 'moderation' as AdminTab, label: 'Listings', icon: '📑', badge: '45' },
    { id: 'users' as AdminTab, label: 'Users', icon: '👥' },
    { id: 'ledger' as AdminTab, label: 'Ledger', icon: '💳' },
    { id: 'referrals' as AdminTab, label: 'Referrals', icon: '💰' },
    { id: 'abuse' as AdminTab, label: 'Abuse Queue', icon: '⚠️', badge: '12' },
    { id: 'localities' as AdminTab, label: 'Management', icon: '📁' },
    { id: 'audit' as AdminTab, label: 'Audit Log', icon: '📜' },
  ];

  return (
    <div className="bg-[#F8FAF9] min-h-screen flex text-slate-800" data-testid="admin-page">
      {/* Left Sidebar Operations Portal Shell */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 hidden md:flex sticky top-0 h-screen z-30">
        <div className="p-5 space-y-6">
          {/* Logo & Portal Branding */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#053A35] text-white flex items-center justify-center font-black text-lg shadow-sm">
              🏢
            </div>
            <div>
              <h1 className="font-heading font-black text-base text-[#053A35] leading-tight">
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
                      ? 'bg-[#053A35] text-white shadow-xs font-black'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#053A35]'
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
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-[#053A35] font-extrabold text-xs rounded-xl transition-colors cursor-pointer border border-slate-200 flex items-center justify-center gap-2"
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
            <span className="font-heading font-extrabold text-base text-[#053A35]">Ops Portal</span>

            {/* Global Admin Search Bar */}
            <div className="relative max-w-md w-full">
              <span className="absolute left-3 top-2.5 text-slate-400 text-xs">🔍</span>
              <input
                type="text"
                placeholder="Search listing ID, user, or report..."
                className="w-full pl-8 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#053A35]"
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
            <div className="w-8 h-8 rounded-full bg-[#053A35] text-white flex items-center justify-center font-bold text-xs shadow-xs">
              AD
            </div>
          </div>
        </header>

        {/* Main Content Workspace Panes */}
        <main className="p-6 md:p-8 flex-1">
          {currentTab === 'overview' && (
            <AdminOverview
              metrics={mockAdminMetrics}
              onNavigateTab={(tab) => handleTabChange(tab as AdminTab)}
            />
          )}

          {currentTab === 'ads' && <AdsManagerView />}

          {currentTab === 'kyc' && <SellerKycQueue submissions={mockKycQueue} />}

          {currentTab === 'moderation' && <ListingModerationQueue items={mockModerationQueue} />}

          {currentTab === 'users' && <UsersManager />}

          {currentTab === 'ledger' && <LedgerView />}

          {currentTab === 'referrals' && <ReferralAdminView />}

          {currentTab === 'abuse' && <AbuseQueueView />}

          {currentTab === 'localities' && <LocalityManager localities={mockLocalities} />}

          {currentTab === 'audit' && <AuditLogView logs={mockAuditLogs} />}
        </main>
      </div>
    </div>
  );
}
