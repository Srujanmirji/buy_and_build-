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
  // GoBuildMart's sixteen, in their order, then ours they have no match for.
  // Keep in step with migration 0101, which named them the same.
  tools: 'Accessories & Equipment',
  aggregates: 'Aggregates',
  cement: 'Cement',
  concrete: 'Concretes',
  electrical: 'Electrical & Lighting',
  modular_kitchen: 'Modular Kitchen & Wardrobes',
  paints: 'Paints & Finishes',
  roofing: 'Roofing & Cladding Solutions',
  plumbing: 'Sanitary & Plumbing',
  adhesives: 'Special Chemicals & Adhesives',
  steel: 'Steel & Metal',
  tiles: 'Tiles',
  walling: 'Walling Solutions',
  waterproofing: 'Waterproofing & Insulation',
  doors_windows: 'Windows & Doors',
  plywood: 'Wooden Materials',
  kitchen_bath: 'Kitchen & Bath',
  hardware: 'Hardware & Fittings',
  laminates_decor: 'Laminates & Decor',
  fans_appliances: 'Fans & Home Appliances',
  cctv_networking: 'CCTV & Networking',
  safety: 'Safety & Workwear',
};

/** The other way: what the server and the URL call a category the screen labels. */
export const CATEGORY_SLUG = Object.fromEntries(
  Object.entries(CATEGORY_LABEL).map(([slug, label]) => [label, slug]),
) as Record<string, Sku['category']>;

/**
 * A price with its GST, rounded to the paisa as the server bills a line
 * (orders.service.ts: Math.round(subtotal * rate / 10_000)). Applied to a
 * line's subtotal it gives exactly what checkout charges for that line.
 */
export function withGstPaise(paise: number, gstRateBp: number): number {
  return paise + Math.round((paise * gstRateBp) / 10_000);
}

export function toMaterialSKU(sku: Sku): MaterialSKU {
  // No offer, no price. Everything downstream branches on this rather than
  // guessing from a zero, which would render as "₹0" on a card.
  const isEnquiryOnly = sku.offerId === null;
  const priceWithGst = sku.pricePaise === null ? null : withGstPaise(sku.pricePaise, sku.gstRateBp);
  // An MRP includes GST, so it is compared with the price including GST.
  // Against the bare price it advertised discounts nobody got: ₹475 cement is
  // ₹608 with its 28%, and an MRP of ₹520 read as "9% off". With no MRP it
  // used to fall back to the price itself, struck through beside itself.
  // Rounded down, so the badge never claims more than the saving; under 1% is
  // no discount, and its MRP is not struck through either.
  const savingPercent =
    sku.mrpPaise != null && priceWithGst !== null && sku.mrpPaise > priceWithGst
      ? Math.floor(((sku.mrpPaise - priceWithGst) / sku.mrpPaise) * 100)
      : 0;
  const isDiscounted = savingPercent >= 1;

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
    specs: sku.specs ?? [],
    description: sku.description ?? '',
    features: sku.features ?? [],
    hsnCode: sku.hsnCode ?? null,
    pricePaise: sku.pricePaise,
    priceRange: sku.priceRange ?? null,
    group: sku.group ?? null,
    mrpPaise: isDiscounted ? (sku.mrpPaise ?? null) : null,
    gstRateBp: sku.gstRateBp,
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
    images: sku.images ?? [],
    subcategory: sku.subcategory ?? null,
    subcategoryName: sku.subcategoryName ?? null,
    productType: sku.productType ?? null,
    productTypeName: sku.productTypeName ?? null,
    badge: sku.badge ?? undefined,
    // Derived, not stored: a saved percentage drifts the moment either price
    // changes, and then the badge advertises a discount nobody is getting.
    discountPercent: isDiscounted ? savingPercent : undefined,
    isEnquiryOnly,
  };
}
