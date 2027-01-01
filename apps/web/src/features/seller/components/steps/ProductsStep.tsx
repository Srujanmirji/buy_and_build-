import { useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { useIsOrderingOpen } from '../../../../shared/hooks/use-materials-ordering';
import { problemIn } from '../../listed-products';
import { fetchApplicantProducts } from '../../seller.api';
import type { ListedProduct } from '../../types';
import { ProductPicker } from '../ProductPicker';
import { RateList } from '../RateList';

interface ProductsStepProps {
  initialProducts?: ListedProduct[];
  onNext: (products: ListedProduct[]) => void;
  onBack: () => void;
  onSaveDraft: (products: ListedProduct[]) => void;
}

/**
 * What the applicant sells, in two short screens: tick the products, then give
 * a price, stock and dispatch time for each. Prices may wait: a product without
 * one goes into his shop on approval, hidden from buyers until he prices it.
 *
 * Prices are before GST, as every seller price is stored.
 */
export function ProductsStep({ initialProducts = [], onNext, onBack, onSaveDraft }: ProductsStepProps) {
  const isOrdering = useIsOrderingOpen();
  const [chosen, setChosen] = useState<ListedProduct[]>(initialProducts);
  const [isPricing, setIsPricing] = useState(initialProducts.length > 0);
  const [error, setError] = useState('');

  const change = (products: ListedProduct[]) => {
    setChosen(products);
    setError('');
    if (products.length === 0) setIsPricing(false);
  };

  // A refusal puts the cursor in the box to fix, so the applicant is not left
  // at the button wondering why nothing happened.
  const refuse = (problem: { message: string; fieldId: string }) => {
    setError(problem.message);
    document.getElementById(problem.fieldId)?.focus();
  };

  const finish = ({ pricesLater }: { pricesLater: boolean }) => {
    const problem = problemIn(chosen);
    if (problem) {
      refuse(problem);
      return;
    }
    const unpriced = chosen.filter((product) => product.priceText.trim() === '');
    if (unpriced.length > 0 && !pricesLater) {
      refuse({
        message: `${unpriced.length} ${unpriced.length === 1 ? 'product has' : 'products have'} no price yet. Add it now, or press "I'll add prices later".`,
        fieldId: `listed-price-${unpriced[0]!.skuId}`,
      });
      return;
    }
    onNext(chosen);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPricing) {
      finish({ pricesLater: false });
      return;
    }
    if (chosen.length === 0) {
      setError('Choose at least one product you sell.');
      return;
    }
    setError('');
    setIsPricing(true);
  };

  return (
    <form onSubmit={submit} className="space-y-6" data-testid="step-products" noValidate>
      <div className="space-y-1">
        <h2 className="font-heading text-xl font-extrabold text-slate-900">
          {isPricing ? 'Your prices and stock' : 'Choose what you sell'}
        </h2>
        <p className="text-sm text-slate-600">
          {isPricing
            ? // The website shows buyers a dispatch time only where they can order.
              `Buyers near you see your price with GST${isOrdering ? ', your stock and your dispatch time' : ' and your stock'}. You can change them any day.`
            : 'Open a category and tick your products. We add the photos and details, so there is nothing to write.'}
        </p>
      </div>

      {isPricing ? (
        <>
          <Button variant="outline" size="sm" onClick={() => setIsPricing(false)}>
            Select more products
          </Button>
          <RateList products={chosen} onChange={change} />
        </>
      ) : (
        <ProductPicker chosen={chosen} onChange={change} fetchProducts={fetchApplicantProducts} />
      )}

      {/* By the button that was pressed, where the applicant is looking. */}
      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-bold text-rose-800">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
        <Button variant="outline" size="sm" onClick={isPricing ? () => setIsPricing(false) : onBack} className="text-xs font-bold">
          Back
        </Button>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" size="sm" onClick={() => onSaveDraft(chosen)} className="text-xs font-bold">
            Save Draft
          </Button>
          {isPricing && chosen.some((product) => product.priceText.trim() === '') && (
            <Button variant="outline" size="sm" onClick={() => finish({ pricesLater: true })} className="text-xs font-bold">
              I&apos;ll add prices later
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
          >
            {isPricing
              ? 'Save & Continue →'
              : chosen.length === 0
                ? 'Continue'
                : `Continue with ${chosen.length} ${chosen.length === 1 ? 'product' : 'products'}`}
          </Button>
        </div>
      </div>
    </form>
  );
}
