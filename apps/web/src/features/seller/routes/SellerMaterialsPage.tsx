import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { SellerProductQuery } from '../seller.api';
import type { SellerProduct, SellerWorkspace } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { GstHint } from '../components/GstHint';
import { useSession } from '../../../shared/stores/session.store';
import {
  fetchSellableProducts,
  fetchSellerWorkspace,
  saveSellerDelivery,
  saveSellerOffer,
  saveSellerPincodes,
} from '../seller.api';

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
const PAGE_SIZE = 50;

export function SellerMaterialsPage() {
  const isOrdering = useMaterialsOrdering();
  const session = useSession();
  const [workspace, setWorkspace] = useState<SellerWorkspace | null>(null);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [myOfferCount, setMyOfferCount] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // What is being asked for. Six hundred products is not a list anybody reads;
  // it is a thing you search.
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState<SellerProductQuery>({ page: 1, limit: PAGE_SIZE });

  const narrow = useCallback((change: Partial<SellerProductQuery>) => {
    setQuery((current) => ({ ...current, ...change, page: change.page ?? 1 }));
  }, []);

  useEffect(() => {
    document.title = 'Your materials — Buy N Build';
  }, []);

  useEffect(() => {
    if (!session) {
      setIsLoading(false);
      return;
    }

    let isCurrent = true;

    Promise.all([fetchSellerWorkspace(), fetchSellableProducts(query)])
      .then(([seller, catalogue]) => {
        if (!isCurrent) return;
        setWorkspace(seller);
        setProducts(catalogue.items);
        setTotal(catalogue.total);
        setMyOfferCount(catalogue.myOfferCount);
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
  }, [session, query]);

  // Typing filters on the server, so it waits for a pause rather than firing a
  // request per keystroke.
  useEffect(() => {
    const id = setTimeout(() => narrow({ q: search }), 300);
    return () => clearTimeout(id);
  }, [search, narrow]);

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
            <Link to="/seller/enquiries" className="text-sm font-bold text-primary underline">
              Enquiries →
            </Link>
            {isOrdering && (
              <Link to="/seller/orders" className="text-sm font-bold text-primary underline">
                Your orders →
              </Link>
            )}
          </span>
        </div>
        <ReadinessNotice workspace={workspace} isOrdering={isOrdering} />
      </header>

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

      <Prices
        workspace={workspace}
        products={products}
        total={total}
        myOfferCount={myOfferCount}
        search={search}
        onSearch={setSearch}
        query={query}
        onNarrow={narrow}
        onSaved={(next) => setWorkspace(next)}
      />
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
        className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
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
              className="ml-2 w-24 rounded-lg border border-outline px-2 py-1 text-sm"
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
              className="ml-2 w-24 rounded-lg border border-outline px-2 py-1 text-sm"
            />
          </label>
        </div>
      )}

      <button
        type="button"
        onClick={() => void save()}
        disabled={isSaving}
        className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
      >
        {isSaving ? 'Saving…' : 'Save delivery charge'}
      </button>
    </section>
  );
}

function Prices({
  workspace,
  products,
  total,
  myOfferCount,
  search,
  onSearch,
  query,
  onNarrow,
  onSaved,
}: {
  workspace: SellerWorkspace;
  products: SellerProduct[];
  total: number;
  myOfferCount: number;
  search: string;
  onSearch: (value: string) => void;
  query: SellerProductQuery;
  onNarrow: (change: Partial<SellerProductQuery>) => void;
  onSaved: (next: SellerWorkspace) => void;
}) {
  const priced = useMemo(
    () => new Map(workspace.offers.map((offer) => [offer.skuId, offer])),
    [workspace.offers],
  );

  const page = query.page ?? 1;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = (page - 1) * PAGE_SIZE + 1;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-on-surface">What you charge</h2>
      <p className="text-sm text-on-surface-variant">
        You price products we already list; you do not add your own. GST is set on the product, not
        by you, so every seller of a product charges the same rate.
      </p>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-outline-variant p-4">
        <label className="min-w-[200px] flex-1 text-xs font-bold text-on-surface-variant">
          Find a product
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Name, brand or code"
            className="mt-1 w-full rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
          />
        </label>

        <button
          type="button"
          onClick={() => onNarrow({ mine: !query.mine })}
          aria-pressed={query.mine === true}
          className={`rounded-full border px-3 py-2 text-xs font-bold ${
            query.mine
              ? 'border-on-surface bg-on-surface text-white'
              : 'border-outline-variant text-on-surface-variant'
          }`}
        >
          Only what I sell · {myOfferCount}
        </button>
      </div>

      <ul className="divide-y divide-outline-variant">
        {products.map((product) => (
          <ProductRow
            key={product.id}
            product={product}
            offer={priced.get(product.id) ?? null}
            onSaved={(offer) =>
              onSaved({
                ...workspace,
                offers: [...workspace.offers.filter((o) => o.skuId !== product.id), offer],
              })
            }
          />
        ))}
      </ul>

      {products.length === 0 && (
        <p data-testid="seller-products-empty" className="text-sm text-on-surface-variant">
          Nothing matches that. Clear the search to see the rest of the catalogue.
        </p>
      )}

      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p role="status" data-testid="seller-paging" className="text-sm text-on-surface-variant">
            {first}–{first + products.length - 1} of {total}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onNarrow({ page: page - 1 })}
              className="rounded-xl border border-outline-variant px-3 py-2 text-sm font-bold text-on-surface disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm font-bold text-on-surface-variant">
              Page {page} of {lastPage}
            </span>
            <button
              type="button"
              disabled={page >= lastPage}
              onClick={() => onNarrow({ page: page + 1 })}
              className="rounded-xl border border-outline-variant px-3 py-2 text-sm font-bold text-on-surface disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function ProductRow({
  product,
  offer,
  onSaved,
}: {
  product: SellerProduct;
  offer: SellerWorkspace['offers'][number] | null;
  onSaved: (offer: SellerWorkspace['offers'][number]) => void;
}) {
  const [price, setPrice] = useState(offer === null ? '' : String(offer.pricePaise / 100));
  const [minOrderQty, setMinOrderQty] = useState(String(offer?.minOrderQty ?? 1));
  /**
   * How many he has, as a string so "blank" survives.
   *
   * Blank is a real answer, not a missing one — it means he does not count, and
   * `0` would say the opposite. Storing a number here would collapse the two.
   */
  const [stockQty, setStockQty] = useState(
    product.myStockQty == null ? '' : String(product.myStockQty),
  );
  /** Days to send it out, as typed; blank means not said. */
  const [dispatchDays, setDispatchDays] = useState(
    product.myDispatchDays == null ? '' : String(product.myDispatchDays),
  );
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const label = optionLabel(product);

  const save = async () => {
    const pricePaise = toPaise(price);
    if (pricePaise === null) {
      setError('Enter a price in rupees.');
      return;
    }

    const minimum = Number(minOrderQty);
    if (!Number.isInteger(minimum) || minimum < 1) {
      setError('A minimum order is at least one.');
      return;
    }

    // Blank means "I do not count", which the server stores as null. A zero
    // typed on purpose means sold out, and the two must not be confused.
    const stock = stockQty.trim() === '' ? null : Number(stockQty);
    if (stock !== null && (!Number.isInteger(stock) || stock < 0)) {
      setError('Stock is a whole number of units, or leave it blank.');
      return;
    }

    const dispatch = dispatchDays.trim() === '' ? null : Number(dispatchDays);
    if (dispatch !== null && (!Number.isInteger(dispatch) || dispatch > 60)) {
      setError('Dispatch time is 0 to 60 days, 0 for the same day.');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      await saveSellerOffer({
        skuId: product.id,
        pricePaise,
        minOrderQty: minimum,
        stockQty: stock,
        dispatchDays: dispatch,
      });
      onSaved({
        offerId: offer?.offerId ?? product.id,
        skuId: product.id,
        skuCode: product.skuCode,
        name: product.name,
        brand: product.brand,
        unit: product.unit,
        gstRateBp: product.gstRateBp,
        pricePaise,
        mrpPaise: null,
        // Counting to zero is out of stock, whatever else is on the form.
        inStock: stock === null ? true : stock > 0,
        stockQty: stock,
        minOrderQty: minimum,
        dispatchDays: dispatch,
        isActive: true,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your price.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <li className="py-4 space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          {label && (
            <p className="text-xs font-bold text-on-surface-variant" data-testid="option-label">
              {label.group} · <span className="text-on-surface">{label.values}</span>
            </p>
          )}
          <p className="text-sm font-bold text-on-surface">
            {product.name}
            {/* Six hundred rows, and the useful question is "which of these am
                I already selling". Saying it on the row answers it without a
                filter. */}
            {product.myOfferId != null && (
              <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-800">
                You sell this
              </span>
            )}
          </p>
          <p className="text-xs text-on-surface-variant">
            {product.brand} · per {product.unit} · {product.gstRateBp / 100}% GST
          </p>
        </div>
        {offer !== null && (
          <p className="text-sm font-bold text-on-surface">
            {formatINR(offer.pricePaise)}
            <span className="text-xs font-medium text-on-surface-variant"> now</span>
            <span className="block text-xs font-medium text-on-surface-variant">
              {product.myStockQty == null
                ? 'Not counted'
                : product.myStockQty === 0
                  ? 'Sold out'
                  : `${product.myStockQty} ${product.unit} left`}
            </span>
            {product.myDispatchDays != null && (
              <span className="block text-xs font-medium text-on-surface-variant">
                {dispatchLabel(product.myDispatchDays)}
              </span>
            )}
          </p>
        )}
      </div>

      {error !== '' && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-on-surface-variant">
          Price without GST (₹)
          <input
            aria-label={`Your price for ${product.name}, without GST`}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            inputMode="decimal"
            className="ml-2 w-28 rounded-lg border border-outline px-2 py-1 text-sm"
          />
          <GstHint priceText={price} gstRateBp={product.gstRateBp} />
        </label>

        <label className="text-xs text-on-surface-variant">
          Stock
          <input
            aria-label={`Units in stock for ${product.name}`}
            placeholder="—"
            value={stockQty}
            onChange={(event) => setStockQty(event.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            className="ml-2 w-20 rounded-lg border border-outline px-2 py-1 text-sm"
          />
        </label>

        <label className="text-xs text-on-surface-variant">
          Dispatch in
          <input
            aria-label={`Days to dispatch ${product.name}`}
            placeholder="—"
            value={dispatchDays}
            onChange={(event) => setDispatchDays(event.target.value.replace(/\D/g, '').slice(0, 2))}
            inputMode="numeric"
            className="ml-2 w-14 rounded-lg border border-outline px-2 py-1 text-sm"
          />
          <span className="ml-1">days</span>
        </label>

        <label className="text-xs text-on-surface-variant">
          Minimum
          <input
            aria-label={`Minimum order for ${product.name}`}
            value={minOrderQty}
            onChange={(event) => setMinOrderQty(event.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            className="ml-2 w-20 rounded-lg border border-outline px-2 py-1 text-sm"
          />
        </label>

        <button
          type="button"
          onClick={() => void save()}
          disabled={isSaving}
          className="rounded-lg border border-outline px-3 py-1 text-xs font-bold disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : offer === null ? 'Sell this' : 'Update'}
        </button>
      </div>
    </li>
  );
}

/**
 * "JSW Neosteel TMT · 8 mm / Fe 550D" for an option of a product with
 * options, so a seller pricing seven sizes can tell them apart at a glance.
 * Null for a product with no options.
 */
function optionLabel(product: SellerProduct) {
  const names = product.optionNames ?? [];
  if (!product.groupName || names.length === 0) return null;
  return {
    group: product.groupName,
    values: names.map((name) => product.optionValues?.[name] ?? '?').join(' / '),
  };
}

function dispatchLabel(days: number) {
  if (days === 0) return 'Dispatch same day';
  return `Dispatch in ${days} ${days === 1 ? 'day' : 'days'}`;
}

// Route module: the framework renders the default export for this path.
export default SellerMaterialsPage;
