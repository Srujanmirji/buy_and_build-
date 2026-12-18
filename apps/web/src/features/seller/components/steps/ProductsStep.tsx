import { useEffect, useState } from 'react';
import { GstHint } from '../GstHint';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerProduct } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { fetchApplicantProducts } from '../../seller.api';
import type { ListedProduct } from '../../types';

interface ProductsStepProps {
  initialProducts?: ListedProduct[];
  onNext: (products: ListedProduct[]) => void;
  onBack: () => void;
  onSaveDraft: (products: ListedProduct[]) => void;
}

const PAGE_SIZE = 20;
/** The API's own cap (SellerApplicationListing in openapi.yaml). */
const MAX_PRODUCTS = 500;

/**
 * What the applicant sells, and their price for each: chosen from our
 * catalogue only. There is no way to add a product of their own; a product we
 * don't list yet is one for our team to add.
 *
 * Prices are before GST, as every seller price is stored. A product's page
 * shows buyers each seller's price with GST, stock and dispatch time.
 */
export function ProductsStep({ initialProducts = [], onNext, onBack, onSaveDraft }: ProductsStepProps) {
  const [chosen, setChosen] = useState<ListedProduct[]>(initialProducts);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<SellerProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');

  // The search waits for a pause in typing, so each letter isn't a request.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setLoadError('');

    fetchApplicantProducts({ q: query, page, limit: PAGE_SIZE })
      .then((result) => {
        if (!isCurrent) return;
        setResults((previous) => (page === 1 ? result.items : [...previous, ...result.items]));
        setTotal(result.total);
      })
      .catch((cause: unknown) => {
        if (isCurrent) setLoadError(cause instanceof Error ? cause.message : 'Could not load the product list.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [query, page, attempt]);

  const chosenIds = new Set(chosen.map((product) => product.skuId));

  const chooseAll = (products: SellerProduct[]) => {
    const fresh = products.filter((product) => !chosenIds.has(product.id));
    if (chosen.length + fresh.length > MAX_PRODUCTS) {
      setError('That is more than 500 products. You can add more from your dashboard once approved.');
      return;
    }
    setChosen([...chosen, ...fresh.map(toListed)]);
    setError('');
  };
  const choose = (product: SellerProduct) => chooseAll([product]);

  const setField = (skuId: string, field: EditableField, text: string) =>
    setChosen(chosen.map((product) => (product.skuId === skuId ? { ...product, [field]: text } : product)));
  const remove = (skuId: string) => setChosen(chosen.filter((each) => each.skuId !== skuId));

  // A refusal names the product and puts the cursor in the box to fix, so the
  // applicant is not left at the button wondering why nothing happened.
  const refuse = (message: string, fieldId?: string) => {
    setError(message);
    if (fieldId) document.getElementById(fieldId)?.focus();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (chosen.length === 0) {
      refuse('Choose at least one product you sell.');
      return;
    }
    const unpriced = chosen.find((product) => parseRupeesToPaise(product.priceText) === null);
    if (unpriced) {
      refuse(
        `Enter your price for ${displayName(unpriced)}, in rupees, like 365 or 365.50.`,
        fieldId(unpriced, 'price'),
      );
      return;
    }
    const slow = chosen.find((product) => Number(product.dispatchText || 0) > 60);
    if (slow) {
      refuse(`Dispatch time for ${displayName(slow)} is 0 to 60 days.`, fieldId(slow, 'dispatch'));
      return;
    }
    onNext(chosen);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-products" noValidate>
      <div className="space-y-1">
        <h2 className="font-heading text-xl font-extrabold text-slate-900">What do you sell?</h2>
        <p className="text-sm text-slate-600">
          Pick from the products we list, and give your price for each without GST (shops often quote with GST, so take it off first), with your stock and
          how many days you take to dispatch. Buyers near you see your price (with GST), stock and
          dispatch time next to other sellers&apos;, cheapest first. Your phone number stays hidden until
          they send an enquiry. You can change all of it later.
        </p>
      </div>

      <section aria-labelledby="chosen-heading" className="space-y-2">
        <h3 id="chosen-heading" className="text-xs font-bold text-slate-800">
          Your products ({chosen.length})
        </h3>
        {chosen.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
            Nothing yet. Search below and press Add on each product you sell.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {groupChosen(chosen).map((block) =>
              block.kind === 'single' ? (
                <li key={block.product.skuId} className="flex flex-wrap items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase text-slate-500">{block.product.brand}</p>
                    <p className="text-sm font-bold text-slate-900">{block.product.optionLabel ?? block.product.name}</p>
                  </div>
                  <PriceInput product={block.product} onChange={setField} showLabel />
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <span>Stock</span>
                    <StockInput product={block.product} onChange={setField} />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <span>Dispatch</span>
                    <DispatchInput product={block.product} onChange={setField} />
                    <span>days</span>
                  </label>
                  <RemoveButton product={block.product} onRemove={remove} />
                </li>
              ) : (
                <li key={block.name} className="p-3" data-testid="chosen-group">
                  <p className="text-xs font-bold uppercase text-slate-500">{block.options[0]?.brand}</p>
                  <p className="text-sm font-bold text-slate-900">
                    {block.name}{' '}
                    <span className="text-xs font-semibold text-slate-500">· {block.options.length} options</span>
                  </p>
                  {/* One row per option, GoBuildMart's way: a table reads faster than
                      a card per size once there are eight or ten of them. */}
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[440px] text-xs">
                      <thead>
                        <tr className="text-left font-bold text-slate-500">
                          <th scope="col" className="py-1 pr-2">Option</th>
                          <th scope="col" className="py-1 pr-2">Price without GST (₹) per {block.options[0]?.unit}</th>
                          <th scope="col" className="py-1 pr-2">Stock</th>
                          <th scope="col" className="py-1 pr-2">Dispatch (days)</th>
                          <th scope="col" className="py-1">
                            <span className="sr-only">Remove</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {block.options.map((product) => (
                          <tr key={product.skuId}>
                            <th scope="row" className="py-1.5 pr-2 text-left font-bold text-slate-900">
                              {product.optionText}
                            </th>
                            <td className="py-1.5 pr-2">
                              <PriceInput product={product} onChange={setField} />
                            </td>
                            <td className="py-1.5 pr-2">
                              <StockInput product={product} onChange={setField} />
                            </td>
                            <td className="py-1.5 pr-2">
                              <DispatchInput product={product} onChange={setField} />
                            </td>
                            <td className="py-1.5 text-right">
                              <RemoveButton product={product} onRemove={remove} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      <section aria-labelledby="catalogue-heading" className="space-y-3">
        <h3 id="catalogue-heading" className="text-xs font-bold text-slate-800">
          Our catalogue
        </h3>
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, brand or code: cement, UltraTech, TMT…"
          aria-label="Search our catalogue"
        />

        {loadError ? (
          <div role="alert" className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs font-bold"
              onClick={() => setAttempt((count) => count + 1)}
            >
              Try again
            </Button>
          </div>
        ) : null}

        {isLoading && results.length === 0 ? (
          <div className="space-y-2" aria-label="Loading products" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : null}

        {!isLoading && !loadError && results.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
            {query
              ? `Nothing in our catalogue matches "${query}". If you sell it, tell our team so we can list it.`
              : 'Our catalogue is empty right now.'}
          </p>
        ) : null}

        {results.length > 0 ? (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {groupResults(results).map((entry) =>
              entry.kind === 'single' ? (
                <li key={entry.product.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase text-slate-500">
                      {entry.product.brand}
                      {entry.product.categoryName ? ` · ${entry.product.categoryName}` : ''}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{entry.product.name}</p>
                    <p className="text-xs text-slate-500">Sold per {entry.product.unit}</p>
                  </div>
                  <AddButton product={entry.product} isChosen={chosenIds.has(entry.product.id)} onAdd={choose} />
                </li>
              ) : (
                <li key={entry.groupId} className="space-y-2 p-3" data-testid="catalogue-group">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase text-slate-500">
                        {entry.options[0]?.brand}
                        {entry.options[0]?.categoryName ? ` · ${entry.options[0].categoryName}` : ''}
                      </p>
                      <p className="text-sm font-bold text-slate-900">{entry.name}</p>
                      <p className="text-xs text-slate-500">
                        {entry.options.length} options · choose the ones you stock
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={entry.options.every((option) => chosenIds.has(option.id))}
                      onClick={() => chooseAll(entry.options)}
                      className="text-xs font-bold"
                      aria-label={`Add every option of ${entry.name}`}
                    >
                      Add all
                    </Button>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {entry.options.map((option) => {
                      const isChosen = chosenIds.has(option.id);
                      const values = optionValuesText(option);
                      return (
                        <li key={option.id}>
                          <button
                            type="button"
                            disabled={isChosen}
                            onClick={() => choose(option)}
                            aria-label={isChosen ? `${entry.name} ${values} added` : `Add ${entry.name} ${values}`}
                            className="rounded-full border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800 hover:border-amber-500 disabled:border-emerald-300 disabled:bg-emerald-50 disabled:text-emerald-800"
                          >
                            {isChosen ? `✓ ${values}` : `+ ${values}`}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ),
            )}
          </ul>
        ) : null}

        {results.length > 0 && results.length < total ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => setPage(page + 1)}
            className="w-full text-xs font-bold"
          >
            {isLoading ? 'Loading…' : `Show more (${total - results.length} left)`}
          </Button>
        ) : null}
      </section>

      {/* By the button that was pressed, where the applicant is looking. */}
      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-bold text-rose-800">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="text-xs font-bold">
          Back
        </Button>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSaveDraft(chosen)}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
          >
            Save &amp; Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}

const optionValuesText = (product: SellerProduct) =>
  (product.optionNames ?? []).map((name) => product.optionValues?.[name] ?? '?').join(' / ');

/** What the applicant has chosen, with the option's label when it is one. */
function toListed(product: SellerProduct): ListedProduct {
  const isOption = Boolean(product.groupName) && (product.optionNames ?? []).length > 0;
  return {
    skuId: product.id,
    name: product.name,
    brand: product.brand,
    unit: product.unit,
    gstRateBp: product.gstRateBp,
    priceText: '',
    stockText: '',
    dispatchText: '',
    ...(isOption
      ? {
          optionLabel: `${product.groupName} · ${optionValuesText(product)}`,
          groupName: product.groupName ?? undefined,
          optionText: optionValuesText(product),
        }
      : {}),
  };
}

const displayName = (product: ListedProduct) => product.optionLabel ?? product.name;

type EditableField = 'priceText' | 'stockText' | 'dispatchText';
type FieldChange = (skuId: string, field: EditableField, text: string) => void;

const fieldId = (product: ListedProduct, field: 'price' | 'dispatch') => `listed-${field}-${product.skuId}`;

type ChosenBlock = { kind: 'single'; product: ListedProduct } | { kind: 'group'; name: string; options: ListedProduct[] };

/**
 * The chosen products, an option of a product with options listed under that
 * product with its other options, wherever in the list they were added.
 */
function groupChosen(products: ListedProduct[]): ChosenBlock[] {
  const blocks: ChosenBlock[] = [];
  const groups = new Map<string, ListedProduct[]>();
  for (const product of products) {
    if (!product.groupName || !product.optionText) {
      blocks.push({ kind: 'single', product });
      continue;
    }
    const options = groups.get(product.groupName);
    if (options) {
      options.push(product);
      continue;
    }
    const fresh = [product];
    groups.set(product.groupName, fresh);
    blocks.push({ kind: 'group', name: product.groupName, options: fresh });
  }
  return blocks;
}

function PriceInput({ product, onChange, showLabel = false }: { product: ListedProduct; onChange: FieldChange; showLabel?: boolean }) {
  const input = (
    <Input
      id={fieldId(product, 'price')}
      value={product.priceText}
      inputMode="decimal"
      aria-label={`Your price for ${displayName(product)}, per ${product.unit}, without GST`}
      placeholder="0"
      className={showLabel ? 'w-28' : 'w-24'}
      onChange={(event) => onChange(product.skuId, 'priceText', event.target.value.replace(/[^\d.,]/g, ''))}
    />
  );
  if (!showLabel)
    return (
      <>
        {input}
        <GstHint priceText={product.priceText} gstRateBp={product.gstRateBp} />
      </>
    );
  return (
    <label className="block text-xs font-bold text-slate-700">
      <span className="flex items-center gap-2">
        <span>Price without GST (₹) per {product.unit}</span>
        {input}
      </span>
      <GstHint priceText={product.priceText} gstRateBp={product.gstRateBp} />
    </label>
  );
}

function StockInput({ product, onChange }: { product: ListedProduct; onChange: FieldChange }) {
  return (
    <Input
      value={product.stockText ?? ''}
      inputMode="numeric"
      aria-label={`Stock of ${displayName(product)}, in ${product.unit}`}
      placeholder="—"
      className="w-20"
      onChange={(event) => onChange(product.skuId, 'stockText', event.target.value.replace(/\D/g, ''))}
    />
  );
}

function DispatchInput({ product, onChange }: { product: ListedProduct; onChange: FieldChange }) {
  return (
    <Input
      id={fieldId(product, 'dispatch')}
      value={product.dispatchText ?? ''}
      inputMode="numeric"
      aria-label={`Days to dispatch ${displayName(product)}`}
      placeholder="—"
      className="w-14"
      onChange={(event) =>
        onChange(product.skuId, 'dispatchText', event.target.value.replace(/\D/g, '').slice(0, 2))
      }
    />
  );
}

function RemoveButton({ product, onRemove }: { product: ListedProduct; onRemove: (skuId: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onRemove(product.skuId)}
      className="text-xs font-bold text-rose-700 hover:underline"
      aria-label={`Remove ${displayName(product)}`}
    >
      Remove
    </button>
  );
}

type ResultEntry =
  | { kind: 'single'; product: SellerProduct }
  | { kind: 'group'; groupId: string; name: string; options: SellerProduct[] };

/**
 * The options of one product shown together under its name, GoBuildMart's
 * way: one card, and the sizes or grades to tick. The server sorts a
 * product's options side by side, so grouping neighbours is enough.
 */
function groupResults(products: SellerProduct[]): ResultEntry[] {
  const entries: ResultEntry[] = [];
  for (const product of products) {
    const last = entries[entries.length - 1];
    if (product.groupId && product.groupName && (product.optionNames ?? []).length > 0) {
      if (last?.kind === 'group' && last.groupId === product.groupId) {
        last.options.push(product);
      } else {
        entries.push({ kind: 'group', groupId: product.groupId, name: product.groupName, options: [product] });
      }
    } else {
      entries.push({ kind: 'single', product });
    }
  }
  return entries;
}

function AddButton({
  product,
  isChosen,
  onAdd,
}: {
  product: SellerProduct;
  isChosen: boolean;
  onAdd: (product: SellerProduct) => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isChosen}
      onClick={() => onAdd(product)}
      className="text-xs font-bold"
      aria-label={isChosen ? `${product.name} added` : `Add ${product.name}`}
    >
      {isChosen ? 'Added' : 'Add'}
    </Button>
  );
}
