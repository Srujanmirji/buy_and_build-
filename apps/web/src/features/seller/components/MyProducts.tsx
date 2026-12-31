import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { SellerProduct, SellerProductPage } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { displayName, problemIn, toOffers } from '../listed-products';
import { fetchSellableProducts, removeSellerProducts, saveSellerOffer, saveSellerProducts } from '../seller.api';
import { pageAt, pageParam, useUrlPatch } from '../../../shared/hooks/use-url-filter';
import type { ListedProduct } from '../types';
import { asTyped, changedBoxes, savedMinimum, useUnsavedPrices, type Typed, type UnsavedPrices } from '../use-unsaved-prices';
import { GstHint } from './GstHint';
import { PICKER_PARAMS, ProductPicker } from './ProductPicker';
import { RateList } from './RateList';

const PAGE_SIZE = 50;
/** The most products the server saves at once. */
const SAVE_AT_ONCE = 500;
/** The longest search the server takes. */
const SEARCH_MAX = 120;

type Show = 'all' | 'price' | 'stock';

const messageOf = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

/**
 * The products in a seller's shop: what he charges, what he has, and more to
 * choose. He prices products we list; everything else about them is ours.
 *
 * Which list is open and what is searched for are in the URL, so "no price yet"
 * can be linked to and the back button leaves the picker.
 */
export function MyProducts() {
  const [params, setParams] = useSearchParams();
  const prices = useUnsavedPrices();
  const isSelecting = params.get('products') === 'select';
  const shown = params.get('products');
  const show: Show = shown === 'price' || shown === 'stock' ? shown : 'all';
  const go = (products: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (products === null) next.delete('products');
      else next.set('products', products);
      next.delete('products-page');
      next.delete('products-q');
      for (const key of PICKER_PARAMS) next.delete(key);
      return next;
    });

  return (
    <section className="space-y-3" aria-labelledby="my-products">
      <h2 id="my-products" className="text-lg font-bold text-on-surface">
        {isSelecting ? 'Select products to sell' : 'My products'}
      </h2>
      {isSelecting ? (
        <SelectMore onDone={(added) => go(added ? 'price' : null)} />
      ) : (
        <Shop
          key={show}
          show={show}
          prices={prices}
          onShow={(next) => {
            // Pressing the one already open changes nothing, so its search and page stay.
            if (next !== show) go(next === 'all' ? null : next);
          }}
          onSelect={() => go('select')}
        />
      )}
    </section>
  );
}

function SelectMore({ onDone }: { onDone: (added: boolean) => void }) {
  const [chosen, setChosen] = useState<ListedProduct[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setIsSaving(true);
    setError('');
    try {
      await saveSellerProducts(toOffers(chosen));
      onDone(true);
    } catch (cause) {
      setError(messageOf(cause, 'Could not add these products.'));
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-on-surface-variant">
        Open a category and tick your products. We add the photos and details; you add your price next.
      </p>
      <ProductPicker chosen={chosen} onChange={setChosen} fetchProducts={fetchSellableProducts} />
      {error !== '' && <Problem>{error}</Problem>}
      <div className="sticky bottom-16 z-10 flex gap-3 border-t border-outline-variant bg-surface py-3 md:bottom-0">
        <Button variant="outline" onClick={() => onDone(false)}>
          Cancel
        </Button>
        <Button className="flex-1" disabled={chosen.length === 0} isLoading={isSaving} onClick={() => void save()}>
          {chosen.length === 0
            ? 'Tick products to add'
            : `Add ${chosen.length} ${chosen.length === 1 ? 'product' : 'products'}`}
        </Button>
      </div>
    </div>
  );
}

function Shop({
  show,
  prices,
  onShow,
  onSelect,
}: {
  show: Show;
  prices: UnsavedPrices;
  onShow: (show: Show) => void;
  onSelect: () => void;
}) {
  const [params, patch] = useUrlPatch();
  const query = (params.get('products-q') ?? '').trim().slice(0, SEARCH_MAX);
  const [search, setSearch] = useState(query);
  // A search this box did not send came from a link or the back button, so the box shows it.
  // One it did send may arrive after more was typed, and must not undo that.
  const [sent, setSent] = useState(query);
  const [seen, setSeen] = useState(query);
  if (seen !== query) {
    setSeen(query);
    if (sent !== query) {
      setSent(query);
      setSearch(query);
    }
  }
  const page = pageAt(params, 'products-page');
  const setPage = (next: number) => patch({ 'products-page': pageParam(next) });
  const [found, setFound] = useState<SellerProductPage | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const reload = () => setAttempt((count) => count + 1);

  useEffect(() => {
    // Nothing newly typed: the page in the address stands.
    if (search.trim() === query) return;
    const timer = setTimeout(() => {
      setSent(search.trim());
      // Both at once, so a new search is asked for once, from its first page.
      patch({ 'products-q': search.trim(), 'products-page': undefined });
    }, 300);
    return () => clearTimeout(timer);
    // `params` too, so a page turned while the timer runs is not kept.
  }, [search, query, params]);

  useEffect(() => {
    let isCurrent = true;
    setError('');
    fetchSellableProducts({ mine: true, needs: show === 'all' ? undefined : show, q: query, page, limit: PAGE_SIZE })
      .then((result) => {
        if (!isCurrent) return;
        setFound(result);
        // Nothing on this page (its last product went, or an old address): show the last one with any.
        if (result.items.length === 0 && page > 1) {
          setPage(Math.max(1, Math.min(page - 1, Math.ceil(result.total / PAGE_SIZE))));
        }
      })
      .catch((cause: unknown) => {
        if (isCurrent) setError(messageOf(cause, 'Could not load your products.'));
      });
    return () => {
      isCurrent = false;
    };
  }, [show, query, page, attempt]);

  if (error !== '') {
    return (
      <div role="alert" className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
        <span>{error}</span>
        <Button variant="outline" size="sm" onClick={reload}>
          Try again
        </Button>
      </div>
    );
  }
  if (found === null) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading your products">
        {[0, 1, 2].map((key) => (
          <div key={key} className="h-16 animate-pulse rounded-xl bg-surface-container" />
        ))}
      </div>
    );
  }
  if (found.myOfferCount === 0) {
    return (
      <div data-testid="seller-products-empty" className="space-y-3 rounded-2xl border border-dashed border-outline p-6 text-center">
        <p className="text-sm text-on-surface-variant">
          Your shop is empty. Tick the products you sell from our list, then add your price.
        </p>
        <Button onClick={onSelect}>Select products</Button>
      </div>
    );
  }

  const lastPage = Math.max(1, Math.ceil(found.total / PAGE_SIZE));
  const tabs: [Show, string][] = [
    ['all', `All ${found.myOfferCount}`],
    ['price', `No price ${found.needPriceCount ?? 0}`],
    ['stock', `Out of stock ${found.outOfStockCount ?? 0}`],
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={show === id}
              onClick={() => onShow(id)}
              className={`min-h-[44px] cursor-pointer rounded-full border px-3 py-2 text-xs font-bold ${
                show === id ? 'border-on-surface bg-on-surface text-white' : 'border-outline-variant text-on-surface-variant'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Button size="sm" onClick={onSelect}>
          Select more products
        </Button>
      </div>

      <Input
        type="search"
        value={search}
        maxLength={SEARCH_MAX}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search your products"
        aria-label="Search your products"
      />

      {found.items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-outline p-4 text-sm text-on-surface-variant">
          {query !== ''
            ? `None of your products match "${query}".`
            : show === 'price'
              ? 'Every product has a price. Buyers can see them all.'
              : 'Nothing is out of stock.'}
        </p>
      ) : show === 'price' ? (
        <Unpriced key={found.items.map((item) => item.id).join()} items={found.items} prices={prices} onSaved={reload} />
      ) : (
        <ul className="divide-y divide-outline-variant rounded-2xl border border-outline-variant">
          {found.items.map((product) => (
            <ProductRow
              // What was saved is a new row, so its form starts from it.
              key={`${product.id}-${product.myPricePaise}-${product.myStockQty}-${product.myDispatchDays}-${product.myInStock}`}
              product={product}
              typed={prices.unsaved.get(product.id)?.typed ?? {}}
              onType={(typed) => prices.keep(product, typed)}
              onSaved={() => {
                prices.forget([product.id]);
                reload();
              }}
              onSwitched={reload}
            />
          ))}
        </ul>
      )}

      {found.total > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span role="status" className="text-sm font-bold text-on-surface-variant">
            Page {page} of {lastPage}
          </span>
          <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

/** Products waiting for a price, all in one list to fill in and save together, whichever page they are on. */
function Unpriced({ items, prices, onSaved }: { items: SellerProduct[]; prices: UnsavedPrices; onSaved: () => void }) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const products = items
    .filter((product) => !removed.includes(product.id))
    .map((product) => asTyped({ product, typed: prices.unsaved.get(product.id)?.typed ?? {} }));
  const priced = [...prices.unsaved.values()]
    .filter(({ product }) => product.myPricePaise == null)
    .map(asTyped)
    .filter((product) => product.priceText.trim() !== '');
  const elsewhere = priced.filter((product) => !items.some((item) => item.id === product.skuId)).length;

  // Typed in the other list, where each product has a box for it.
  const minimumOf = ({ skuId }: { skuId: string }) => prices.unsaved.get(skuId)?.typed.minimumText;

  // Off the list as it is saved, so if a later one fails he sees only what is left.
  const saved = (offers: { skuId: string }[]) => {
    const ids = offers.map((offer) => offer.skuId);
    prices.forget(ids);
    setRemoved((current) => [...current, ...ids]);
  };

  const save = async () => {
    const problem = problemIn(priced);
    if (problem) {
      setError(problem.message);
      document.getElementById(problem.fieldId)?.focus();
      return;
    }
    const tooFew = priced.find((product) => Number(minimumOf(product) ?? 1) < 1);
    if (tooFew) {
      setError(`The minimum order for ${displayName(tooFew)} is at least one. Change it in the All list.`);
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const together = toOffers(priced.filter((product) => minimumOf(product) === undefined));
      for (let from = 0; from < together.length; from += SAVE_AT_ONCE) {
        const batch = together.slice(from, from + SAVE_AT_ONCE);
        await saveSellerProducts(batch);
        saved(batch);
      }
      // Saving many at once takes no minimum order, so these go one by one.
      for (const offer of toOffers(priced.filter((product) => minimumOf(product) !== undefined))) {
        await saveSellerOffer({ ...offer, pricePaise: offer.pricePaise!, minOrderQty: Number(minimumOf(offer)) });
        saved([offer]);
      }
      onSaved();
    } catch (cause) {
      setError(messageOf(cause, 'Could not save your prices.'));
    } finally {
      setIsSaving(false);
    }
  };

  // Taking one off the list takes it out of the shop.
  const change = (next: ListedProduct[]) => {
    for (const now of next) {
      const product = items.find((item) => item.id === now.skuId);
      if (product) prices.keep(product, changedBoxes(product, now, prices.unsaved.get(product.id)?.typed));
    }
    const gone = products.filter((product) => !next.some((each) => each.skuId === product.skuId)).map((product) => product.skuId);
    if (gone.length === 0) return;
    setRemoved([...removed, ...gone]);
    removeSellerProducts(gone)
      .then(() => {
        prices.forget(gone);
        if (next.length === 0) onSaved();
      })
      .catch((cause: unknown) => {
        setRemoved(removed);
        setError(messageOf(cause, 'Could not remove that product.'));
      });
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-on-surface-variant">Buyers can&apos;t see these until you add a price.</p>
      <RateList products={products} onChange={change} />
      {error !== '' && <Problem>{error}</Problem>}
      {elsewhere > 0 && (
        <p className="text-sm text-on-surface-variant">
          Saving includes {elsewhere} typed on another page.
        </p>
      )}
      <Button className="w-full" disabled={priced.length === 0} isLoading={isSaving} onClick={() => void save()}>
        {priced.length === 0 ? 'Type a price to save' : `Save ${priced.length} ${priced.length === 1 ? 'price' : 'prices'}`}
      </Button>
    </div>
  );
}

/** One product in the shop, with its stock to switch and its terms to change. */
function ProductRow({
  product,
  typed,
  onType,
  onSaved,
  onSwitched,
}: {
  product: SellerProduct;
  typed: Typed;
  onType: (typed: Typed) => void;
  onSaved: () => void;
  onSwitched: () => void;
}) {
  const draft = asTyped({ product, typed });
  const minimum = typed.minimumText ?? savedMinimum(product);
  const setDraft = (next: ListedProduct) => onType(changedBoxes(product, next, typed));
  const [isOpen, setIsOpen] = useState(Object.keys(typed).length > 0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const name = displayName(draft);
  const isPriced = product.myPricePaise != null;
  const isInStock = product.myInStock !== false;
  const typedPaise = parseRupeesToPaise(draft.priceText);

  const run = async (work: () => Promise<void>, fallback: string, done = onSaved) => {
    setIsSaving(true);
    setError('');
    try {
      await work();
      done();
    } catch (cause) {
      setError(messageOf(cause, fallback));
      setIsSaving(false);
    }
  };

  const save = () => {
    if (typedPaise === null) {
      setError('Enter your price in rupees, like 365 or 365.50.');
      return;
    }
    const problem = problemIn([draft]);
    const least = Number(minimum);
    if (problem || !Number.isInteger(least) || least < 1) {
      setError(problem?.message ?? 'A minimum order is at least one.');
      return;
    }
    const [offer] = toOffers([draft]);
    void run(
      () => saveSellerOffer({ skuId: product.id, pricePaise: typedPaise, stockQty: offer?.stockQty, dispatchDays: offer?.dispatchDays, minOrderQty: least }),
      'Could not save your price.',
    );
  };

  // Out is a count of none; back in is "not counted" until he types a number.
  const switchStock = () =>
    void run(
      () =>
        saveSellerProducts([
          { skuId: product.id, pricePaise: product.myPricePaise ?? null, stockQty: isInStock ? 0 : null, dispatchDays: product.myDispatchDays ?? null },
        ]).then(() => undefined),
      'Could not change the stock.',
      onSwitched,
    );

  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="min-h-[44px] min-w-0 basis-full cursor-pointer text-left sm:flex-1 sm:basis-0">
          <span className="block text-sm font-bold text-on-surface">{name}</span>
          <span className="block text-xs text-on-surface-variant">
            {product.brand} ·{' '}
            {isPriced ? (
              <span className="font-bold text-on-surface">
                {formatINR(product.myPricePaise!)} per {product.unit} without GST
              </span>
            ) : (
              'No price yet, hidden from buyers'
            )}
            {product.myStockQty != null && product.myStockQty > 0 && ` · ${product.myStockQty} in stock`}
            {product.myDispatchDays != null &&
              ` · ${product.myDispatchDays === 0 ? 'same day' : `${product.myDispatchDays} ${product.myDispatchDays === 1 ? 'day' : 'days'}`}`}
          </span>
        </button>
        {isPriced && (
          <button
            type="button"
            role="switch"
            aria-checked={isInStock}
            aria-label={`${name} in stock`}
            disabled={isSaving}
            onClick={switchStock}
            className={`min-h-[44px] cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold disabled:opacity-60 ${
              isInStock ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            {isInStock ? 'In stock' : 'Out of stock'}
          </button>
        )}
        <Button variant="outline" size="sm" onClick={() => setIsOpen(!isOpen)} aria-label={`${isOpen ? 'Close' : 'Change'} ${name}`}>
          {isOpen ? 'Close' : isPriced ? 'Change' : 'Add price'}
        </Button>
      </div>

      {isOpen && (
        <div className="space-y-3 rounded-xl bg-surface-container-low p-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Box label={`Price without GST (₹) per ${product.unit}`} name={`Your price for ${name}, without GST`} mode="decimal" value={draft.priceText} onChange={(priceText) => setDraft({ ...draft, priceText: priceText.replace(/[^\d.,]/g, '') })} />
            <Box label="Stock in hand (optional)" name={`Stock of ${name}`} placeholder="Leave empty" value={draft.stockText ?? ''} onChange={(text) => setDraft({ ...draft, stockText: text.replace(/\D/g, '') })} />
            <Box label="Dispatch in days" name={`Days to dispatch ${name}`} placeholder="–" value={draft.dispatchText ?? ''} onChange={(text) => setDraft({ ...draft, dispatchText: text.replace(/\D/g, '').slice(0, 2) })} />
            <Box label="Minimum order" name={`Minimum order for ${name}`} value={minimum} onChange={(text) => onType(changedBoxes(product, draft, { minimumText: text.replace(/\D/g, '') }))} />
          </div>
          <GstHint priceText={draft.priceText} gstRateBp={product.gstRateBp} />
          <div className="flex items-center justify-between gap-3">
            <Button size="sm" isLoading={isSaving} onClick={save}>
              Save
            </Button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void run(() => removeSellerProducts([product.id]), 'Could not remove that product.')}
              className="min-h-[44px] cursor-pointer px-2 text-xs font-bold text-rose-700 hover:underline disabled:opacity-60"
            >
              Remove from my shop
            </button>
          </div>
        </div>
      )}
      {error !== '' && <Problem>{error}</Problem>}
    </li>
  );
}

function Box({
  label,
  name,
  value,
  placeholder,
  mode = 'numeric',
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  placeholder?: string;
  mode?: 'numeric' | 'decimal';
  onChange: (text: string) => void;
}) {
  return (
    <label className="text-xs font-bold text-on-surface-variant">
      {label}
      <Input value={value} placeholder={placeholder} inputMode={mode} aria-label={name} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-bold text-rose-800">
      {children}
    </p>
  );
}
