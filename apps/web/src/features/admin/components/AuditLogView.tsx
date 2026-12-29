import { useEffect, useState } from 'react';
import type { AuditEntry } from '@buybuild/contracts/types';
import { fetchAuditLog } from '../admin.api';
import { AUDIT_ACTION_FILTERS, auditActionLabel } from '../audit-labels';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';

export function AuditLogView() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useUrlFilter(
    'action',
    '',
    AUDIT_ACTION_FILTERS.map((opt) => opt.prefix),
  );
  const [actorFilter, setActorFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // The name box waits for a pause in typing before asking the server.
  const [actor, setActor] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setActor(actorFilter.trim()), 300);
    return () => clearTimeout(id);
  }, [actorFilter]);

  const hasFilters = Boolean(actionFilter || actor || fromDate || toDate);

  useEffect(() => {
    let isCurrent = true;
    const request = hasFilters
      ? fetchAuditLog({
          action: actionFilter || undefined,
          actor: actor || undefined,
          from: fromDate ? `${fromDate}T00:00:00+05:30` : undefined,
          to: toDate ? `${toDate}T23:59:59+05:30` : undefined,
        })
      : fetchAuditLog();

    request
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
  }, [hasFilters, actionFilter, actor, fromDate, toDate]);

  return (
    <div className="space-y-6" data-testid="audit-log-view">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Audit log
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Every admin action that changes money, access or moderation. Entries cannot be edited or
          deleted, including by the person who made them.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-end gap-3 shadow-sm">
        <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
          Action type
          <select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) =>
              setActionFilter(e.target.value as typeof actionFilter, { preventScrollReset: true })
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {AUDIT_ACTION_FILTERS.map((opt) => (
              <option key={opt.prefix} value={opt.prefix}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1 flex-1 min-w-[180px]">
          Staff name or phone
          <input
            type="search"
            aria-label="Filter by actor"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            placeholder="e.g. Asha or +91"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          />
        </label>

        <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
          From
          <input
            type="date"
            aria-label="Audit log from date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          />
        </label>

        <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
          To
          <input
            type="date"
            aria-label="Audit log to date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          />
        </label>

        {(actionFilter || actorFilter || fromDate || toDate) && (
          <button
            type="button"
            onClick={() => {
              setActionFilter('', { preventScrollReset: true });
              setActorFilter('');
              setActor('');
              setFromDate('');
              setToDate('');
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Clear
          </button>
        )}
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
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-600">
          Loading the log…
        </p>
      )}

      {entries?.length === 0 && (
        <div className="py-16 text-center" data-testid="audit-log-empty">
          <p className="text-sm font-bold text-slate-700">
            {hasFilters ? 'No entries match this filter.' : 'Nothing recorded yet.'}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {hasFilters
              ? 'Clear it to see everything recorded.'
              : 'Settling a withdrawal, reviewing a listing or changing settings will appear here.'}
          </p>
        </div>
      )}

      {entries && entries.length > 0 && (
        <ul className="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200 px-5" data-testid="audit-log-entries">
          {entries.map((entry) => (
            <li key={entry.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  {auditActionLabel(entry.action)}
                </p>
                <p className="text-xs text-slate-600 font-semibold mt-0.5">
                  {entry.subjectType} · {entry.subjectId}
                </p>
                <p className="text-[11px] text-slate-600 font-medium mt-1">
                  {entry.actorName ?? 'Unnamed admin'} ({entry.actorPhone})
                </p>
                {entry.detail && Object.keys(entry.detail).length > 0 && (
                  <details className="mt-2">
                    <summary className="text-[11px] font-bold text-slate-600 cursor-pointer">
                      Details
                    </summary>
                    <pre className="mt-1 text-[10px] text-slate-600 bg-slate-50 rounded-lg p-2 overflow-x-auto">
                      {JSON.stringify(entry.detail, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
              <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                {new Date(entry.createdAt).toLocaleString('en-IN')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
