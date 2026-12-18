import { afterEach, describe, expect, test } from 'vitest';
import { APPLICATION_DRAFT_KEY, clearApplicationDraft, loadApplicationDraft, saveApplicationDraft } from '../application-draft';
import { EMPTY_SELLER_APPLICATION } from '../empty-application';
import type { SellerApplication } from '../types';

const application: SellerApplication = {
  ...EMPTY_SELLER_APPLICATION,
  selling: { selectedTypes: ['materials'], materialSubRole: 'Retailer' },
  identity: { ...EMPTY_SELLER_APPLICATION.identity, fullName: 'Ravi', aadhaarNumber: '234567890123', panNumber: 'ABCDE1234F' },
  business: { ...EMPTY_SELLER_APPLICATION.business!, businessName: 'Ravi Traders', businessPan: 'ABCDE1234F' },
  listing: {
    pincodes: ['580020'],
    products: [{ skuId: 'sku-1', name: 'Cement', brand: 'UltraTech', unit: 'bag', priceText: '365', stockText: '100' }],
  },
};

afterEach(() => localStorage.clear());

describe('the seller application draft kept in this browser', () => {
  test('comes back after a reload: selling type, business, areas and products', () => {
    saveApplicationDraft('user-1', application);

    const draft = loadApplicationDraft('user-1');

    expect(draft?.selling.selectedTypes).toEqual(['materials']);
    expect(draft?.business?.businessName).toBe('Ravi Traders');
    expect(draft?.listing).toEqual(application.listing);
  });

  test('never keeps Aadhaar or PAN numbers on the device', () => {
    saveApplicationDraft('user-1', application);

    const stored = localStorage.getItem(APPLICATION_DRAFT_KEY) ?? '';
    expect(stored).not.toContain('234567890123');
    expect(stored).not.toContain('ABCDE1234F');
    expect(stored).not.toContain('identity');
  });

  test('belongs to one account: another one signed in on this device gets nothing', () => {
    saveApplicationDraft('user-1', application);

    expect(loadApplicationDraft('user-2')).toBeNull();
  });

  test('ignores whatever else is in storage rather than trusting it', () => {
    localStorage.setItem(
      APPLICATION_DRAFT_KEY,
      JSON.stringify({
        userId: 'user-1',
        selling: { selectedTypes: ['materials', 'rockets'] },
        listing: { pincodes: ['580020', 'nope'], products: [{ skuId: 1 }] },
      }),
    );

    const draft = loadApplicationDraft('user-1');

    expect(draft?.selling.selectedTypes).toEqual(['materials']);
    expect(draft?.listing).toEqual({ pincodes: ['580020'], products: [] });
    localStorage.setItem(APPLICATION_DRAFT_KEY, '{not json');
    expect(loadApplicationDraft('user-1')).toBeNull();
  });

  test('a saved draft that still holds services loads with nothing selected', () => {
    localStorage.setItem(
      APPLICATION_DRAFT_KEY,
      JSON.stringify({ userId: 'user-1', selling: { selectedTypes: ['services'] } }),
    );

    expect(loadApplicationDraft('user-1')?.selling.selectedTypes).toEqual([]);
  });

  test('is cleared once the application is sent', () => {
    saveApplicationDraft('user-1', application);
    clearApplicationDraft();

    expect(loadApplicationDraft('user-1')).toBeNull();
  });
});
