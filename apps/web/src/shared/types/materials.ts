export interface MaterialSKU {
  /**
   * The product. Stable across sellers, and what the URL and the card use.
   *
   * Deliberately the sku code rather than a database uuid: the cart stores
   * whole objects and a saved basket must survive a deploy.
   */
  id: string;
  /**
   * One seller's terms — what a basket actually holds.
   *
   * Separate from `id` because several sellers list the same product. Keying a
   * basket by the product meant checkout reconciled against whichever offer the
   * catalogue happened to return last, and billed that seller's price for the
   * one the customer picked.
   */
  offerId: string | null;
  /**
   * Who sells it, as the server knows them. Null for the platform's own stock.
   * Optional because a basket saved before this field existed does not have it.
   */
  sellerId?: string | null;
  sellerName: string | null;
  name: string;
  /** The label the screen shows. The admin maintains the list, so it is open-ended. */
  category: string;
  brand: string;
  specification: string;
  /**
   * The admin's labelled specifications, description, key features and HSN code. Optional
   * because a basket saved before they existed has none; screens hide what is
   * empty rather than show a blank row.
   */
  specs?: { label: string; value: string }[];
  description?: string;
  features?: string[];
  hsnCode?: string | null;
  /**
   * Null when nobody sells this here yet.
   *
   * Six hundred of the catalogue's products have no seller, so the shelf shows
   * them as an enquiry rather than hiding them. Nothing may invent a number to
   * fill this: a price on a card is what a customer expects to be charged.
   *
   * Before GST, as the catalogue and the cart hold it. Screens show it with
   * GST (withGstPaise), which is what checkout bills; the cart drawer is the
   * one place it appears without, marked "+ GST".
   */
  pricePaise: number | null;
  /**
   * What buyers are shown instead of a price: lowest to highest across the
   * sellers who reach them, or a band round a lone seller's price. Worked out
   * on the server. Null when nobody sells it here.
   */
  priceRange?: { lowPaise: number; highPaise: number } | null;
  /**
   * The product with options this is one option of: its name, how many
   * options it has on sale and the range across all of them. Null or absent
   * for a product without options.
   */
  group?: {
    id: string;
    name: string;
    optionCount: number;
    priceRange: { lowPaise: number; highPaise: number } | null;
  } | null;
  /**
   * Printed on the pack, so GST is already in it. Set only when it is above the
   * price with GST: below that there is no discount, and nothing to strike out.
   */
  mrpPaise: number | null;
  /** The GST rate in basis points, as the server bills it. */
  gstRateBp: number;
  unit: string;
  inStock: boolean;
  minOrderQty: number;
  isVerified: boolean;
  qrVerified?: boolean;
  rating?: number;
  reviewCount?: number;
  deliveryTime?: string;
  imageUrl?: string;
  /** More photos after imageUrl, for the product page's gallery. */
  images?: string[];
  /** The sub-category inside the category (OPC in Cement), when it has one. */
  subcategory?: string | null;
  subcategoryName?: string | null;
  /** The type inside its sub-category: Copper Wires in Wires & Cables. */
  productType?: string | null;
  productTypeName?: string | null;
  badge?: string;
  discountPercent?: number;
  /**
   * No seller, so no price and no basket — only an enquiry.
   *
   * Derived from a null `offerId`, because a basket addresses offers rather
   * than products. That is also why nothing here can reach checkout by
   * accident: there is no offer for it to name.
   */
  isEnquiryOnly: boolean;
}

/**
 * A product with a seller behind it.
 *
 * The basket holds only these, so "can this be bought?" is answered by the
 * compiler at every call site instead of by a check somebody has to remember.
 * Narrow with `isBuyable` before adding anything to a cart.
 */
export type BuyableSKU = MaterialSKU & {
  pricePaise: number;
  offerId: string;
  isEnquiryOnly: false;
};

export function isBuyable(sku: MaterialSKU): sku is BuyableSKU {
  return !sku.isEnquiryOnly && sku.pricePaise !== null && sku.offerId !== null;
}

export interface CartItem {
  sku: BuyableSKU;
  quantity: number;
}
