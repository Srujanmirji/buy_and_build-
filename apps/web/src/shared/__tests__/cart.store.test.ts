import { beforeEach, describe, expect, it } from 'vitest';
import {
  FLAT_DELIVERY_PAISE,
  FREE_DELIVERY_THRESHOLD_PAISE,
  addToCart,
  clearCart,
  getCart,
  getTotals,
  removeFromCart,
  setQuantity,
} from '../stores/cart.store';
import type { BuyableSKU } from '../types/materials';

function sku(id: string, pricePaise: number): BuyableSKU {
  // `offerId` mirrors the id here: these tests are about basket mechanics, and
  // one seller per product keeps them about that.
  return {
    id,
    offerId: id,
    name: `SKU ${id}`,
    brand: 'ACC',
    category: 'Cement',
    pricePaise,
    unit: 'bag',
    minOrderQty: 1,
    inStock: true,
  } as BuyableSKU;
}

describe('cartStore', () => {
  beforeEach(() => {
    localStorage.clear();
    clearCart();
  });

  it('merges a repeat add into the existing line instead of duplicating the SKU', () => {
    addToCart(sku('a', 10000), 2);
    addToCart(sku('a', 10000), 3);

    expect(getCart()).toHaveLength(1);
    expect(getCart()[0].quantity).toBe(5);
  });

  it('drops the line when quantity is set to zero or below', () => {
    addToCart(sku('a', 10000), 2);
    setQuantity('a', 0);

    expect(getCart()).toHaveLength(0);
  });

  it('removes only the named SKU', () => {
    addToCart(sku('a', 10000), 1);
    addToCart(sku('b', 20000), 1);
    removeFromCart('a');

    expect(getCart().map((i) => i.sku.id)).toEqual(['b']);
  });

  it('survives a corrupted storage payload rather than throwing', () => {
    localStorage.setItem('buybuild_cart_v1', '{ not json');

    expect(getCart()).toEqual([]);
  });

  it('charges flat delivery below the free threshold', () => {
    const totals = getTotals([{ sku: sku('a', 100000), quantity: 1 }]);

    expect(totals.subtotalPaise).toBe(100000);
    expect(totals.deliveryPaise).toBe(FLAT_DELIVERY_PAISE);
  });

  it('waives delivery at exactly the free threshold', () => {
    const totals = getTotals([{ sku: sku('a', FREE_DELIVERY_THRESHOLD_PAISE), quantity: 1 }]);

    expect(totals.deliveryPaise).toBe(0);
  });

  it('keeps the total equal to the sum of its displayed parts', () => {
    // 3 x ₹333.33 — a subtotal whose 18% GST does not land on a whole paisa.
    const totals = getTotals([{ sku: sku('a', 33333), quantity: 3 }]);

    expect(totals.totalPaise).toBe(
      totals.subtotalPaise + totals.gstPaise + totals.deliveryPaise,
    );
    expect(Number.isInteger(totals.gstPaise)).toBe(true);
  });

  it('charges nothing at all for an empty cart', () => {
    const totals = getTotals([]);

    expect(totals).toMatchObject({
      itemCount: 0,
      subtotalPaise: 0,
      gstPaise: 0,
      deliveryPaise: 0,
      totalPaise: 0,
    });
  });
});
