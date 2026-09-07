import { describe, expect, it } from 'vitest';
import type { Sku } from '@buybuild/contracts/types';
import type { CartItem, MaterialSKU } from '../materials/types';
import { priceCart } from './pricing';

const CEMENT_SKU: Sku = {
  id: 'uuid-cement', offerId: 'offer-cement', skuCode: 'mat-101', name: 'UltraTech Cement', category: 'cement', categoryName: 'Cement & binders',
  brand: 'UltraTech', specification: '50kg', pricePaise: 38000, mrpPaise: 42000,
  unit: 'bag', gstRateBp: 2800, inStock: true, minOrderQty: 5,
  imageUrl: null, badge: null, deliveryTime: null, isQrVerified: true,
  ratingCount: 0, averageRating: null,
};
const STEEL_SKU: Sku = { ...CEMENT_SKU, id: 'uuid-steel', offerId: 'offer-steel', skuCode: 'mat-108',
  name: 'Jindal TMT', category: 'steel', pricePaise: 5400, unit: 'kg',
  gstRateBp: 1800, minOrderQty: 1 };

const cartItem = (skuCode: string, pricePaise: number, quantity: number): CartItem => ({
  sku: { id: skuCode, name: skuCode, pricePaise } as MaterialSKU,
  quantity,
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

    expect(priced.totalPaise).toBe(
      priced.subtotalPaise + priced.gstPaise + priced.deliveryPaise,
    );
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

  it('charges delivery below the threshold and not above it', () => {
    const small = priceCart([cartItem('mat-101', 38000, 5)], [CEMENT_SKU]);
    const large = priceCart([cartItem('mat-101', 38000, 100)], [CEMENT_SKU]);

    expect(small.deliveryPaise).toBe(25000);
    expect(large.deliveryPaise).toBe(0);
  });
});
