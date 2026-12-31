import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProductDetailsRow } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { refusalOf } from '../../../shared/lib/file-refusal';
import { fetchProductDetails, saveProductDetails, uploadProductPhoto } from '../bulk-products.api';
import { AddProductsSheet, BrandOnSale } from './AddProductsSheet';
import { decodeSheet, makeSheet, photoTarget, planSheet, type PhotoTarget, type SheetPlan } from '../product-sheet';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
/** Enough to see what is wrong without a page of six hundred lines. */
const PROBLEMS_SHOWN = 20;

const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const several = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * Filling in the catalogue in one go: photos named by product code, and a
 * sheet of descriptions and codes done in Excel. One product at a time is the
 * Products tab; six hundred that way is a job nobody finishes.
 */
export function BulkProductsView() {
  const [products, setProducts] = useState<ProductDetailsRow[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setProducts(await fetchProductDetails());
    } catch (cause) {
      setError(message(cause, 'Could not load the products.'));
    }
  }, []);
  useEffect(() => void load(), [load]);

  return (
    <div className="space-y-6" data-testid="bulk-products-view">
      <div>
        <h2 className="text-lg font-bold text-on-surface">Photos &amp; details</h2>
        <p className="text-sm text-on-surface-variant">
          Fill in many products at once. Sellers never do this: what you add here shows for every seller of the product.
        </p>
      </div>

      {error !== '' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800"
        >
          {error}
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}
      {products === null && error === '' && (
        <div role="status" aria-label="Loading the products" className="space-y-3">
          <div className="h-20 animate-pulse rounded-2xl bg-surface-container" />
          <div className="h-48 animate-pulse rounded-2xl bg-surface-container" />
        </div>
      )}
      {products?.length === 0 && (
        <p className="rounded-xl border border-dashed border-outline p-6 text-sm text-on-surface-variant">
          There are no products on sale yet. Add them below.
        </p>
      )}
      {products !== null && products.length > 0 && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Figure label="Products on sale" value={products.length} />
            <Figure label="Without a photo" value={products.filter((product) => product.photoCount === 0).length} />
            <Figure label="Without a description" value={products.filter((product) => product.description === '').length} />
            <Figure label="Without an HSN code" value={products.filter((product) => product.hsnCode === null).length} />
          </dl>
          <PhotoUpload products={products} onDone={load} />
          <SheetUpload products={products} onDone={load} />
        </>
      )}
      {products !== null && (
        <>
          <AddProductsSheet onDone={load} />
          <BrandOnSale onDone={load} productCount={products.length} />
        </>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-outline-variant bg-white p-4">
      <dt className="text-xs font-bold text-on-surface-variant">{label}</dt>
      <dd className="text-2xl font-extrabold text-on-surface">{value}</dd>
    </div>
  );
}

interface UploadProps {
  products: ProductDetailsRow[];
  onDone: () => Promise<void>;
}

interface Photo {
  key: string;
  file: File;
  target: PhotoTarget | null;
  /** `refused` cannot be sent at all; `failed` can be tried again. */
  state: 'waiting' | 'sending' | 'done' | 'failed' | 'refused';
  problem: string;
}

const STATE_LABEL: Record<Photo['state'], string> = {
  waiting: 'Ready',
  sending: 'Uploading…',
  done: 'Added',
  failed: 'Not added',
  refused: 'Not added',
};

function refusal(file: File): string {
  if (!PHOTO_TYPES.includes(file.type)) return 'Not a JPEG, PNG or WebP. iPhone photos: save them as JPEG first.';
  if (file.size > MAX_PHOTO_BYTES) return 'Over 8 MB. Make it smaller first.';
  return '';
}

function PhotoUpload({ products, onDone }: UploadProps) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  /** Photos dealt with out of those being sent, while they go up. */
  const [sent, setSent] = useState<{ done: number; total: number } | null>(null);
  const isSending = sent !== null;
  const [isCancelled, setIsCancelled] = useState(false);
  const sending = useRef<AbortController | null>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  // The cancel button goes away when pressed, so focus moves to what happened.
  useEffect(() => {
    if (isCancelled) statusRef.current?.focus();
  }, [isCancelled]);
  const byCode = useMemo(() => new Map(products.map((product) => [product.skuCode, product])), [products]);
  const codes = useMemo(() => new Set(byCode.keys()), [byCode]);

  const choose = (files: FileList | null) => {
    setIsCancelled(false);
    setPhotos(
      Array.from(files ?? [], (file, index) => {
        const problem = refusal(file);
        return {
          key: `${index}-${file.name}`,
          file,
          target: photoTarget(file.name, codes),
          state: problem === '' ? 'waiting' : 'refused',
          problem,
        };
      }),
    );
  };

  const change = (key: string, next: Partial<Photo>) =>
    setPhotos((current) => current.map((photo) => (photo.key === key ? { ...photo, ...next } : photo)));

  const ready = photos.filter(
    (photo) => photo.target !== null && (photo.state === 'waiting' || photo.state === 'failed'),
  );
  // While the last photo goes up none is left to send, and nothing is wrong.
  const hasNoneReady = ready.length === 0 && !isSending;
  const doneCount = photos.filter((photo) => photo.state === 'done').length;
  const replacedCount = ready.filter(
    ({ target }) => target?.position === 1 && target.skuCodes.some((code) => (byCode.get(code)?.photoCount ?? 0) > 0),
  ).length;

  const send = async () => {
    const controller = new AbortController();
    sending.current = controller;
    setIsCancelled(false);
    // Main photos first, then second, third: the gallery fills in order.
    const queue = [...ready].sort((a, b) => (a.target?.position ?? 1) - (b.target?.position ?? 1));
    for (const [done, photo] of queue.entries()) {
      if (photo.target === null) continue;
      setSent({ done, total: queue.length });
      change(photo.key, { state: 'sending', problem: '' });
      try {
        await uploadProductPhoto(photo.file, photo.target, controller.signal);
        change(photo.key, { state: 'done' });
      } catch (cause) {
        if (controller.signal.aborted) {
          // Ready again: if it did arrive, sending it once more replaces it with itself.
          change(photo.key, { state: 'waiting' });
          setIsCancelled(true);
          break;
        }
        const refused = refusalOf(cause);
        change(
          photo.key,
          refused
            ? { state: 'refused', problem: refused }
            : { state: 'failed', problem: message(cause, 'Could not upload this photo.') },
        );
      }
    }
    setSent(null);
    await onDone();
  };

  return (
    <section
      aria-labelledby="bulk-photos"
      className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5"
    >
      <div className="space-y-2">
        <h3 id="bulk-photos" className="font-bold text-on-surface">
          Upload photos
        </h3>
        <p className="text-sm text-on-surface-variant">
          Name each photo with its product code (the first column of the sheet below), then choose them all together.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-on-surface-variant">
          <li>
            <code>imp-0001.jpg</code> is the main photo, <code>imp-0001-2.jpg</code> the second
          </li>
          <li>
            <code>imp-0001+imp-0002.jpg</code> uses one photo for both products
          </li>
          <li>Any other name: type the product code next to the photo here</li>
        </ul>
        <p className="text-sm font-bold text-amber-800">
          Only photos we took, or that the brand allowed us to use in writing. Not from Google or another website.
        </p>
      </div>

      <input
        type="file"
        multiple
        accept={PHOTO_TYPES.join(',')}
        aria-label="Choose product photos"
        disabled={isSending}
        onChange={(event) => choose(event.target.files)}
        // Taller to tap; the margins give the added space back, here and on the sheet pickers.
        className="!mt-1.5 !-mb-2.5 block min-h-11 w-full py-2.5 text-sm"
      />

      {photos.length > 0 && (
        <>
          <datalist id="bulk-product-codes">
            {products.map((product) => (
              <option key={product.skuCode} value={product.skuCode}>
                {product.name}
              </option>
            ))}
          </datalist>
          <ul
            aria-label="Chosen photos"
            className="max-h-96 divide-y divide-outline-variant overflow-y-auto rounded-xl border border-outline-variant"
          >
            {photos.map((photo) => (
              <li key={photo.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-bold text-on-surface">{photo.file.name}</span>
                  <span className="block text-xs text-on-surface-variant">
                    {photo.target === null
                      ? 'No product on sale has this code'
                      : `${photo.target.skuCodes.map((code) => byCode.get(code)?.name ?? code).join(', ')} · ${
                          photo.target.position === 1 ? 'main photo' : `photo ${photo.target.position}`
                        }`}
                  </span>
                  {photo.problem !== '' && (
                    <span className="block text-xs font-bold text-rose-700">{photo.problem}</span>
                  )}
                </span>
                {photo.target === null && photo.state !== 'refused' ? (
                  <input
                    list="bulk-product-codes"
                    placeholder="Product code"
                    aria-label={`Product code for ${photo.file.name}`}
                    onBlur={(event) => {
                      const target = photoTarget(`${event.target.value}.jpg`, codes);
                      if (target) change(photo.key, { target });
                    }}
                    className="min-h-11 w-48 rounded-lg border border-outline px-2 py-1.5 text-sm"
                  />
                ) : (
                  <span
                    className={`text-xs font-bold ${
                      photo.state === 'done'
                        ? 'text-emerald-700'
                        : photo.problem !== ''
                          ? 'text-rose-700'
                          : 'text-on-surface-variant'
                    }`}
                  >
                    {STATE_LABEL[photo.state]}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {replacedCount > 0 && !isSending && (
            <p className="text-sm font-bold text-amber-800">
              {several(replacedCount, 'photo')} will replace a main photo that is already there.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void send()} isLoading={isSending} disabled={isSending || ready.length === 0}
              aria-describedby={hasNoneReady ? 'bulk-photos-why' : undefined}
            >
              Upload {several(ready.length, 'photo')}
            </Button>
            {hasNoneReady && (
              <p id="bulk-photos-why" className="text-xs font-medium text-on-surface-variant">
                No photo is ready to upload.
              </p>
            )}
            <span ref={statusRef} tabIndex={-1} role="status" className="text-sm font-bold text-on-surface-variant">
              {sent
                ? `Uploading ${sent.done + 1} of ${sent.total}…`
                : `${isCancelled ? 'Upload cancelled. ' : ''}${
                    doneCount > 0 || isCancelled ? `${doneCount} of ${photos.length} added` : ''
                  }`}
            </span>
          </div>
          {sent && (
            <div className="flex flex-wrap items-center gap-3">
              <progress value={sent.done} max={sent.total} className="w-full max-w-md" aria-label="Upload progress" />
              <Button variant="outline" onClick={() => sending.current?.abort()}>
                Cancel upload
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function SheetUpload({ products, onDone }: UploadProps) {
  const [plan, setPlan] = useState<SheetPlan | null>(null);
  const [fileName, setFileName] = useState('');
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const download = () => {
    const url = URL.createObjectURL(new Blob([makeSheet(products)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'product-details.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setPlan(null);
    setNotice('');
    setError('');
    setFileName(file.name);
    if (/\.(xlsx?|xlsm|ods|numbers)$/i.test(file.name)) {
      setError('That is an Excel file. In Excel choose File, Save As, "CSV UTF-8", then upload the new file.');
      return;
    }
    setPlan(planSheet(decodeSheet(await file.arrayBuffer()), products));
  };

  const save = async () => {
    if (!plan) return;
    setSavedCount(0);
    try {
      await saveProductDetails(plan.changes, setSavedCount);
      setNotice(`${several(plan.changes.length, 'product')} updated.`);
    } catch (cause) {
      setError(
        `${message(cause, 'Could not save the sheet.')} Then upload the sheet again: what was already saved is not repeated.`,
      );
    } finally {
      setPlan(null);
      setSavedCount(null);
      await onDone();
    }
  };

  return (
    <section
      aria-labelledby="bulk-details"
      className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5"
    >
      <div className="space-y-2">
        <h3 id="bulk-details" className="font-bold text-on-surface">
          Descriptions, details and HSN codes
        </h3>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-on-surface-variant">
          <li>Download the sheet and open it in Excel.</li>
          <li>
            Fill in HSN code, Description, Key features and Specifications. Put <code>|</code> between two features or
            specifications: <code>Grade: OPC 53 | Weight: 50 kg</code>
          </li>
          <li>Save it as &quot;CSV UTF-8&quot; and upload it here. You see what will change before it is saved.</li>
        </ol>
        <p className="text-sm text-on-surface-variant">
          An empty cell keeps what is already there. Changes to the other columns are ignored.
        </p>
      </div>

      <Button variant="outline" onClick={download}>
        Download the sheet
      </Button>

      <input
        type="file"
        accept=".csv,text/csv,.xlsx,.xls"
        aria-label="Upload the filled sheet"
        disabled={savedCount !== null}
        onChange={(event) => {
          const input = event.target;
          // Emptied once read, so the same file, corrected, can be chosen again.
          void choose(input.files?.[0]).finally(() => {
            input.value = '';
          });
        }}
        className="!mt-1.5 !-mb-2.5 block min-h-11 w-full py-2.5 text-sm"
      />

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
        <div className="space-y-3 rounded-xl border border-outline-variant p-4" data-testid="sheet-plan">
          <p className="text-sm font-bold text-on-surface">
            {fileName}:{' '}
            {plan.changes.length === 0 ? 'nothing to change' : `${several(plan.changes.length, 'product')} will change`}
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant">
            {plan.counts.map((count) => (
              <li key={count.label}>
                {count.added} new {count.label}
                {count.replaced > 0 && <strong className="text-amber-800">, {count.replaced} replaced</strong>}
              </li>
            ))}
          </ul>
          {plan.problems.length > 0 && (
            <div className="text-sm text-rose-700">
              <p className="font-bold">{several(plan.problems.length, 'problem')}. These will not be saved:</p>
              <ul className="list-disc pl-5">
                {plan.problems.slice(0, PROBLEMS_SHOWN).map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
              {plan.problems.length > PROBLEMS_SHOWN && <p>and {plan.problems.length - PROBLEMS_SHOWN} more.</p>}
            </div>
          )}
          {plan.changes.length > 0 && (
            <Button onClick={() => void save()} isLoading={savedCount !== null} disabled={savedCount !== null}>
              {savedCount === null
                ? `Save ${several(plan.changes.length, 'product')}`
                : `Saved ${savedCount} of ${plan.changes.length}…`}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
