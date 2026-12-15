import { useEffect, useState } from 'react';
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
 * Prices are before GST, as every seller price is stored. Buyers never see
 * them exactly, only the range across sellers near them.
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

  const choose = (product: SellerProduct) => {
    if (chosen.length >= MAX_PRODUCTS) {
      setError('That is more than 500 products. You can add more from your dashboard once approved.');
      return;
    }
    setChosen([
      ...chosen,
      { skuId: product.id, name: product.name, brand: product.brand, unit: product.unit, priceText: '' },
    ]);
    setError('');
  };

  const setPrice = (skuId: string, priceText: string) =>
    setChosen(chosen.map((product) => (product.skuId === skuId ? { ...product, priceText } : product)));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (chosen.length === 0) {
      setError('Choose at least one product you sell.');
      return;
    }
    const unpriced = chosen.find((product) => parseRupeesToPaise(product.priceText) === null);
    if (unpriced) {
      setError(`Enter your price for ${unpriced.name}, in rupees, like 365 or 365.50.`);
      return;
    }
    onNext(chosen);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-products" noValidate>
      <div className="space-y-1">
        <h2 className="font-heading text-xl font-extrabold text-slate-900">What do you sell?</h2>
        <p className="text-sm text-slate-600">
          Pick from the products we list, and give your price for each, before GST. Buyers see a price
          range across the sellers near them, never your exact price. You can change prices and add
          products later.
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
            {chosen.map((product) => (
              <li key={product.skuId} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase text-slate-500">{product.brand}</p>
                  <p className="text-sm font-bold text-slate-900">{product.name}</p>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <span>₹</span>
                  <Input
                    value={product.priceText}
                    inputMode="decimal"
                    aria-label={`Your price for ${product.name}, per ${product.unit}, before GST`}
                    placeholder="0"
                    className="w-28"
                    onChange={(event) => setPrice(product.skuId, event.target.value.replace(/[^\d.,]/g, ''))}
                  />
                  <span>per {product.unit} + GST</span>
                </label>
                <button
                  type="button"
                  onClick={() => setChosen(chosen.filter((each) => each.skuId !== product.skuId))}
                  className="text-xs font-bold text-rose-700 hover:underline"
                  aria-label={`Remove ${product.name}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {error ? (
          <p role="alert" className="text-xs font-bold text-rose-700">
            {error}
          </p>
        ) : null}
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
            {results.map((product) => {
              const isChosen = chosenIds.has(product.id);
              return (
                <li key={product.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase text-slate-500">
                      {product.brand}
                      {product.categoryName ? ` · ${product.categoryName}` : ''}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{product.name}</p>
                    <p className="text-xs text-slate-500">Sold per {product.unit}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isChosen}
                    onClick={() => choose(product)}
                    className="text-xs font-bold"
                    aria-label={isChosen ? `${product.name} added` : `Add ${product.name}`}
                  >
                    {isChosen ? 'Added' : 'Add'}
                  </Button>
                </li>
              );
            })}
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
