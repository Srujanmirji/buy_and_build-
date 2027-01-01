import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { SellerWorkspace } from '@buybuild/contracts/types';
import { useHasOrders } from '../../../shared/hooks/use-has-orders';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { useSession } from '../../../shared/stores/session.store';
import { MyProducts } from '../components/MyProducts';
import { fetchSellerWorkspace, hasSoldBefore, saveSellerDelivery, saveSellerPincodes } from '../seller.api';

/** Rupees typed by a person into the integer paise the API takes. */
function toPaise(text: string): number | null {
  const cleaned = text.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const paise = Math.round(Number(cleaned) * 100);
  return paise > 0 ? paise : null;
}

/**
 * A seller's own shop: where he delivers, and what he charges.
 *
 * Two things decide whether anything he lists can be bought at all — a
 * commission rate, which only an admin can set, and at least one pincode,
 * which only he can. Both are said plainly at the top rather than left to be
 * inferred from an empty catalogue.
 */
export function SellerMaterialsPage() {
  const isOrdering = useMaterialsOrdering();
  const session = useSession();
  const [workspace, setWorkspace] = useState<SellerWorkspace | null>(null);
  const hasOrders = useHasOrders(hasSoldBefore, isOrdering, workspace !== null);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    document.title = 'Your materials — Buy N Build';
  }, []);

  useEffect(() => {
    if (!session) {
      setIsLoading(false);
      return;
    }

    let isCurrent = true;

    fetchSellerWorkspace()
      .then((seller) => {
        if (!isCurrent) return;
        setWorkspace(seller);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLoadError(error instanceof Error ? error.message : 'Could not load your account.');
        }
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, [session]);

  if (!session) {
    return <p className="p-8 text-sm text-on-surface-variant">Sign in to manage what you sell.</p>;
  }
  if (isLoading) {
    return <p className="p-8 text-sm text-on-surface-variant">Loading your account…</p>;
  }
  if (loadError !== '' || workspace === null) {
    return (
      <div role="alert" className="m-8 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold">
        {loadError || 'Could not load your account.'}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8">
      <header className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-on-surface">{workspace.businessName}</h1>
          <span className="flex flex-wrap gap-4">
            <Link to="/seller/enquiries" className="inline-flex min-h-[44px] items-center text-sm font-bold text-primary underline">
              Enquiries →
            </Link>
            {(isOrdering || hasOrders) && (
              <Link to="/seller/orders" className="inline-flex min-h-[44px] items-center text-sm font-bold text-primary underline">
                Your orders →
              </Link>
            )}
          </span>
        </div>
        <ReadinessNotice workspace={workspace} isOrdering={isOrdering} />
      </header>

      <MyProducts />

      <DeliveryAreas
        pincodes={workspace.pincodes}
        onSaved={(pincodes) => setWorkspace({ ...workspace, pincodes })}
      />

      {isOrdering && (
        <DeliveryCharge
          deliveryFeePaise={workspace.deliveryFeePaise ?? null}
          freeAbovePaise={workspace.freeAbovePaise ?? null}
          onSaved={(terms) => setWorkspace({ ...workspace, ...terms })}
        />
      )}

    </div>
  );
}

/**
 * Whether anything listed here can actually be bought.
 *
 * A seller with goods nobody can buy sees a broken site rather than a missing
 * setting, unless somebody tells him which of the two it is.
 */
function ReadinessNotice({ workspace, isOrdering }: { workspace: SellerWorkspace; isOrdering: boolean }) {
  if (workspace.status === 'suspended') {
    return (
      <p role="status" data-testid="seller-notice" className="text-sm font-bold text-rose-700">
        This account is suspended. Nothing you list is on sale.
      </p>
    );
  }

  // While buyers send enquiries instead of ordering, nothing is sold through
  // us, so there is no commission to set. Buyers still need a pincode match.
  if (!isOrdering) {
    if (workspace.pincodes.length > 0) return null;
    return (
      <p role="status" data-testid="seller-notice" className="text-sm font-bold text-amber-800">
        Buyers can't see your prices until you add the pincodes you deliver to.
      </p>
    );
  }

  const missing: string[] = [];
  if (workspace.commissionBp === null || workspace.commissionBp === undefined) {
    missing.push('we have not set your commission rate yet');
  }
  if (workspace.pincodes.length === 0) {
    missing.push('you have not said where you deliver');
  }

  if (missing.length === 0) {
    return (
      <p className="text-sm text-on-surface-variant">
        On sale to buyers in {workspace.pincodes.length}{' '}
        {workspace.pincodes.length === 1 ? 'pincode' : 'pincodes'}. We keep{' '}
        {(workspace.commissionBp ?? 0) / 100}% of each sale.
      </p>
    );
  }

  return (
    <p role="status" data-testid="seller-notice" className="text-sm font-bold text-amber-800">
      Nothing you list is on sale yet, because {missing.join(' and ')}.
    </p>
  );
}

function DeliveryAreas({
  pincodes,
  onSaved,
}: {
  pincodes: string[];
  onSaved: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState(pincodes.join(', '));
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    // Typed by hand, so commas, spaces and newlines all mean the same thing.
    const parsed = draft.split(/[\s,]+/).filter((value) => value !== '');
    const bad = parsed.find((value) => !/^[1-9][0-9]{5}$/.test(value));

    if (bad !== undefined) {
      setError(`${bad} is not a pincode.`);
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      onSaved(await saveSellerPincodes(parsed));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your delivery areas.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-on-surface">Where you deliver</h2>
      <p className="text-sm text-on-surface-variant">
        Buyers see your prices only if you deliver to their pincode. Several sellers can serve the
        same one.
      </p>

      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <textarea
        aria-label="Pincodes you deliver to"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        rows={3}
        placeholder="580020, 580029, 580031"
        className="w-full rounded-xl border border-outline p-3 text-sm"
      />

      <button
        type="button"
        onClick={() => void save()}
        disabled={isSaving}
        className="min-h-[44px] rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
      >
        {isSaving ? 'Saving…' : 'Save delivery areas'}
      </button>
    </section>
  );
}

/**
 * What this seller charges to deliver.
 *
 * Three states, not two: ours, free, or his own charge. "Free" and "ours" look
 * the same in a single empty box, and reading one as the other bills ₹250 to a
 * customer who was promised free delivery — so they are separate choices.
 */
function DeliveryCharge({
  deliveryFeePaise,
  freeAbovePaise,
  onSaved,
}: {
  deliveryFeePaise: number | null;
  freeAbovePaise: number | null;
  onSaved: (terms: { deliveryFeePaise: number | null; freeAbovePaise: number | null }) => void;
}) {
  type Mode = 'platform' | 'free' | 'own';
  const [mode, setMode] = useState<Mode>(
    deliveryFeePaise === null ? 'platform' : deliveryFeePaise === 0 ? 'free' : 'own',
  );
  const [fee, setFee] = useState(
    deliveryFeePaise === null || deliveryFeePaise === 0 ? '' : String(deliveryFeePaise / 100),
  );
  const [freeAbove, setFreeAbove] = useState(
    freeAbovePaise === null ? '' : String(freeAbovePaise / 100),
  );
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    let terms: { deliveryFeePaise: number | null; freeAbovePaise: number | null };

    if (mode === 'platform') {
      terms = { deliveryFeePaise: null, freeAbovePaise: null };
    } else if (mode === 'free') {
      // Zero, not null. Null would hand this seller's customers our charge.
      terms = { deliveryFeePaise: 0, freeAbovePaise: null };
    } else {
      const paise = toPaise(fee);
      if (paise === null) {
        setError('Enter your delivery charge in rupees.');
        return;
      }

      const above = freeAbove.trim() === '' ? null : toPaise(freeAbove);
      if (freeAbove.trim() !== '' && above === null) {
        setError('Enter the order value above which you deliver free, or leave it empty.');
        return;
      }

      terms = { deliveryFeePaise: paise, freeAbovePaise: above };
    }

    setIsSaving(true);
    setError('');
    try {
      await saveSellerDelivery(terms);
      onSaved(terms);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your delivery charge.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-on-surface">What you charge to deliver</h2>

      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="sr-only">Delivery charge</legend>

        {(
          [
            ['platform', 'Use our standard delivery charge'],
            ['free', 'I deliver free'],
            ['own', 'I charge my own'],
          ] as [Mode, string][]
        ).map(([id, label]) => (
          <label key={id} className="flex items-center gap-2 text-sm text-on-surface">
            <input
              type="radio"
              name="delivery-mode"
              value={id}
              checked={mode === id}
              onChange={() => setMode(id)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      {mode === 'own' && (
        <div className="flex flex-wrap items-center gap-3 pl-6">
          <label className="text-xs text-on-surface-variant">
            Charge ₹
            <input
              aria-label="Your delivery charge"
              value={fee}
              onChange={(event) => setFee(event.target.value)}
              inputMode="decimal"
              className="ml-2 w-24 rounded-lg border border-outline px-2 py-1 text-sm text-on-surface"
            />
          </label>
          <label className="text-xs text-on-surface-variant">
            Free above ₹
            <input
              aria-label="Free delivery above"
              value={freeAbove}
              onChange={(event) => setFreeAbove(event.target.value)}
              inputMode="decimal"
              placeholder="optional"
              className="ml-2 w-24 rounded-lg border border-outline px-2 py-1 text-sm text-on-surface"
            />
          </label>
        </div>
      )}

      <button
        type="button"
        onClick={() => void save()}
        disabled={isSaving}
        className="min-h-11 rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
      >
        {isSaving ? 'Saving…' : 'Save delivery charge'}
      </button>
    </section>
  );
}

// Route module: the framework renders the default export for this path.
export default SellerMaterialsPage;
