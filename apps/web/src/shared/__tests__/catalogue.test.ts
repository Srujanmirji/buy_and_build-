import { describe, expect, it } from 'vitest';
import type { Sku } from '@buybuild/contracts/types';
import { toMaterialSKU, withGstPaise } from '../lib/catalogue';

/**
 * A catalogue price is before GST; an MRP is printed with it. Comparing the two
 * advertised discounts nobody got: cement at ₹475 plus 28% is ₹608, and an MRP
 * of ₹520 read as "9% off".
 */
const row = (pricePaise: number | null, mrpPaise: number | null, gstRateBp: number) =>
  ({
    id: 'uuid-1',
    offerId: pricePaise === null ? null : 'offer-1',
    skuCode: 'mat-1',
    name: 'Cement',
    category: 'cement',
    categoryName: 'Cement',
    brand: 'acme',
    brandName: 'Acme',
    specification: '50kg bag',
    pricePaise,
    mrpPaise,
    unit: 'bag',
    gstRateBp,
    inStock: true,
    minOrderQty: 1,
    isQrVerified: false,
    ratingCount: 0,
  }) as unknown as Sku;

describe('withGstPaise', () => {
  it('adds GST rounded to the paisa, as the server bills a line', () => {
    // orders.service.ts: Math.round(subtotal * rate / 10_000).
    expect(withGstPaise(47_500, 2_800)).toBe(60_800);
    expect(withGstPaise(33_333, 1_800)).toBe(39_333); // 5,999.94 rounds up
    expect(withGstPaise(25, 1_800)).toBe(30); // 4.5 rounds up, as Math.round does there
    expect(withGstPaise(10_000, 0)).toBe(10_000);
    expect(withGstPaise(10_001, 1_800)).toBe(11_801); // 1,800.18 rounds down, not up
  });
});

describe('toMaterialSKU prices', () => {
  it('shows no discount when the MRP is below the price with GST', () => {
    const sku = toMaterialSKU(row(47_500, 52_000, 2_800));
    expect(sku.discountPercent).toBeUndefined();
    expect(sku.mrpPaise).toBeNull();
  });

  it('works the discount out against the price with GST', () => {
    // ₹300 + 18% is ₹354; ₹400 MRP makes it 11.5%, shown as 11: rounded
    // down, the badge never claims more than the saving.
    const sku = toMaterialSKU(row(30_000, 40_000, 1_800));
    expect(sku.discountPercent).toBe(11);
    expect(sku.mrpPaise).toBe(40_000);
  });

  it('claims no discount under 1%, and strikes no MRP through for it', () => {
    // ₹354 against ₹355 is 0.28%.
    const small = toMaterialSKU(row(30_000, 35_500, 1_800));
    expect(small.discountPercent).toBeUndefined();
    expect(small.mrpPaise).toBeNull();
    // An MRP equal to the price with GST is no discount at all.
    expect(toMaterialSKU(row(30_000, 35_400, 1_800)).mrpPaise).toBeNull();
  });

  it('has no MRP to strike through when the catalogue gives none', () => {
    // It used to fall back to the price itself, struck through beside itself.
    const sku = toMaterialSKU(row(30_000, null, 1_800));
    expect(sku.mrpPaise).toBeNull();
    expect(sku.discountPercent).toBeUndefined();
  });

  it('keeps the rate, for the screens that show the price with GST', () => {
    expect(toMaterialSKU(row(30_000, null, 1_800)).gstRateBp).toBe(1_800);
  });
});
