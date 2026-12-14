import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHECKOUT_ATTEMPT_KEY,
  clearCheckoutAttempt,
  loadCheckoutAttempt,
  saveCheckoutAttempt,
  type CheckoutAttempt,
} from '../checkout-attempt.store';

const NOW = Date.parse('2026-12-14T10:00:00Z');
const attempt = (over: Partial<CheckoutAttempt> = {}): CheckoutAttempt => ({
  userId: 'user-1',
  savedAt: NOW,
  pending: {
    'seller-a': {
      key: 'key-a',
      sellerName: 'Hubballi Traders',
      label: 'UltraTech Cement × 5',
      items: [{ offerId: 'offer-cement', quantity: 5 }],
    },
  },
  placed: [{ orderCode: 'BNB-A', sellerName: 'Hubballi Traders' }],
  ...over,
});

describe('checkout attempt store', () => {
  beforeEach(() => sessionStorage.clear());

  it('reads back what was saved, for the same user', () => {
    saveCheckoutAttempt(attempt());
    expect(loadCheckoutAttempt('user-1', NOW + 1000)).toEqual(attempt());
  });

  it('starts empty when there is nothing saved', () => {
    expect(loadCheckoutAttempt('user-1', NOW)).toEqual({
      userId: 'user-1',
      savedAt: NOW,
      pending: {},
      placed: [],
    });
  });

  it('is not restored for someone else, or while signed out, but is kept for its owner', () => {
    saveCheckoutAttempt(attempt());
    expect(loadCheckoutAttempt('user-2', NOW).pending).toEqual({});
    // A visit while the session has expired must not throw the owner's keys away.
    expect(loadCheckoutAttempt('', NOW).pending).toEqual({});
    expect(loadCheckoutAttempt('user-1', NOW)).toEqual(attempt());
  });

  it('is dropped after 24 hours', () => {
    saveCheckoutAttempt(attempt());
    expect(loadCheckoutAttempt('user-1', NOW + 24 * 60 * 60 * 1000 + 1).placed).toEqual([]);
  });

  it('a record edited into a bad shape is ignored, not trusted', () => {
    sessionStorage.setItem(
      CHECKOUT_ATTEMPT_KEY,
      JSON.stringify({ userId: 'user-1', savedAt: NOW, pending: { x: { key: 7 } }, placed: 'no' }),
    );
    expect(loadCheckoutAttempt('user-1', NOW)).toEqual({
      userId: 'user-1',
      savedAt: NOW,
      pending: {},
      placed: [],
    });
    sessionStorage.setItem(
      CHECKOUT_ATTEMPT_KEY,
      JSON.stringify({ userId: 'user-1', savedAt: NOW, pending: {}, placed: [{ orderCode: 7 }] }),
    );
    expect(loadCheckoutAttempt('user-1', NOW).placed).toEqual([]);
    sessionStorage.setItem(
      CHECKOUT_ATTEMPT_KEY,
      JSON.stringify({
        userId: 'user-1',
        savedAt: NOW,
        pending: { a: { key: 'k', items: [] } },
        placed: [],
      }),
    );
    expect(loadCheckoutAttempt('user-1', NOW).pending).toEqual({});
    sessionStorage.setItem(CHECKOUT_ATTEMPT_KEY, '{not json');
    expect(loadCheckoutAttempt('user-1', NOW).pending).toEqual({});
  });

  it('keeps no name, phone or address: only keys, items and order codes', () => {
    saveCheckoutAttempt(attempt());
    const stored = sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY) ?? '';
    expect(Object.keys(JSON.parse(stored) as object).sort()).toEqual([
      'pending',
      'placed',
      'savedAt',
      'userId',
    ]);
    expect(stored).not.toMatch(/delivery|address|phone/i);
  });

  it('clears', () => {
    saveCheckoutAttempt(attempt());
    clearCheckoutAttempt();
    expect(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY)).toBeNull();
  });
});
