import { useEffect, useState } from 'react';
import type { AdminSeller } from '@buybuild/contracts/types';
import { fetchSellers, setSellerCommission } from '../admin.client';

/**
 * Every seller, and whether each is actually trading.
 *
 * The console's job here is one number: the commission. Approving an
 * application creates the seller, and until a rate is set nothing he lists can
 * be bought — the order service refuses rather than inventing one. A seller
 * sitting quietly with no sales is usually waiting on this screen.
 */
export function SellersView() {
  const [sellers, setSellers] = useState<AdminSeller[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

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
        {/* An empty list is the true answer, and a more useful one than an
            invented backlog: nobody has been approved yet. */}
        <p className="text-sm text-on-surface-variant">
          No sellers yet. Approving a seller application in Seller KYC creates one.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="sellers-view">
      <h2 className="text-lg font-bold text-on-surface">Sellers</h2>

      <ul className="space-y-3">
        {sellers.map((seller) => (
          <SellerRow
            key={seller.id}
            seller={seller}
            onSaved={(commissionBp) =>
              setSellers((current) =>
                current.map((row) =>
                  row.id === seller.id
                    ? {
                        ...row,
                        commissionBp,
                        canSell: row.status === 'active' && row.pincodeCount > 0,
                      }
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
  onSaved,
}: {
  seller: AdminSeller;
  onSaved: (commissionBp: number) => void;
}) {
  // Percent is what an admin thinks in; basis points are what the API takes.
  const [percent, setPercent] = useState(
    seller.commissionBp === null || seller.commissionBp === undefined
      ? ''
      : String(seller.commissionBp / 100),
  );
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    const asNumber = Number(percent);
    const commissionBp = Math.round(asNumber * 100);

    // 2.5% is 250 basis points. 2.505% is not a rate anybody can bill.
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

  return (
    <li className="rounded-2xl border border-outline-variant p-4 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-on-surface">{seller.businessName}</p>
          <p className="text-xs text-on-surface-variant">
            {seller.gstin ?? 'No GSTIN on file'} · {seller.pincodeCount}{' '}
            {seller.pincodeCount === 1 ? 'pincode' : 'pincodes'} · {seller.offerCount}{' '}
            {seller.offerCount === 1 ? 'product' : 'products'} priced
          </p>
        </div>
        <TradingState seller={seller} />
      </div>

      {error !== '' && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-on-surface-variant">
          We keep
          <input
            aria-label={`Commission for ${seller.businessName}`}
            value={percent}
            onChange={(event) => setPercent(event.target.value)}
            inputMode="decimal"
            placeholder="2.5"
            className="mx-2 w-20 rounded-lg border border-outline px-2 py-1 text-sm"
          />
          % of each sale
        </label>

        <button
          type="button"
          onClick={() => void save()}
          disabled={isSaving}
          className="rounded-lg border border-outline px-3 py-1 text-xs font-bold disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Save rate'}
        </button>
      </div>
    </li>
  );
}

/**
 * Why a seller is or is not trading, in one line.
 *
 * Three different silences look identical from outside — suspended, no rate,
 * nowhere to deliver — and they need three different actions.
 */
function TradingState({ seller }: { seller: AdminSeller }) {
  if (seller.status === 'suspended') {
    return <span className="text-xs font-bold text-rose-700">Suspended</span>;
  }
  if (seller.commissionBp === null || seller.commissionBp === undefined) {
    return <span className="text-xs font-bold text-amber-800">Needs a commission rate</span>;
  }
  if (seller.pincodeCount === 0) {
    return <span className="text-xs font-bold text-amber-800">Delivers nowhere yet</span>;
  }
  return <span className="text-xs font-bold text-emerald-700">Trading</span>;
}
