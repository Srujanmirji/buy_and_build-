import { useEffect, useMemo, useState } from 'react';
import type {
  PayoutBatchHistoryItem,
  PayoutSettings,
  SellerBalance,
  StaffRole,
} from '@buybuild/contracts/types';
import {
  fetchPayoutHistory,
  fetchPayoutSettings,
  fetchSellerBalances,
  savePayoutHoldDays,
} from '../admin.api';
import { getStaffCapabilities } from '../staff-permissions';
import { PayoutsDue } from './PayoutsDue';
import { formatINR } from '@buybuild/utils/formatters';

/**
 * What the platform owes its sellers, and when it may leave.
 *
 * Separate from the Ledger tab on purpose. That one is what the platform has
 * collected from customers; this is what it holds on somebody else's behalf.
 * Adding the two together is how a business believes it is richer than it is.
 *
 * Nothing here sends money. Until Cashfree Payouts is live somebody settles up by
 * hand against these figures, then records the bank transfer here so the same
 * orders are never paid twice.
 */
export function PayoutsView({
  staffRoles = ['head_admin'],
}: {
  staffRoles?: readonly StaffRole[];
}) {
  const caps = useMemo(() => getStaffCapabilities(staffRoles), [staffRoles]);
  const [settings, setSettings] = useState<PayoutSettings | null>(null);
  const [balances, setBalances] = useState<SellerBalance[]>([]);
  /** Null while loading. */
  const [history, setHistory] = useState<PayoutBatchHistoryItem[] | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadHistory = () => {
    setHistory(null);
    setHistoryError('');
    return fetchPayoutHistory({ page: 1, limit: 25 })
      .then((page) => setHistory(page.items))
      .catch((cause: unknown) =>
        setHistoryError(cause instanceof Error ? cause.message : 'Could not load payout history.'),
      );
  };

  useEffect(() => {
    let isCurrent = true;

    Promise.all([fetchPayoutSettings(), fetchSellerBalances()])
      .then(([saved, sellers]) => {
        if (!isCurrent) return;
        setSettings(saved);
        setBalances(sellers);
        void loadHistory();
      })
      .catch((cause: unknown) => {
        if (isCurrent) {
          setError(cause instanceof Error ? cause.message : 'Could not load payouts.');
        }
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, []);

  if (isLoading) return <p className="text-sm text-on-surface-variant">Loading payouts…</p>;

  // A seller who owes money back does not lower what is owed to the others.
  const totalOwed = balances.reduce((sum, row) => sum + Math.max(0, row.owedNowPaise), 0);
  const totalHeld = balances.reduce((sum, row) => sum + row.heldPaise, 0);

  return (
    <div className="space-y-6" data-testid="payouts-view">
      <div>
        <h2 className="text-lg font-bold text-on-surface">Seller payouts</h2>
        <p className="text-sm text-on-surface-variant">
          Money collected from customers and held on a seller&apos;s behalf until the damage
          window closes.
        </p>
      </div>

      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Figure
          testId="payouts-total-payable"
          label="Payable now"
          amountPaise={totalOwed}
          note="The damage window has closed on these."
          isEmphasis
        />
        <Figure
          testId="payouts-total-held"
          label="Still held"
          amountPaise={totalHeld}
          note="Delivered, inside the window. Not yet payable."
        />
      </div>

      <HoldPeriod
        settings={settings}
        canEdit={caps.canEditPayoutSettings}
        onSaved={setSettings}
      />

      <BalancesTable balances={balances} />

      <PayoutsDue
        sellers={balances}
        onRecorded={() => {
          // What each seller is owed changed; read it again.
          fetchSellerBalances()
            .then(setBalances)
            .catch((cause: unknown) =>
              setError(cause instanceof Error ? cause.message : 'Could not reload balances.'),
            );
          void loadHistory();
        }}
      />

      {historyError !== '' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm font-bold text-rose-700">
            {historyError}
          </p>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="min-h-11 rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface"
          >
            Retry
          </button>
        </div>
      ) : history === null ? (
        <p role="status" className="text-sm text-on-surface-variant">
          Loading payout history…
        </p>
      ) : history.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No payouts have been recorded yet.</p>
      ) : (
        <PayoutHistoryTable items={history} />
      )}
    </div>
  );
}

function Figure({
  testId,
  label,
  amountPaise,
  note,
  isEmphasis = false,
}: {
  testId: string;
  label: string;
  amountPaise: number;
  note: string;
  isEmphasis?: boolean;
}) {
  return (
    <div
      data-testid={testId}
      className={`rounded-2xl border p-4 ${
        isEmphasis ? 'border-on-surface bg-surface-variant' : 'border-outline-variant'
      }`}
    >
      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">{label}</p>
      <p className="mt-1 font-heading text-2xl font-black tabular-nums text-on-surface">
        {formatINR(amountPaise)}
      </p>
      <p className="mt-1 text-xs text-on-surface-variant">{note}</p>
    </div>
  );
}

/**
 * The hold period, in days from delivery.
 *
 * Says out loud that it only affects future deliveries — otherwise somebody
 * shortening it will expect yesterday's orders to become payable, and be wrong.
 */
function HoldPeriod({
  settings,
  canEdit,
  onSaved,
}: {
  settings: PayoutSettings | null;
  canEdit: boolean;
  onSaved: (saved: PayoutSettings) => void;
}) {
  const [days, setDays] = useState(String(settings?.holdDays ?? 3));
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [savedAt, setSavedAt] = useState(false);

  const value = Number(days);
  const isValid = Number.isInteger(value) && value >= 0 && value <= 90;

  return (
    <div className="space-y-2 rounded-2xl border border-outline-variant p-4">
      <p className="text-sm font-bold text-on-surface">Hold period</p>
      <p className="text-xs text-on-surface-variant">
        Days from <strong>delivery</strong> until a seller&apos;s share may be paid out. Measured
        from delivery, not payment: on a five-day delivery a hold counted from payment would
        expire before the customer had the goods.
      </p>

      {canEdit ? (
        <div className="flex flex-wrap items-end gap-3 pt-1">
          <label className="text-xs font-bold text-on-surface-variant">
            Days
            <input
              type="number"
              min={0}
              max={90}
              value={days}
              onChange={(e) => {
                setDays(e.target.value);
                setSavedAt(false);
              }}
              className="mt-1 block w-24 rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
            />
          </label>

          <button
            type="button"
            disabled={!isValid || isSaving}
            aria-describedby={isValid ? undefined : 'hold-days-why'}
            onClick={() => {
              setIsSaving(true);
              setFailure('');
              savePayoutHoldDays(value)
                .then((saved) => {
                  onSaved(saved);
                  setSavedAt(true);
                })
                .catch((cause: unknown) =>
                  setFailure(cause instanceof Error ? cause.message : 'Could not save.'),
                )
                .finally(() => setIsSaving(false));
            }}
            className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {isSaving ? 'Saving…' : 'Save'}
          </button>
          {!isValid && (
            <p id="hold-days-why" className="text-xs font-medium text-on-surface-variant">
              Enter whole days from 0 to 90.
            </p>
          )}

          {savedAt && (
            <p role="status" className="text-xs font-bold text-emerald-700">
              Saved. Applies to deliveries from now on — anything already delivered keeps the date
              it was given.
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs font-bold text-on-surface pt-1">
          Current hold period: {settings?.holdDays ?? 3} days{' '}
          <span className="font-normal text-on-surface-variant">(Head Admin only to change)</span>
        </p>
      )}

      {value === 0 && isValid && (
        <p className="text-xs font-bold text-amber-800">
          Zero means a seller is paid the moment a delivery is recorded, with no window for the
          customer to report damage.
        </p>
      )}

      {failure !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {failure}
        </p>
      )}
    </div>
  );
}

function BalancesTable({ balances }: { balances: SellerBalance[] }) {
  if (balances.length === 0) {
    return (
      <p data-testid="payouts-empty" className="text-sm text-on-surface-variant">
        No seller has sold anything yet, so nothing is owed.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant">
      <table className="w-full text-sm">
        <caption className="p-3 text-left text-xs font-bold uppercase tracking-wide text-on-surface-variant">
          By seller
        </caption>
        <thead className="bg-surface-variant text-xs uppercase text-on-surface-variant">
          <tr>
            <th className="p-3 text-left">Seller</th>
            <th className="p-3 text-right">Awaiting delivery</th>
            <th className="p-3 text-right">Held</th>
            <th className="p-3 text-right">Paid out</th>
            <th className="p-3 text-right">Payable now</th>
          </tr>
        </thead>
        <tbody>
          {balances.map((row) => (
            <tr key={row.sellerId} className="border-t border-outline-variant">
              <td className="p-3 font-bold text-on-surface">{row.sellerName}</td>
              <td className="p-3 text-right tabular-nums text-on-surface-variant">
                {formatINR(row.awaitingDeliveryPaise)}
              </td>
              <td className="p-3 text-right tabular-nums text-on-surface-variant">
                {formatINR(row.heldPaise)}
              </td>
              <td className="p-3 text-right tabular-nums text-on-surface-variant">
                {formatINR(row.paidOutPaise)}
              </td>
              <PayableCell owedNowPaise={row.owedNowPaise} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Below zero, the seller owes money back: usually a refund after they were
 * paid, sometimes a correction made by hand. Said in words, not with a minus
 * sign that is easy to miss: it comes off their next payout, and nobody should
 * send them money until it has.
 */
function PayableCell({ owedNowPaise }: { owedNowPaise: number }) {
  if (owedNowPaise < 0) {
    return (
      <td className="p-3 text-right font-black tabular-nums text-rose-700">
        Owes {formatINR(-owedNowPaise)} back
        <span className="block text-xs font-normal">Comes off the next payout</span>
      </td>
    );
  }

  return (
    <td
      className={`p-3 text-right font-black tabular-nums ${
        owedNowPaise > 0 ? 'text-on-surface' : 'text-on-surface-variant'
      }`}
    >
      {formatINR(owedNowPaise)}
    </td>
  );
}

function PayoutHistoryTable({ items }: { items: PayoutBatchHistoryItem[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant" data-testid="payout-history-table">
      <table className="w-full text-sm">
        <caption className="p-3 text-left text-xs font-bold uppercase tracking-wide text-on-surface-variant">
          Recorded payout batches
        </caption>
        <thead className="bg-surface-variant text-xs uppercase text-on-surface-variant">
          <tr>
            <th className="p-3 text-left">Date</th>
            <th className="p-3 text-left">Seller</th>
            <th className="p-3 text-left">UTR / Reference</th>
            <th className="p-3 text-left">Orders</th>
            <th className="p-3 text-left">Recorded by</th>
            <th className="p-3 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.payoutId} className="border-t border-outline-variant">
              <td className="p-3 text-xs text-on-surface-variant whitespace-nowrap">
                {new Date(item.recordedAt).toLocaleDateString('en-IN')}
              </td>
              <td className="p-3 font-bold text-on-surface">{item.sellerName}</td>
              <td className="p-3 font-mono text-xs text-on-surface-variant">
                {item.reference ?? '—'}
              </td>
              <td className="p-3 text-xs text-on-surface-variant">
                {item.paidOrderCodes.join(', ') || '—'}
                {item.nettedOrderCodes.length > 0 && (
                  <span className="block text-[11px] text-amber-800">
                    Netted: {item.nettedOrderCodes.join(', ')}
                  </span>
                )}
              </td>
              <td className="p-3 text-xs text-on-surface-variant">
                {item.recordedByName ?? 'Admin'}
              </td>
              <td className="p-3 text-right font-black tabular-nums text-on-surface">
                {formatINR(item.amountPaise)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
