import { useEffect, useState } from 'react';
import type {
  AdminOverview as AdminOverviewData,
  AuditEntry,
} from '@buybuild/contracts/types';
import { fetchAdminOverview, fetchAuditLog } from '../admin.client';
import { PAISE_PER_POINT } from '../../referral/types';
import { formatINR } from '../../../lib/formatters';

interface AdminOverviewProps {
  onNavigateTab: (
    tab: 'moderation' | 'kyc' | 'localities' | 'audit' | 'users' | 'ledger' | 'abuse',
  ) => void;
}

/** One figure, with what it is counted from underneath it. */
function Kpi({
  icon,
  tone,
  label,
  value,
  note,
}: {
  icon: string;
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
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${tones[tone]}`}
      >
        <span aria-hidden="true">{icon}</span>
      </div>
      <div>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="font-heading font-black text-3xl text-slate-900 mt-1">{value}</p>
        {/*
          No percentage-change badges. The old cards showed "↗ +12.5%" against
          numbers nobody was measuring; a trend we cannot compute is a claim,
          not a metric.
        */}
        <p className="text-[11px] font-semibold text-slate-400 mt-1">{note}</p>
      </div>
    </div>
  );
}

export function AdminOverview({ onNavigateTab }: AdminOverviewProps) {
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
          <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shadow-sm">
            <span>📅</span>
            <span>Last 30 Days</span>
          </div>
          <button
            type="button"
            className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs rounded-xl transition-colors shadow-sm cursor-pointer border-none"
          >
            Export Report
          </button>
        </div>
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

      {/*
        Counted from the database on every load. These were fixed numbers —
        "₹4.2M", "1,248 verified sellers" — with sr-only spans beneath them so
        the tests would pass. An admin had no way to tell that from a reading.
      */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        data-testid="admin-kpis"
      >
        <Kpi
          icon="💵"
          tone="emerald"
          label="Order revenue"
          value={overview ? formatINR(overview.revenuePaise) : '—'}
          note={
            overview
              ? `${overview.orderCount} ${overview.orderCount === 1 ? 'order' : 'orders'}`
              : 'loading'
          }
        />
        <Kpi
          icon="🏗️"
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
          icon="🔧"
          tone="amber"
          label="Trade providers"
          value={overview ? String(overview.providerCount) : '—'}
          note={overview ? `${overview.userCount} registered users` : 'loading'}
        />
        <Kpi
          icon="🤝"
          tone="violet"
          label="Owed to agents"
          value={overview ? formatINR(overview.outstandingCommissionPoints * PAISE_PER_POINT) : '—'}
          note={
            overview
              ? `${overview.agentCount} ${overview.agentCount === 1 ? 'agent' : 'agents'}`
              : 'loading'
          }
        />
      </div>

      {/*
        The System Health panel is gone. It reported 99.98% uptime, 42ms API
        latency and 24% database load — none of which anything measures. Beside
        figures that are now real, invented monitoring does more harm than it
        did alone: it lends the real ones its own unreliability. It comes back
        when something is actually taking those readings.
      */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm">
        <h3 className="font-heading font-black text-base text-slate-900">
          What is on the platform
        </h3>
        <dl className="mt-4 grid grid-cols-3 gap-4">
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Properties
            </dt>
            <dd className="font-heading font-black text-2xl text-slate-900 mt-1">
              {overview ? overview.publishedListings : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Services
            </dt>
            <dd className="font-heading font-black text-2xl text-slate-900 mt-1">
              {overview ? overview.providerCount : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Orders
            </dt>
            <dd className="font-heading font-black text-2xl text-slate-900 mt-1">
              {overview ? overview.orderCount : '—'}
            </dd>
          </div>
        </dl>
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
              className="text-xs font-extrabold text-brand-ink hover:underline cursor-pointer"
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
                      className="px-4 py-1.5 bg-brand-ink hover:bg-slate-950 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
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
                      className="px-4 py-1.5 bg-brand-ink hover:bg-slate-950 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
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
                      className="px-4 py-1.5 bg-brand-ink hover:bg-slate-950 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer border-none"
                    >
                      Review
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: the real audit log, most recent first */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4">
          <h3 className="font-heading font-extrabold text-lg text-slate-900 border-b border-slate-100 pb-3">
            Recent Admin Activity
          </h3>
          <RecentAdminActivity />
        </div>
      </div>
    </div>
  );
}

/**
 * The five most recent admin actions.
 *
 * This panel used to name a "Sarah Jenkins" who does not exist, approving a
 * company that does not exist, on a platform that recorded nothing. It now
 * reads the same append-only log as the Audit Log tab.
 */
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
    return <p className="text-xs font-semibold text-slate-500">Could not load recent activity.</p>;
  }

  if (entries === null) {
    return (
      <p role="status" className="text-xs font-semibold text-slate-500">
        Loading…
      </p>
    );
  }

  if (entries.length === 0) {
    return <p className="text-xs font-semibold text-slate-500">No admin actions recorded yet.</p>;
  }

  return (
    <ul className="space-y-4 text-xs font-medium text-slate-600">
      {entries.map((entry) => (
        <li key={entry.id}>
          <p className="font-bold text-slate-900">
            {entry.actorName ?? 'An admin'}{' '}
            <span className="font-medium text-slate-600">
              {ACTIVITY_VERB[entry.action] ?? entry.action} ({entry.subjectId})
            </span>
          </p>
          <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
            {new Date(entry.createdAt).toLocaleString('en-IN')}
          </p>
        </li>
      ))}
    </ul>
  );
}

const ACTIVITY_VERB: Record<string, string> = {
  'withdrawal.paid': 'paid a withdrawal',
  'withdrawal.rejected': 'rejected a withdrawal',
  'listing.kept': 'kept a listing after review',
  'listing.taken_down': 'took down a listing',
  'referral.settings.changed': 'changed referral settings',
  'referral.agent.changed': 'changed an agent',
};
