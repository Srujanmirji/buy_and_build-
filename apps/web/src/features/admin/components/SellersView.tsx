import { useEffect, useMemo, useState } from 'react';
import type { AdminSeller, StaffRole } from '@buybuild/contracts/types';
import { fetchSellers, setSellerCommission, setSellerStatus } from '../admin.api';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';
import { formatPhone } from '@buybuild/utils/formatters';
import { getStaffCapabilities } from '../staff-permissions';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';

const SELLER_FILTERS = ['all', 'trading', 'needs_commission', 'suspended'] as const;

type Trading = Pick<AdminSeller, 'status' | 'commissionBp' | 'pincodeCount'>;

/** A rate is needed only while buyers can order; until then a shop is live without one. */
const needsRate = (seller: Trading, isOrdering: boolean) => isOrdering && (seller.commissionBp ?? null) === null;
/** The same rule as the server's `canSell`. */
const isLive = (seller: Trading, isOrdering: boolean) =>
  seller.status === 'active' && seller.pincodeCount > 0 && !needsRate(seller, isOrdering);

/** Shops with buyers waiting first, the longest wait at the top; the rest stay newest first. */
const byLongestWait = (a: AdminSeller, b: AdminSeller) =>
  Date.parse(a.oldestNewEnquiryAt ?? '9999-12-31') - Date.parse(b.oldestNewEnquiryAt ?? '9999-12-31');

export function SellersView({
  staffRoles = ['head_admin'],
}: {
  staffRoles?: readonly StaffRole[];
}) {
  const caps = useMemo(() => getStaffCapabilities(staffRoles), [staffRoles]);
  const isOrdering = useIsOrderingOpen();
  const [sellers, setSellers] = useState<AdminSeller[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useUrlFilter('sellers', 'all', SELLER_FILTERS);

  useEffect(() => {
    let isCurrent = true;

    fetchSellers()
      .then((rows) => isCurrent && setSellers(rows))
      .catch((cause: unknown) => {
        if (isCurrent) setError(cause instanceof Error ? cause.message : 'Could not load sellers.');
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, []);

  const visibleSellers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sellers.filter((s) => {
      if (q && !s.businessName.toLowerCase().includes(q) && !(s.gstin ?? '').toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'suspended') return s.status === 'suspended';
      if (filter === 'needs_commission') return needsRate(s, isOrdering);
      if (filter === 'trading') return isLive(s, isOrdering);
      return true;
    }).sort(byLongestWait);
  }, [sellers, search, filter, isOrdering]);

  if (isLoading) return <p className="text-sm text-on-surface-variant">Loading sellers…</p>;

  if (error !== '') {
    return (
      <p role="alert" className="text-sm font-bold text-rose-700">
        {error}
      </p>
    );
  }

  if (sellers.length === 0) {
    return (
      <div data-testid="sellers-empty" className="space-y-2">
        <h2 className="text-lg font-bold text-on-surface">Sellers</h2>
        <p className="text-sm text-on-surface-variant">
          No sellers yet. Approving a seller application in KYC creates one.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="sellers-view">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-on-surface">Sellers</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search seller or GSTIN"
            aria-label="Search sellers"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
          />
          {(
            [
              ['all', 'All'],
              ['trading', 'Live'],
              ['needs_commission', 'Missing rate'],
              ['suspended', 'On hold'],
            ] as const
          ).filter(([id]) => isOrdering || id !== 'needs_commission').map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id, { preventScrollReset: true })}
              className={`min-h-11 min-w-11 px-3 py-1 rounded-full text-xs font-bold cursor-pointer border ${
                filter === id
                  ? 'bg-brand-ink text-white border-brand-ink'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="space-y-3">
        {visibleSellers.map((seller) => (
          <SellerRow
            key={seller.id}
            seller={seller}
            canEditCommission={caps.canEditCommission}
            canSuspendSeller={caps.canSuspendSeller}
            onSaved={(commissionBp) =>
              setSellers((current) =>
                current.map((row) =>
                  row.id === seller.id
                    ? { ...row, commissionBp, canSell: isLive({ ...row, commissionBp }, isOrdering) }
                    : row,
                ),
              )
            }
            onStatusChanged={(status) =>
              setSellers((current) =>
                current.map((row) =>
                  row.id === seller.id
                    ? { ...row, status, canSell: isLive({ ...row, status }, isOrdering) }
                    : row,
                ),
              )
            }
          />
        ))}
      </ul>
    </div>
  );
}

function SellerRow({
  seller,
  canEditCommission,
  canSuspendSeller,
  onSaved,
  onStatusChanged,
}: {
  seller: AdminSeller;
  canEditCommission: boolean;
  canSuspendSeller: boolean;
  onSaved: (commissionBp: number) => void;
  onStatusChanged: (status: 'active' | 'suspended') => void;
}) {
  const isOrdering = useIsOrderingOpen();
  const [percent, setPercent] = useState(
    seller.commissionBp === null || seller.commissionBp === undefined
      ? ''
      : String(seller.commissionBp / 100),
  );
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [showStatusForm, setShowStatusForm] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const save = async () => {
    const asNumber = Number(percent);
    const commissionBp = Math.round(asNumber * 100);

    if (percent.trim() === '' || !Number.isFinite(asNumber) || asNumber < 0 || asNumber > 100) {
      setError('A commission is between 0% and 100%.');
      return;
    }
    if (Math.abs(asNumber * 100 - commissionBp) > 1e-9) {
      setError('Two decimal places at most — 2.5% is fine, 2.505% is not.');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      await setSellerCommission(seller.id, commissionBp);
      onSaved(commissionBp);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the commission rate.');
    } finally {
      setIsSaving(false);
    }
  };

  const nextStatus: 'active' | 'suspended' = seller.status === 'active' ? 'suspended' : 'active';

  const submitStatusChange = async () => {
    const trimmed = statusReason.trim();
    if (trimmed.length < 3) {
      setError('Please enter a reason (at least 3 characters).');
      return;
    }
    setIsUpdatingStatus(true);
    setError('');
    try {
      await setSellerStatus(seller.id, { status: nextStatus, reason: trimmed });
      onStatusChanged(nextStatus);
      setShowStatusForm(false);
      setStatusReason('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update seller status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <li className="rounded-2xl border border-outline-variant p-4 space-y-2 bg-white">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-on-surface">{seller.businessName}</p>
          <p className="text-xs text-on-surface-variant">
            {seller.gstin ?? 'No GSTIN on file'} · {seller.pincodeCount}{' '}
            {seller.pincodeCount === 1 ? 'pincode' : 'pincodes'} · {seller.offerCount}{' '}
            {seller.offerCount === 1 ? 'product' : 'products'} priced
          </p>
          {seller.newEnquiryCount > 0 && seller.oldestNewEnquiryAt && (
            <p className="text-xs font-bold text-amber-800">
              {seller.newEnquiryCount} buyer {seller.newEnquiryCount === 1 ? 'enquiry' : 'enquiries'} waiting, oldest
              from{' '}
              {new Date(seller.oldestNewEnquiryAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          )}
          {seller.ownerPhone && (
            <a
              href={`tel:${seller.ownerPhone}`}
              aria-label={`Call ${seller.businessName} on ${formatPhone(seller.ownerPhone)}`}
              className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline"
            >
              {formatPhone(seller.ownerPhone)}
            </a>
          )}
        </div>
        <div className="flex items-center gap-3">
          <TradingState seller={seller} />
          {canSuspendSeller && (
            <button
              type="button"
              onClick={() => {
                setShowStatusForm((v) => !v);
                setStatusReason('');
              }}
              className={`min-h-11 rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                seller.status === 'active'
                  ? 'border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100'
                  : 'border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
              }`}
            >
              {seller.status === 'active' ? 'Suspend' : 'Reactivate'}
            </button>
          )}
        </div>
      </div>

      {error !== '' && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {error}
        </p>
      )}

      {canEditCommission ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-on-surface-variant">
            We keep
            <input
              aria-label={`Commission for ${seller.businessName}`}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
              inputMode="decimal"
              placeholder="2.5"
              className="mx-2 w-20 rounded-lg border border-outline px-2 py-1 text-sm text-on-surface"
            />
            % of each sale
          </label>

          <button
            type="button"
            onClick={() => void save()}
            disabled={isSaving}
            className="min-h-11 rounded-lg border border-outline px-3 py-1 text-xs font-bold disabled:opacity-60"
          >
            {isSaving ? 'Saving…' : 'Save rate'}
          </button>
        </div>
      ) : (
        <p className="text-xs text-on-surface-variant">
          Commission rate:{' '}
          <strong className="text-on-surface">
            {seller.commissionBp === null || seller.commissionBp === undefined
              ? 'Not set'
              : `${seller.commissionBp / 100}%`}
          </strong>{' '}
          <span className="text-[11px] text-slate-400">(Head Admin only)</span>
        </p>
      )}

      {!isOrdering && (
        <p className="text-xs text-on-surface-variant">Only needed for online orders, which are not open yet.</p>
      )}

      {showStatusForm && canSuspendSeller && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <label className="block text-xs font-bold text-slate-700">
            Reason to {nextStatus === 'suspended' ? 'suspend' : 'reactivate'} {seller.businessName}
            <input
              type="text"
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder={
                nextStatus === 'suspended'
                  ? 'e.g. Repeated late deliveries and customer complaints'
                  : 'e.g. Issue resolved and stock verified'
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-on-surface"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowStatusForm(false)}
              className="min-h-11 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitStatusChange()}
              disabled={isUpdatingStatus}
              className="min-h-11 rounded-lg bg-brand-ink px-3 py-1 text-xs font-bold text-white border-none cursor-pointer disabled:opacity-50"
            >
              {isUpdatingStatus ? 'Saving…' : `Confirm ${nextStatus === 'suspended' ? 'suspend' : 'reactivate'}`}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function TradingState({ seller }: { seller: AdminSeller }) {
  const isOrdering = useIsOrderingOpen();
  if (seller.status === 'suspended') {
    return <span className="text-xs font-bold text-rose-700">Suspended</span>;
  }
  if (needsRate(seller, isOrdering)) {
    return <span className="text-xs font-bold text-amber-800">Needs a commission rate</span>;
  }
  if (seller.pincodeCount === 0) {
    return <span className="text-xs font-bold text-amber-800">Delivers nowhere yet</span>;
  }
  return <span className="text-xs font-bold text-emerald-700">{isOrdering ? 'Trading' : 'Live'}</span>;
}
