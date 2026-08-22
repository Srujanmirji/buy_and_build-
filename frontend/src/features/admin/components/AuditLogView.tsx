import { useEffect, useState } from 'react';
import type { AuditEntry } from '@buybuild/contracts/types';
import { fetchAuditLog } from '../admin.client';

/**
 * What admins have actually done.
 *
 * This showed invented history — "Sarah Jenkins approved KYC for BuildRight
 * Cement Co." — against a system that recorded nothing at all. Money decisions
 * were being made through this console and the answer to "who paid this out,
 * and when" was nobody knows.
 *
 * Entries are append-only in the database, enforced by a trigger. A log the
 * people it records can edit is not a log.
 */
const ACTION_LABEL: Record<string, string> = {
  'withdrawal.paid': 'Paid a withdrawal',
  'withdrawal.rejected': 'Rejected a withdrawal',
  'listing.kept': 'Kept a listing after review',
  'listing.taken_down': 'Took a listing down',
  'referral.settings.changed': 'Changed referral settings',
  'referral.agent.changed': 'Changed an agent',
};

export function AuditLogView() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchAuditLog()
      .then((found) => {
        if (!isCurrent) return;
        setEntries(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not load the audit log.');
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <div className="space-y-6" data-testid="audit-log-view">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Audit log
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Every admin action that changes money or moderation. Entries cannot be edited or
          deleted, including by the person who made them.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="audit-log-error"
          className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}
        </div>
      )}

      {!error && entries === null && (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Loading the log…
        </p>
      )}

      {entries?.length === 0 && (
        <div className="py-16 text-center" data-testid="audit-log-empty">
          <p className="text-sm font-bold text-slate-700">Nothing recorded yet.</p>
          <p className="text-xs text-slate-500 mt-1">
            Settling a withdrawal, reviewing a listing or changing referral settings will appear
            here.
          </p>
        </div>
      )}

      {entries && entries.length > 0 && (
        <ul className="divide-y divide-slate-100" data-testid="audit-log-entries">
          {entries.map((entry) => (
            <li key={entry.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  {ACTION_LABEL[entry.action] ?? entry.action}
                </p>
                <p className="text-xs text-slate-600 font-semibold mt-0.5">
                  {entry.subjectType} · {entry.subjectId}
                </p>
                <p className="text-[11px] text-slate-500 font-medium mt-1">
                  {entry.actorName ?? 'Unnamed admin'} ({entry.actorPhone})
                </p>
                {entry.detail && Object.keys(entry.detail).length > 0 && (
                  <details className="mt-2">
                    <summary className="text-[11px] font-bold text-slate-500 cursor-pointer">
                      Details
                    </summary>
                    <pre className="mt-1 text-[10px] text-slate-600 bg-slate-50 rounded-lg p-2 overflow-x-auto">
                      {JSON.stringify(entry.detail, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
              <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                {new Date(entry.createdAt).toLocaleString('en-IN')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
