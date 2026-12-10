import type { Sku } from '@buybuild/contracts/types';
import type { MaterialSKU } from '../types/materials';

/**
 * Adapts a catalogue row to the shape the materials page and cart already use.
 *
 * `id` is deliberately the sku code, not the database uuid. The cart stores
 * whole SKU objects and checkout reconciles them against the catalogue by code
 * — see features/orders/pricing.ts — so changing the identity here would
 * silently orphan every basket already saved in someone's browser.
 */
export const CATEGORY_LABEL: Record<string, string> = {
  cement: 'Cement',
  steel: 'Steel',
  plywood: 'Plywood',
  paints: 'Paints',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  hardware: 'Hardware',
  kitchen_bath: 'Kitchen & Bath',
  // Added in migration 0068. Keep the slugs in step with it.
  tiles: 'Tiles',
  waterproofing: 'Waterproofing',
  adhesives: 'Adhesives',
  walling: 'Bricks & Blocks',
  aggregates: 'Sand & Aggregates',
  concrete: 'Concrete',
  roofing: 'Roofing',
  doors_windows: 'Doors & Windows',
  modular_kitchen: 'Modular Kitchen',
  laminates_decor: 'Laminates & Decor',
  fans_appliances: 'Fans & Appliances',
  cctv_networking: 'CCTV & Networking',
  tools: 'Tools',
  safety: 'Safety & Workwear',
};

/** The other way: what the server and the URL call a category the screen labels. */
export const CATEGORY_SLUG = Object.fromEntries(
  Object.entries(CATEGORY_LABEL).map(([slug, label]) => [label, slug]),
) as Record<string, Sku['category']>;

export function toMaterialSKU(sku: Sku): MaterialSKU {
  // No offer, no price. Everything downstream branches on this rather than
  // guessing from a zero, which would render as "₹0" on a card.
  const isEnquiryOnly = sku.offerId === null;
  const mrpPaise = sku.mrpPaise ?? sku.pricePaise;

  return {
    id: sku.skuCode,
    offerId: sku.offerId,
    sellerId: sku.sellerId ?? null,
    sellerName: sku.sellerName ?? null,
    name: sku.name,
    // A category the admin added after this screen was written has no label
    // here yet; its own name beats showing nothing.
    category: CATEGORY_LABEL[sku.category] ?? sku.categoryName,
    // The name, not the slug. `brand` is a key now; rendering it would put
    // "ultratech" on the shelf.
    brand: sku.brandName,
    specification: sku.specification,
    pricePaise: sku.pricePaise,
    mrpPaise,
    unit: sku.unit,
    // Nobody stocks what nobody sells, and a minimum of one is the honest
    // default for a quantity no seller has yet had an opinion about.
    inStock: sku.inStock ?? false,
    minOrderQty: sku.minOrderQty ?? 1,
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
      mrpPaise !== null && sku.pricePaise !== null && mrpPaise > sku.pricePaise
        ? Math.round(((mrpPaise - sku.pricePaise) / mrpPaise) * 100)
        : undefined,
    isEnquiryOnly,
  };
}
