import { useEffect, useMemo, useState } from 'react';
import type {
  AdminOverview as AdminOverviewData,
  AuditEntry,
  StaffRole,
} from '@buybuild/contracts/types';
import { fetchAdminOverview, fetchAuditLog } from '../admin.api';
import { auditActionLabel } from '../audit-labels';
import { getStaffCapabilities, type AdminTab } from '../staff-permissions';
import { PAISE_PER_POINT } from '../../../shared/types/referral';
import { formatINR } from '@buybuild/utils/formatters';
import { type MarketplaceIconName, MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';

interface AdminOverviewProps {
  onNavigateTab: (tab: AdminTab) => void;
  staffRoles?: readonly StaffRole[];
}

function Kpi({
  icon,
  tone,
  label,
  value,
  note,
}: {
  icon: MarketplaceIconName;
  tone: 'emerald' | 'sky' | 'amber' | 'violet';
  label: string;
  value: string;
  note: string;
}) {
  const tones = {
    emerald: 'bg-emerald-100 text-emerald-800',
    sky: 'bg-sky-100 text-sky-800',
    amber: 'bg-amber-100 text-amber-800',
    violet: 'bg-violet-100 text-violet-800',
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-3">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${tones[tone]}`}>
        <MarketplaceIcon name={icon} className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">{label}</p>
        <p className="font-heading font-black text-3xl text-slate-900 mt-1 tabular-nums">{value}</p>
        <p className="text-[11px] font-semibold text-slate-600 mt-1">{note}</p>
      </div>
    </div>
  );
}

export function AdminOverview({
  onNavigateTab,
  staffRoles = ['head_admin'],
}: AdminOverviewProps) {
  const isOrdering = useIsOrderingOpen();
  const caps = useMemo(() => getStaffCapabilities(staffRoles), [staffRoles]);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchAdminOverview()
      .then((found) => {
        if (!isCurrent) return;
        setOverview(found);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load the dashboard.');
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  const netRevenuePaise =
    overview?.netRevenuePaise ??
    (overview ? (overview.revenuePaise ?? 0) - (overview.refundedPaise ?? 0) : 0);

  const actionItems = useMemo(() => {
    if (!overview) return [];
    const items: {
      id: string;
      tab: AdminTab;
      label: string;
      count: number;
      detail: string;
      urgent?: boolean;
    }[] = [];

    if (caps.canViewKyc && overview.pendingKycCount > 0) {
      const sellerKyc = overview.pendingSellerKycCount ?? 0;
      const agentKyc = overview.pendingAgentKycCount ?? overview.pendingKycCount - sellerKyc;
      items.push({
        id: 'kyc',
        tab: 'kyc',
        label: 'KYC verifications',
        count: overview.pendingKycCount,
        detail: `${sellerKyc} seller · ${agentKyc} agent`,
      });
    }
    if (caps.canModerateListings && (overview.awaitingReview > 0 || (overview.pendingProjectsCount ?? 0) > 0)) {
      const totalMod = overview.awaitingReview + (overview.pendingProjectsCount ?? 0);
      items.push({
        id: 'moderation',
        tab: 'moderation',
        label: 'Listings & projects review',
        count: totalMod,
        detail: `${overview.awaitingReview} listings · ${overview.pendingProjectsCount ?? 0} projects`,
      });
    }
    if (caps.canModerateListings && (overview.openAbuseCount ?? 0) > 0) {
      items.push({
        id: 'abuse',
        tab: 'abuse',
        label: 'Abuse reports',
        count: overview.openAbuseCount ?? 0,
        detail: 'Unresolved safety reports',
        urgent: true,
      });
    }
    if (caps.canManageSupport && (overview.openSupportCount ?? 0) > 0) {
      const urgentCount = overview.urgentSupportCount ?? 0;
      items.push({
        id: 'support',
        tab: 'support',
        label: 'Support tickets',
        count: overview.openSupportCount ?? 0,
        detail: urgentCount > 0 ? `${urgentCount} urgent waiting` : 'Open tickets',
        urgent: urgentCount > 0,
      });
    }
    if (caps.canViewRevenue && (overview.openUnappliedPaymentsCount ?? 0) > 0) {
      items.push({
        id: 'unapplied',
        tab: 'unapplied',
        label: 'Payments to refund',
        count: overview.openUnappliedPaymentsCount ?? 0,
        detail: 'Unapplied Cashfree payments',
        urgent: true,
      });
    }
    if (caps.canViewRevenue && (overview.pendingWithdrawalsCount ?? 0) > 0) {
      items.push({
        id: 'referrals',
        tab: 'referrals',
        label: 'Referral withdrawals',
        count: overview.pendingWithdrawalsCount ?? 0,
        detail: 'Awaiting bank payout',
      });
    }
    // While buyers only enquire, a shop is live without a rate.
    if (isOrdering && caps.canEditCommission && (overview.sellersMissingCommissionCount ?? 0) > 0) {
      items.push({
        id: 'sellers',
        tab: 'sellers',
        label: 'Sellers missing commission %',
        count: overview.sellersMissingCommissionCount ?? 0,
        detail: 'Cannot sell until rate is set',
      });
    }
    if (
      (caps.canManageSupport || caps.canEditCatalogue || caps.canViewKyc) &&
      (overview.disputedServiceJobsCount ?? 0) > 0
    ) {
      items.push({
        id: 'services',
        tab: 'services',
        label: 'Disputed service jobs',
        count: overview.disputedServiceJobsCount ?? 0,
        detail: 'Needs resolution in Service operations',
        urgent: true,
      });
    }
    if (caps.canCheckProviders && (overview.providersToCheckCount ?? 0) > 0) {
      items.push({
        id: 'providers',
        tab: 'services',
        label: 'Service businesses to check',
        count: overview.providersToCheckCount ?? 0,
        detail: 'New, asking for review or evidence sent',
      });
    }
    return items;
  }, [overview, caps, isOrdering]);

  const sellerKycCount = overview?.pendingSellerKycCount ?? 0;

  return (
    <div className="space-y-8" data-testid="admin-overview">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Admin Dashboard - Overview
          </h2>
          <p className="text-slate-600 font-medium text-xs md:text-sm mt-1">
            Real-time platform metrics and pending action queue.
          </p>
        </div>
        {caps.canViewRevenue && (
          <button
            type="button"
            onClick={() => onNavigateTab('revenue')}
            className="self-start sm:self-auto px-4 py-2 min-h-[44px] rounded-xl bg-brand-ink text-white text-xs font-bold cursor-pointer border-none hover:opacity-90"
          >
            Open Revenue Sheets →
          </button>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          data-testid="admin-overview-error"
          className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {loadError}
        </div>
      )}

      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        data-testid="admin-kpis"
      >
        {caps.canViewRevenue && (
          <Kpi
            icon="rupee"
            tone="emerald"
            label="Order revenue (net)"
            value={overview ? formatINR(netRevenuePaise) : '—'}
            note={
              overview
                ? overview.refundedPaise && overview.refundedPaise > 0
                  ? `${formatINR(overview.revenuePaise ?? 0)} gross − ${formatINR(overview.refundedPaise)} refunded · ${overview.orderCount} orders`
                  : `${overview.orderCount} ${overview.orderCount === 1 ? 'order' : 'orders'}`
                : 'loading'
            }
          />
        )}
        <Kpi
          icon="building"
          tone="sky"
          label="Live listings"
          value={overview ? String(overview.publishedListings) : '—'}
          note={
            overview
              ? overview.awaitingReview > 0
                ? `${overview.awaitingReview} awaiting review`
                : 'all reviewed'
              : 'loading'
          }
        />
        <Kpi
          icon="tool"
          tone="amber"
          label="Trade providers"
          value={overview ? String(overview.providerCount) : '—'}
          note={overview ? `${overview.userCount} registered users` : 'loading'}
        />
        {caps.canViewRevenue && (
          <Kpi
            icon="users"
            tone="violet"
            label="Owed to agents"
            value={
              overview ? formatINR((overview.outstandingCommissionPoints ?? 0) * PAISE_PER_POINT) : '—'
            }
            note={
              overview
                ? `${overview.agentCount} ${overview.agentCount === 1 ? 'agent' : 'agents'}`
                : 'loading'
            }
          />
        )}
      </div>

      {/* Live Action Hub — shows every urgent queue this staff role owns */}
      {actionItems.length > 0 && (
        <section
          className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4"
          data-testid="needs-attention-hub"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-black text-base text-slate-900">Needs Attention</h3>
            <span className="text-xs font-bold text-slate-600">
              {actionItems.length} active {actionItems.length === 1 ? 'queue' : 'queues'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {actionItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className={`text-left p-4 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                  item.urgent
                    ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-50'
                    : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 truncate">{item.label}</p>
                  <p className="text-[11px] font-medium text-slate-600 mt-0.5 truncate">
                    {item.detail}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-black tabular-nums shrink-0 ${
                    item.urgent ? 'bg-rose-600 text-white' : 'bg-brand-ink text-white'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm">
        <h3 className="font-heading font-black text-base text-slate-900">
          What is on the platform
        </h3>
        <dl className="mt-4 grid grid-cols-3 gap-4">
          <div>
            <dt className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Properties
            </dt>
            <dd className="font-heading font-black text-2xl text-slate-900 mt-1">
              {overview ? overview.publishedListings : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Services
            </dt>
            <dd className="font-heading font-black text-2xl text-slate-900 mt-1">
              {overview ? overview.providerCount : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Orders
            </dt>
            <dd className="font-heading font-black text-2xl text-slate-900 mt-1">
              {overview ? overview.orderCount : '—'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {caps.canViewKyc && (
          <div
            className={`${
              caps.canViewAuditLog ? 'lg:col-span-8' : 'lg:col-span-12'
            } bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="font-heading font-extrabold text-lg text-slate-900">
                KYC Action Queue
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('kyc')}
                className="min-h-[44px] text-xs font-extrabold text-brand-ink hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>

            <div data-testid="kyc-summary" className="text-sm font-semibold text-slate-600">
              {overview === null ? (
                loadError ? (
                  'Could not load the queue.'
                ) : (
                  <p role="status">Loading…</p>
                )
              ) : overview.pendingKycCount === 0 ? (
                'No agent applications waiting for review.'
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-slate-700">
                    <span className="font-heading font-black text-2xl text-slate-900">
                      {overview.pendingKycCount}
                    </span>{' '}
                    {sellerKycCount > 0 ? (
                      <>
                        KYC applications waiting ({sellerKycCount} seller ·{' '}
                        {overview.pendingAgentKycCount ?? overview.pendingKycCount - sellerKycCount}{' '}
                        agent)
                      </>
                    ) : (
                      <>
                        {overview.pendingKycCount === 1
                          ? 'agent application'
                          : 'agent applications'}{' '}
                        waiting for review
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('kyc')}
                    className="min-h-11 px-4 bg-brand-ink hover:bg-slate-950 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
                  >
                    Review
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {caps.canViewAuditLog && (
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4">
            <h3 className="font-heading font-extrabold text-lg text-slate-900 border-b border-slate-100 pb-3">
              Recent Admin Activity
            </h3>
            <RecentAdminActivity />
          </div>
        )}
      </div>
    </div>
  );
}

function RecentAdminActivity() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    fetchAuditLog()
      .then((found) => isCurrent && setEntries(found.slice(0, 5)))
      .catch(() => isCurrent && setFailed(true));
    return () => {
      isCurrent = false;
    };
  }, []);

  if (failed) {
    return <p className="text-xs font-semibold text-slate-600">Could not load recent activity.</p>;
  }

  if (entries === null) {
    return (
      <p role="status" className="text-xs font-semibold text-slate-600">
        Loading…
      </p>
    );
  }

  if (entries.length === 0) {
    return <p className="text-xs font-semibold text-slate-600">No admin actions recorded yet.</p>;
  }

  return (
    <ul className="space-y-4 text-xs font-medium text-slate-600">
      {entries.map((entry) => (
        <li key={entry.id}>
          <p className="font-bold text-slate-900">
            {entry.actorName ?? 'An admin'}{' '}
            <span className="font-medium text-slate-600">
              {auditActionLabel(entry.action)} ({entry.subjectId})
            </span>
          </p>
          <p className="text-[10px] text-slate-600 font-semibold mt-0.5">
            {new Date(entry.createdAt).toLocaleString('en-IN')}
          </p>
        </li>
      ))}
    </ul>
  );
}
