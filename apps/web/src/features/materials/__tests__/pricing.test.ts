import { describe, expect, it } from 'vitest';
import type { Sku } from '@buybuild/contracts/types';
import type { BuyableSKU, CartItem } from '../../../shared/types/materials';
import { priceCart } from '../pricing';

const CEMENT_SKU: Sku = {
  id: 'uuid-cement', offerId: 'offer-mat-101', skuCode: 'mat-101', name: 'UltraTech Cement', category: 'cement', categoryName: 'Cement & binders',
  brand: 'UltraTech', brandName: 'UltraTech', specification: '50kg', pricePaise: 38000, mrpPaise: 42000,
  unit: 'bag', gstRateBp: 2800, inStock: true, minOrderQty: 5,
  imageUrl: null, badge: null, deliveryTime: null, isQrVerified: true,
  ratingCount: 0, averageRating: null,
};
const STEEL_SKU: Sku = { ...CEMENT_SKU, id: 'uuid-steel', offerId: 'offer-mat-108', skuCode: 'mat-108',
  name: 'Jindal TMT', category: 'steel', pricePaise: 5400, unit: 'kg',
  gstRateBp: 1800, minOrderQty: 1 };

/**
 * A product the catalogue lists but nobody sells here.
 *
 * Most of the catalogue looks like this: six hundred products imported for the
 * client to review, none of them with a seller yet.
 */
const ENQUIRY_ONLY_SKU: Sku = {
  ...CEMENT_SKU, id: 'uuid-enquiry', skuCode: 'imp-0001', name: 'Ambuja PPC Cement 50kg',
  offerId: null, pricePaise: null, mrpPaise: null, inStock: null, minOrderQty: null,
};

const cartItem = (skuCode: string, pricePaise: number, quantity: number): CartItem => ({
  sku: { id: skuCode, offerId: `offer-${skuCode}`, name: skuCode, pricePaise } as BuyableSKU,
  quantity,
});

describe('products nobody sells here', () => {
  it('can never be priced, because a basket names an offer and they have none', () => {
    // Stronger than warning about it: since lines are keyed by offer, a product
    // with no seller cannot be in a basket at all. The line is dropped and the
    // customer told, rather than billed to somebody who never agreed to sell.
    const priced = priceCart([cartItem('imp-0001', 0, 2)], [ENQUIRY_ONLY_SKU]);

    expect(priced.lines).toHaveLength(0);
    expect(priced.warnings.join(' ')).toMatch(/no longer available/i);
  });

  it('a basket saved before lines named an offer is dropped, not mispriced', () => {
    // The failure this guards: keying by product code kept only the last offer,
    // so a basket holding Dharwad's cement was billed at Hubli's price and the
    // order placed with Hubli's id. A dropped line the customer is told about
    // beats a line billed to the wrong seller.
    const legacyLine = { sku: { id: 'mat-101', name: 'UltraTech Cement' }, quantity: 5 };

    const priced = priceCart([legacyLine as never], [CEMENT_SKU]);

    expect(priced.lines).toHaveLength(0);
    expect(priced.warnings.join(' ')).toMatch(/no longer available/i);
  });

  it('never contributes to a total', () => {
    // The failure this guards: a null price read as zero, quietly charging
    // nothing for a bag of cement.
    const priced = priceCart(
      [cartItem('mat-101', 38000, 5), cartItem('imp-0001', 0, 2)],
      [CEMENT_SKU, ENQUIRY_ONLY_SKU],
    );

    expect(priced.lines).toHaveLength(1);
    expect(priced.subtotalPaise).toBe(190000);
  });
});

describe('pricing the cart the way the server will', () => {
  it('uses the server price, not the one saved in the cart', () => {
    // The failure this guards: the summary says ₹380 and the invoice says ₹400.
    const priced = priceCart([cartItem('mat-101', 30000, 5)], [CEMENT_SKU]);

    expect(priced.lines[0]?.unitPricePaise).toBe(38000);
    expect(priced.subtotalPaise).toBe(190000);
  });

  it('says out loud when a price has changed since the item was added', () => {
    const priced = priceCart([cartItem('mat-101', 30000, 5)], [CEMENT_SKU]);

    expect(priced.warnings.join(' ')).toMatch(/priced differently/i);
    expect(priced.lines[0]?.wasPricePaise).toBe(30000);
  });

  it('stays quiet when the price still matches', () => {
    const priced = priceCart([cartItem('mat-101', 38000, 5)], [CEMENT_SKU]);

    expect(priced.warnings).toEqual([]);
    expect(priced.lines[0]?.wasPricePaise).toBeUndefined();
  });

  it('taxes each line at its own rate', () => {
    const priced = priceCart(
      [cartItem('mat-101', 38000, 5), cartItem('mat-108', 5400, 100)],
      [CEMENT_SKU, STEEL_SKU],
    );

    expect(priced.lines[0]?.gstPaise).toBe(53200); // ₹1,900 at 28%
    expect(priced.lines[1]?.gstPaise).toBe(97200); // ₹5,400 at 18%
  });

  it('always totals to the sum of its own parts', () => {
    const priced = priceCart([cartItem('mat-101', 38000, 5)], [CEMENT_SKU]);

    // Before delivery, which the server prices per seller and pincode.
    expect(priced.totalPaise).toBe(priced.subtotalPaise + priced.gstPaise);
  });

  it('drops a delisted item and tells the customer', () => {
    const priced = priceCart(
      [cartItem('mat-101', 38000, 5), cartItem('mat-999', 100, 1)],
      [CEMENT_SKU],
    );

    expect(priced.lines).toHaveLength(1);
    expect(priced.warnings.join(' ')).toMatch(/no longer available/i);
  });

  it('drops an out-of-stock item rather than letting it reach the server', () => {
    const priced = priceCart([cartItem('mat-101', 38000, 5)], [{ ...CEMENT_SKU, inStock: false }]);

    expect(priced.lines).toHaveLength(0);
    expect(priced.warnings.join(' ')).toMatch(/no longer available/i);
  });

  it('warns below the minimum order quantity', () => {
    const priced = priceCart([cartItem('mat-101', 38000, 2)], [CEMENT_SKU]);

    expect(priced.warnings.join(' ')).toMatch(/minimum order of 5 bag/i);
  });

  it('guesses no delivery fee, small basket or large', () => {
    const small = priceCart([cartItem('mat-101', 38000, 5)], [CEMENT_SKU]);
    const large = priceCart([cartItem('mat-101', 38000, 100)], [CEMENT_SKU]);

    for (const priced of [small, large]) {
      expect('deliveryPaise' in priced).toBe(false);
      expect(priced.totalPaise).toBe(priced.subtotalPaise + priced.gstPaise);
    }
  });
});
