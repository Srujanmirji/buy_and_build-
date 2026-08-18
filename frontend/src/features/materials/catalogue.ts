import type { Sku } from '@buybuild/contracts/types';
import type { MaterialSKU } from './types';

/**
 * Adapts a catalogue row to the shape the materials page and cart already use.
 *
 * `id` is deliberately the sku code, not the database uuid. The cart stores
 * whole SKU objects and checkout reconciles them against the catalogue by code
 * — see features/orders/pricing.ts — so changing the identity here would
 * silently orphan every basket already saved in someone's browser.
 */
const CATEGORY_LABEL: Record<Sku['category'], MaterialSKU['category']> = {
  cement: 'Cement',
  steel: 'Steel',
  plywood: 'Plywood',
  paints: 'Paints',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  hardware: 'Hardware',
  kitchen_bath: 'Kitchen & Bath',
};

export function toMaterialSKU(sku: Sku): MaterialSKU {
  const mrpPaise = sku.mrpPaise ?? sku.pricePaise;

  return {
    id: sku.skuCode,
    name: sku.name,
    category: CATEGORY_LABEL[sku.category],
    brand: sku.brand,
    specification: sku.specification,
    pricePaise: sku.pricePaise,
    mrpPaise,
    unit: sku.unit,
    inStock: sku.inStock,
    minOrderQty: sku.minOrderQty,
    isVerified: sku.isQrVerified,
    qrVerified: sku.isQrVerified,
    rating: sku.averageRating ?? undefined,
    reviewCount: sku.ratingCount,
    deliveryTime: sku.deliveryTime ?? undefined,
    imageUrl: sku.imageUrl ?? undefined,
    badge: sku.badge ?? undefined,
    // Derived, not stored: a saved percentage drifts the moment either price
    // changes, and then the badge advertises a discount nobody is getting.
    discountPercent:
      mrpPaise > sku.pricePaise
        ? Math.round(((mrpPaise - sku.pricePaise) / mrpPaise) * 100)
        : undefined,
  };
}
