import { useEffect, useState } from 'react';
import type { AdminBrand } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchAdminBrands, fetchAdminCategories, fetchAdminSubcategories } from '../admin.api';
import { fetchEveryProductCode, importProducts, setBrandOnSale } from '../bulk-products.api';
import { newProductsTemplate, planNewProducts, type NewProductsPlan } from '../new-products-sheet';
import { decodeSheet } from '../product-sheet';

const PROBLEMS_SHOWN = 20;
const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const several = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

interface SectionProps {
  onDone: () => Promise<void>;
}

/** New products from a sheet, on the site as soon as they are saved. */
export function AddProductsSheet({ onDone }: SectionProps) {
  const [plan, setPlan] = useState<NewProductsPlan | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const download = () => {
    const url = URL.createObjectURL(new Blob([newProductsTemplate()], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'new-products.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setPlan(null);
    setNotice('');
    setError('');
    if (/\.(xlsx?|xlsm|ods|numbers)$/i.test(file.name)) {
      setError('That is an Excel file. In Excel choose File, Save As, "CSV UTF-8", then upload the new file.');
      return;
    }
    setIsReading(true);
    try {
      const [text, skuCodes, brands, categories, subcategories] = await Promise.all([
        file.arrayBuffer().then(decodeSheet),
        fetchEveryProductCode(),
        fetchAdminBrands(),
        fetchAdminCategories(),
        fetchAdminSubcategories(),
      ]);
      setPlan(planNewProducts(text, { skuCodes, brandNames: brands.map((brand) => brand.name), categories, subcategories }));
    } catch (cause) {
      setError(message(cause, 'Could not check the sheet.'));
    } finally {
      setIsReading(false);
    }
  };

  const save = async () => {
    if (!plan) return;
    setSavedCount(0);
    try {
      const { added, skipped } = await importProducts(plan.products, setSavedCount);
      setNotice(
        `${several(added, 'product')} added and on the site.${
          skipped.length > 0 ? ` ${skipped.length} left out because we already have them: ${skipped.slice(0, 10).join(', ')}.` : ''
        }`,
      );
    } catch (cause) {
      setError(
        `${message(cause, 'Could not add the products.')} Then upload the sheet again: products already added are not repeated.`,
      );
    } finally {
      setPlan(null);
      setSavedCount(null);
      await onDone();
    }
  };

  return (
    <section aria-labelledby="add-products" className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5">
      <div className="space-y-2">
        <h3 id="add-products" className="font-bold text-on-surface">
          Add new products
        </h3>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-on-surface-variant">
          <li>Download the empty sheet. It has one example row; delete it.</li>
          <li>
            Fill in one row per product. Write the category as on the site: <code>Cement &gt; Ordinary Portland Cement (OPC)</code>
          </li>
          <li>
            For one product in many sizes, give each size its own row and code, the same Group, and Options like{' '}
            <code>Size: 1 inch</code>. Buyers see one product with sizes to pick.
          </li>
          <li>Save it as &quot;CSV UTF-8&quot; and upload it here. You see what will be added first.</li>
        </ol>
        <p className="text-sm font-bold text-amber-800">New products show to buyers as soon as you add them.</p>
      </div>

      <Button variant="outline" onClick={download}>
        Download the empty sheet
      </Button>
      <input
        type="file"
        accept=".csv,text/csv,.xlsx,.xls"
        aria-label="Upload the new products sheet"
        disabled={isReading || savedCount !== null}
        onChange={(event) => {
          const input = event.target;
          // Emptied once read, so the same file, corrected, can be chosen again.
          void choose(input.files?.[0]).finally(() => {
            input.value = '';
          });
        }}
        className="!mt-1.5 !-mb-2.5 block min-h-11 w-full py-2.5 text-sm"
      />

      {isReading && (
        <p role="status" className="text-sm font-bold text-on-surface-variant">
          Checking the sheet…
        </p>
      )}
      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}
      {notice !== '' && (
        <p role="status" className="text-sm font-bold text-emerald-700">
          {notice}
        </p>
      )}

      {plan && (
        <div className="space-y-3 rounded-xl border border-outline-variant p-4" data-testid="new-products-plan">
          <p className="text-sm font-bold text-on-surface">
            {plan.products.length === 0 ? 'Nothing new to add' : `${several(plan.products.length, 'new product')} to add`}
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant">
            {plan.groupCount > 0 && <li>{several(plan.groupCount, 'product')} with sizes or other options to pick</li>}
            {plan.alreadyThere > 0 && <li>{plan.alreadyThere} already in the catalogue, left as they are</li>}
            {plan.newBrands.length > 0 && (
              <li className="font-bold text-amber-800">
                {several(plan.newBrands.length, 'new brand')}: {plan.newBrands.slice(0, 15).join(', ')}
                {plan.newBrands.length > 15 ? '…' : ''}. Check the spelling.
              </li>
            )}
          </ul>
          {plan.problems.length > 0 && (
            <div className="text-sm text-rose-700">
              <p className="font-bold">{several(plan.problems.length, 'problem')}. These rows will not be added:</p>
              <ul className="list-disc pl-5">
                {plan.problems.slice(0, PROBLEMS_SHOWN).map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
              {plan.problems.length > PROBLEMS_SHOWN && <p>and {plan.problems.length - PROBLEMS_SHOWN} more.</p>}
            </div>
          )}
          {plan.products.length > 0 && (
            <Button onClick={() => void save()} isLoading={savedCount !== null} disabled={savedCount !== null}>
              {savedCount === null
                ? `Add ${several(plan.products.length, 'product')}`
                : `Added ${savedCount} of ${plan.products.length}…`}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Takes every product of one brand off the site, or puts them back. The brands
 * are read again when `productCount` changes: a sheet may have added one.
 */
export function BrandOnSale({ onDone, productCount }: SectionProps & { productCount: number }) {
  const [brands, setBrands] = useState<AdminBrand[] | null>(null);
  const [slug, setSlug] = useState('');
  const [asking, setAsking] = useState<boolean | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchAdminBrands()
      .then((found) => isCurrent && setBrands(found.filter((brand) => brand.productCount > 0)))
      .catch((cause: unknown) => isCurrent && setError(message(cause, 'Could not load the brands.')));
    return () => {
      isCurrent = false;
    };
  }, [productCount]);

  const brand = brands?.find((each) => each.slug === slug);

  const save = async (isOnSale: boolean) => {
    setIsSaving(true);
    setNotice('');
    setError('');
    try {
      const updated = await setBrandOnSale(slug, isOnSale);
      setNotice(`${several(updated, 'product')} ${isOnSale ? 'back on the site' : 'hidden from buyers'}.`);
      await onDone();
    } catch (cause) {
      setError(message(cause, 'Could not change the products.'));
    } finally {
      setIsSaving(false);
      setAsking(null);
    }
  };

  return (
    <section aria-labelledby="brand-on-sale" className="space-y-3 rounded-2xl border border-outline-variant bg-white p-5">
      <h3 id="brand-on-sale" className="font-bold text-on-surface">
        Hide or show a brand
      </h3>
      <p className="text-sm text-on-surface-variant">
        Nothing is deleted, and you can show the products again. Hiding also takes them off every seller&apos;s shop.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Brand"
          value={slug}
          disabled={brands === null || isSaving}
          onChange={(event) => {
            setSlug(event.target.value);
            setAsking(null);
            setNotice('');
          }}
          className="min-h-[44px] rounded-xl border border-outline px-3 text-sm"
        >
          <option value="">{brands === null ? 'Loading brands…' : 'Choose a brand'}</option>
          {brands?.map((each) => (
            <option key={each.slug} value={each.slug}>
              {each.name} ({each.productCount})
            </option>
          ))}
        </select>
        {brand && asking === null && (
          <>
            <Button variant="outline" onClick={() => setAsking(false)}>
              Hide from buyers
            </Button>
            <Button variant="outline" onClick={() => setAsking(true)}>
              Show to buyers
            </Button>
          </>
        )}
        {brand && asking !== null && (
          <>
            <span className="text-sm font-bold text-on-surface">
              {asking ? 'Show' : 'Hide'} all {brand.name} products?
            </span>
            <Button onClick={() => void save(asking)} isLoading={isSaving} disabled={isSaving}>
              Yes, {asking ? 'show' : 'hide'} them
            </Button>
            <Button variant="ghost" onClick={() => setAsking(null)} disabled={isSaving}>
              Cancel
            </Button>
          </>
        )}
      </div>
      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}
      {notice !== '' && (
        <p role="status" className="text-sm font-bold text-emerald-700">
          {notice}
        </p>
      )}
    </section>
  );
}
