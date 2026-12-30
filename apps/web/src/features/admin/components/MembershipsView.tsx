import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { AdminMembershipList } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { fetchAdminMemberships } from '../admin.api';

/**
 * Who holds a membership, from which store, and how it stands. Read-only:
 * support uses it to answer "I paid but I am not a member". Filters live in
 * the address so a lookup can be shared with a colleague.
 */
type Row = AdminMembershipList['rows'][number];
type Gateway = Row['gateway'];
type Status = Row['status'];

const STORE: Record<Gateway, string> = { cashfree: 'Cashfree (web)', play: 'Google Play', apple: 'App Store' };
const STATE: Record<Status, string> = {
  pending: 'Checkout not finished',
  active: 'Active',
  on_hold: 'On hold',
  cancelled: 'Cancelled',
  expired: 'Expired',
};
const PLAN: Record<Row['plan'], string> = { viewer: 'Viewer', owner: 'Owner' };
const FILTERS = ['gateway', 'plan', 'status', 'q'] as const;

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export function MembershipsView() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const gateway = params.get('gateway') ?? '';
  const plan = params.get('plan') ?? '';
  const status = params.get('status') ?? '';
  // A name or number: kept with the history entry, not in the address.
  const typed = (location.state as { q?: string } | null)?.q;
  const q = typed ?? params.get('q') ?? '';

  const [list, setList] = useState<AdminMembershipList | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setList(null);
    setError('');
    fetchAdminMemberships({ gateway, plan, status, q })
      .then((found) => isCurrent && setList(found))
      .catch(
        (cause: unknown) =>
          isCurrent && setError(cause instanceof Error ? cause.message : 'Could not load memberships.'),
      );
    return () => {
      isCurrent = false;
    };
  }, [gateway, plan, status, q, attempt]);

  const setFilter = (key: (typeof FILTERS)[number], value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('q');
        if (key !== 'q') {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true, state: { q: key === 'q' ? value : q } },
    );

  const hasFilter = Boolean(gateway || plan || status || q);
  const clear = () =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const key of FILTERS) next.delete(key);
      return next;
    });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-black text-xl text-brand-ink">Memberships</h2>
        <p className="text-sm text-slate-600 mt-1">
          Every membership with the store that bills it. Read-only; the store itself is the place to
          refund or cancel.
        </p>
      </div>

      {list && <Totals counts={list.counts} />}

      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => event.preventDefault()}>
        <Select label="Store" value={gateway} onChange={(v) => setFilter('gateway', v)} options={STORE} />
        <Select label="Plan" value={plan} onChange={(v) => setFilter('plan', v)} options={PLAN} />
        <Select label="State" value={status} onChange={(v) => setFilter('status', v)} options={STATE} />
        <label className="text-xs font-bold text-slate-700 flex flex-col gap-1">
          Name or phone
          <input
            type="search"
            defaultValue={q}
            key={q}
            onBlur={(event) => event.target.value !== q && setFilter('q', event.target.value.trim())}
            onKeyDown={(event) => {
              if (event.key === 'Enter') setFilter('q', event.currentTarget.value.trim());
            }}
            className="min-h-11 px-3 rounded-xl border border-slate-300 text-sm font-normal"
          />
        </label>
        {hasFilter && (
          <Button variant="outline" onClick={clear}>
            Clear filters
          </Button>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold flex flex-wrap items-center justify-between gap-3"
        >
          {error}
          <Button variant="outline" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      )}

      {list === null && !error && <LoadingRows />}

      {list?.rows.length === 0 && (
        <p className="py-16 text-center text-sm font-bold text-slate-800">
          {hasFilter ? 'No membership matches these filters.' : 'Nobody holds a membership yet.'}
        </p>
      )}

      {list && list.rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm text-left">
            <caption className="sr-only">Memberships, newest first</caption>
            <thead className="text-xs uppercase text-slate-600 bg-slate-50">
              <tr>
                {['Member', 'Plan', 'Store', 'State', 'Paid through', 'Price'].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3 font-bold">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <th scope="row" className="px-4 py-3 font-bold text-slate-900">
                    {row.fullName ?? 'No name yet'}
                    <span className="block font-normal text-slate-600">{row.phone}</span>
                  </th>
                  <td className="px-4 py-3">{PLAN[row.plan]}</td>
                  <td className="px-4 py-3">{STORE[row.gateway]}</td>
                  <td className="px-4 py-3">
                    {STATE[row.status]}
                    {row.cancelRequestedAt && row.status !== 'cancelled' && (
                      <span className="block text-slate-600">Cancel asked {day(row.cancelRequestedAt)}</span>
                    )}
                    <span className="block text-slate-600">
                      {row.isEntitled ? 'A member now' : 'Not a member now'}
                    </span>
                  </td>
                  <td className="px-4 py-3">{day(row.currentPeriodEnd)}</td>
                  <td className="px-4 py-3">{formatINR(row.pricePaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Totals({ counts }: { counts: AdminMembershipList['counts'] }) {
  const stores = (Object.keys(STORE) as Gateway[]).map((store) => ({
    store,
    active: counts.filter((c) => c.gateway === store && c.status === 'active').reduce((n, c) => n + c.count, 0),
    other: counts.filter((c) => c.gateway === store && c.status !== 'active').reduce((n, c) => n + c.count, 0),
  }));
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {stores.map(({ store, active, other }) => (
        <div key={store} className="rounded-2xl border border-slate-200 bg-white p-4">
          <dt className="text-xs font-bold text-slate-600">{STORE[store]}</dt>
          <dd className="text-2xl font-black text-brand-ink">{active} active</dd>
          <dd className="text-xs text-slate-600">{other} cancelled, on hold or expired</dd>
        </div>
      ))}
    </dl>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
}) {
  return (
    <label className="text-xs font-bold text-slate-700 flex flex-col gap-1">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 px-3 rounded-xl border border-slate-300 text-sm font-normal bg-white"
      >
        <option value="">All</option>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function LoadingRows() {
  return (
    <div role="status">
      <span className="sr-only">Loading memberships…</span>
      <ul className="space-y-3" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <li
            key={index}
            className="h-14 rounded-2xl bg-slate-100 animate-pulse motion-reduce:animate-none"
          />
        ))}
      </ul>
    </div>
  );
}
