import { zImportProductsResult, zProductDetailsRow } from '@buybuild/contracts/schemas';
import type { ImportProductsResult, ProductDetailsRow } from '@buybuild/contracts/types';
import { problemFrom } from '../../shared/api/problem';
import { fetchAdminProducts } from './admin.api';
import type { NewProduct } from './new-products-sheet';
import type { DetailsChange, PhotoTarget } from './product-sheet';
import { apiFetch } from '../../shared/api/api-origin';

/** The API takes a hundred at a time; fewer keeps a long sheet under its size limit. */
const ROWS_AT_ONCE = 50;
/** The API limits writes per minute, and a big folder of photos can reach it. */
const WAIT_WHEN_BUSY_MS = 15_000;
const TRIES_WHEN_BUSY = 8;

export async function fetchProductDetails(): Promise<ProductDetailsRow[]> {
  const response = await apiFetch('/v1/admin/products/details', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the products.');

  const body = (await response.json()) as { items?: unknown };
  const parsed = zProductDetailsRow.array().safeParse(body.items);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Saves the sheet a few rows at a time, saying how far it has got. */
export async function saveProductDetails(
  changes: DetailsChange[],
  onSaved: (count: number) => void,
): Promise<void> {
  for (let at = 0; at < changes.length; at += ROWS_AT_ONCE) {
    const items = changes.slice(at, at + ROWS_AT_ONCE);
    const response = await postPatiently('/v1/admin/products/details', { items });
    if (!response.ok) throw await problemFrom(response, 'Could not save the sheet.');
    onSaved(at + items.length);
  }
}

/** Every code in use, hidden products' too, so a new sheet says which it repeats. */
export async function fetchEveryProductCode(): Promise<Set<string>> {
  const codes = new Set<string>();
  for (let page = 1; ; page += 1) {
    const { items, total } = await fetchAdminProducts({ page, limit: 200 });
    for (const item of items) codes.add(item.skuCode);
    if (items.length === 0 || page * 200 >= total) return codes;
  }
}

/** Adds new products a few at a time, saying how far it has got. */
export async function importProducts(
  products: NewProduct[],
  onSaved: (count: number) => void,
): Promise<Pick<ImportProductsResult, 'added' | 'skipped'>> {
  const result = { added: 0, skipped: [] as string[] };
  for (let at = 0; at < products.length; at += ROWS_AT_ONCE) {
    const items = products.slice(at, at + ROWS_AT_ONCE);
    const response = await postPatiently('/v1/admin/products/import', { items });
    if (!response.ok) throw await problemFrom(response, 'Could not add the products.');
    const parsed = zImportProductsResult.safeParse(await response.json());
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    result.added += parsed.data.added;
    result.skipped.push(...parsed.data.skipped);
    onSaved(at + items.length);
  }
  return result;
}

export async function setBrandOnSale(brand: string, isActive: boolean): Promise<number> {
  const response = await postPatiently('/v1/admin/products/visibility', { brand, isActive });
  if (!response.ok) throw await problemFrom(response, 'Could not change the products.');
  const body = (await response.json()) as { updated?: unknown };
  return typeof body.updated === 'number' ? body.updated : 0;
}

function postPatiently(url: string, body: unknown): Promise<Response> {
  return patiently(() =>
    apiFetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

export async function uploadProductPhoto(
  file: File,
  target: PhotoTarget,
  signal?: AbortSignal,
): Promise<void> {
  const query = new URLSearchParams({
    codes: target.skuCodes.join(','),
    position: String(target.position),
  });
  const response = await patiently(
    () =>
      apiFetch(`/v1/admin/products/photos?${query.toString()}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': file.type },
        body: file,
        signal,
      }),
    signal,
  );
  if (!response.ok) throw await problemFrom(response, 'Could not upload this photo.');
}

/** Waits and asks again, for a couple of minutes, when the server says "too many at once". */
async function patiently(send: () => Promise<Response>, signal?: AbortSignal): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await send();
    if (response.status !== 429 || attempt >= TRIES_WHEN_BUSY) return response;
    await pause(WAIT_WHEN_BUSY_MS, signal);
  }
}

/** Ends early, as a failure, when `signal` is cancelled: nobody should wait to stop waiting. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}
