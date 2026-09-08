export interface MaterialSKU {
  id: string;
  name: string;
  category:
    | 'Cement'
    | 'Steel'
    | 'Plywood'
    | 'Paints'
    | 'Electrical'
    | 'Plumbing'
    | 'Hardware'
    | 'Kitchen & Bath';
  brand: string;
  specification: string;
  /**
   * Null when nobody sells this here yet.
   *
   * Six hundred of the catalogue's products have no seller, so the shelf shows
   * them as an enquiry rather than hiding them. Nothing may invent a number to
   * fill this: a price on a card is what a customer expects to be charged.
   */
  pricePaise: number | null;
  mrpPaise: number | null;
  unit: string;
  inStock: boolean;
  minOrderQty: number;
  isVerified: boolean;
  qrVerified?: boolean;
  rating?: number;
  reviewCount?: number;
  deliveryTime?: string;
  imageUrl?: string;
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
export type BuyableSKU = MaterialSKU & { pricePaise: number; isEnquiryOnly: false };

export function isBuyable(sku: MaterialSKU): sku is BuyableSKU {
  return !sku.isEnquiryOnly && sku.pricePaise !== null;
}

export interface CartItem {
  sku: BuyableSKU;
  quantity: number;
}
