import { zSku } from '@buybuild/contracts/schemas';
import type { Sku } from '@buybuild/contracts/types';
import { apiRequest } from '@/lib/api';

/**
 * The catalogue as it looks from one pincode.
 *
 * Sellers register the areas they deliver to, so what is on sale depends on
 * where the buyer is. Without a pincode the server sends only the platform's
 * own stock — honest, and less than the buyer could actually order, which is
 * why the screen asks for one.
 *
 * These are the same rows checkout bills from — the website learned the slow
 * way what happens when a shelf keeps its own copy of a price.
 */
export function listSkus(pincode: string | null): Promise<Sku[]> {
  return apiRequest(
    `/v1/catalogue/skus${pincode === null ? '' : `?pincode=${encodeURIComponent(pincode)}`}`,
    (json) => {
      if (!Array.isArray(json)) {
        throw new Error('The server returned an unexpected response.');
      }

      return json.map((row) => {
        const parsed = zSku.safeParse(row);
        if (!parsed.success) throw new Error('The server returned an unexpected response.');
        return parsed.data;
      });
    },
    { anonymous: true, fallbackError: 'Could not load the catalogue.' },
  );
}

/** The catalogue's own categories, tidied for a heading. */
export const CATEGORY_LABELS: Record<Sku['category'], string> = {
  cement: 'Cement & concrete',
  steel: 'TMT steel',
  plywood: 'Plywood & boards',
  paints: 'Paints & coatings',
  electrical: 'Electrical',
  plumbing: 'Plumbing & sanitaryware',
  hardware: 'Hardware',
  kitchen_bath: 'Kitchen & bath',
};
