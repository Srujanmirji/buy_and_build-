import { describe, expect, test } from 'vitest';
import { groupByProduct } from '../grouping';
import type { MaterialSKU } from '../../../shared/types/materials';

const offer = (over: Partial<MaterialSKU> = {}): MaterialSKU =>
  ({
    id: 'mat-101',
    offerId: 'offer-1',
    sellerId: 'seller-1',
    sellerName: 'Sri Balaji Traders',
    name: 'UltraTech Cement 50kg',
    category: 'Cement',
    brand: 'UltraTech',
    specification: '53 grade',
    pricePaise: 39000,
    mrpPaise: null,
    unit: 'bag',
    inStock: true,
    minOrderQty: 1,
    isVerified: true,
    isEnquiryOnly: false,
    ...over,
  }) as MaterialSKU;

describe('several sellers, one product', () => {
  test('three sellers become one card, not three', () => {
    // The failure this guards: the same bag of cement three times down the
    // page, and a buyer never learning it is cheaper two cards down.
    const grouped = groupByProduct([
      offer({ offerId: 'a', sellerName: 'Sri Balaji', pricePaise: 39000 }),
      offer({ offerId: 'b', sellerName: 'Dharwad Building', pricePaise: 38500 }),
      offer({ offerId: 'c', sellerName: 'Hubli Cement Mart', pricePaise: 40000 }),
    ]);

    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.sellerCount).toBe(3);
  });

  test('the card quotes the cheapest, which is the point of comparing', () => {
    const grouped = groupByProduct([
      offer({ offerId: 'a', pricePaise: 39000 }),
      offer({ offerId: 'b', pricePaise: 38500 }),
      offer({ offerId: 'c', pricePaise: 40000 }),
    ]);

    expect(grouped[0]?.fromPricePaise).toBe(38500);
    expect(grouped[0]?.offers[0]?.offerId).toBe('b');
  });

  test('different products stay separate', () => {
    const grouped = groupByProduct([
      offer({ id: 'mat-101', offerId: 'a' }),
      offer({ id: 'mat-108', offerId: 'b', name: 'Jindal TMT' }),
    ]);

    expect(grouped).toHaveLength(2);
  });

  test('an enquiry sorts last — no price is not a low price', () => {
    // Treating null as zero would put every product nobody sells at the top of
    // a cheapest-first list.
    const grouped = groupByProduct([
      offer({ offerId: null, pricePaise: null, isEnquiryOnly: true }),
      offer({ offerId: 'b', pricePaise: 38500 }),
    ]);

    expect(grouped[0]?.offers[0]?.offerId).toBe('b');
    expect(grouped[0]?.fromPricePaise).toBe(38500);
  });

  test('a product nobody sells has no sellers and no price', () => {
    const grouped = groupByProduct([
      offer({ offerId: null, pricePaise: null, isEnquiryOnly: true }),
    ]);

    expect(grouped[0]?.sellerCount).toBe(0);
    expect(grouped[0]?.fromPricePaise).toBeNull();
    expect(grouped[0]?.isUnavailable).toBe(true);
  });

  test('our own price with no seller attached is a price, but not a seller', () => {
    const grouped = groupByProduct([offer({ sellerId: null, sellerName: null })]);

    expect(grouped[0]?.sellerCount).toBe(0);
    expect(grouped[0]?.offerCount).toBe(1);
    expect(grouped[0]?.fromPricePaise).toBe(39000);
    expect(grouped[0]?.isUnavailable).toBe(false);
  });

  test('our own price beside one real seller is one seller, not two', () => {
    const grouped = groupByProduct([
      offer({ offerId: 'a', sellerId: null, sellerName: null }),
      offer({ offerId: 'b' }),
    ]);

    expect(grouped[0]?.sellerCount).toBe(1);
    expect(grouped[0]?.offerCount).toBe(2);
  });

  test('every seller out of stock reads as unavailable, not as a price', () => {
    const grouped = groupByProduct([
      offer({ offerId: 'a', inStock: false }),
      offer({ offerId: 'b', inStock: false }),
    ]);

    expect(grouped[0]?.isUnavailable).toBe(true);
  });

  test('one seller in stock is enough to be available', () => {
    const grouped = groupByProduct([
      offer({ offerId: 'a', inStock: false }),
      offer({ offerId: 'b', inStock: true }),
    ]);

    expect(grouped[0]?.isUnavailable).toBe(false);
  });

  test('the order products arrived in is kept', () => {
    // Whatever the server or the screen sorted by still holds; this only
    // collapses duplicates.
    const grouped = groupByProduct([
      offer({ id: 'mat-108', offerId: 'a', name: 'Jindal TMT' }),
      offer({ id: 'mat-101', offerId: 'b' }),
      offer({ id: 'mat-108', offerId: 'c', name: 'Jindal TMT' }),
    ]);

    expect(grouped.map((g) => g.id)).toEqual(['mat-108', 'mat-101']);
  });
});
