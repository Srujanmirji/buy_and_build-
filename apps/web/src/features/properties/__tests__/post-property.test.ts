import { describe, expect, test, beforeEach } from 'vitest';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import {
  EMPTY_DRAFT,
  stepErrors,
  suggestedTitle,
  toFields,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { loadDraft, saveDraft } from '../post-draft-storage';

/** An owner's form, filled in as far as each test needs. */
const RENT_FLAT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner' as const,
  purpose: 'rent',
  category: 'residential',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15,000',
  bedrooms: '2',
  area: '1,050',
  deposit: '50000',
  title: '2 BHK flat for rent in Vidyanagar',
  isOwner: true,
};

describe('what each step still needs', () => {
  test('a filled-in flat has nothing missing on any step', () => {
    for (const step of ['basics', 'location', 'details', 'photos', 'amenities'] as const) {
      expect(stepErrors(step, RENT_FLAT)).toEqual({});
    }
  });

  test('basics needs the type; location a pincode we found and a locality', () => {
    const draft = { ...EMPTY_DRAFT, pincode: '58002' };

    expect(Object.keys(stepErrors('basics', draft))).toEqual(['role', 'propertyType']);
    expect(Object.keys(stepErrors('location', draft)).sort()).toEqual(['locality', 'pincode']);
  });

  test('the price is asked on its own step, after the property profile', () => {
    expect(stepErrors('pricing', { ...RENT_FLAT, price: '' }).price).toBe('Enter the monthly rent.');
    expect(stepErrors('details', { ...RENT_FLAT, price: '' }).price).toBeUndefined();
  });

  test('a valid pincode the server did not know is still an error', () => {
    expect(stepErrors('location', { ...RENT_FLAT, city: '', state: '' }).pincode).toMatch(/could not find/);
  });

  test('bedrooms are asked of homes only, and a plot asks for plot area', () => {
    const plot = { ...RENT_FLAT, category: 'plot' as const, propertyType: 'plot' as const, bedrooms: '', area: '' };

    expect(stepErrors('details', plot)).toEqual({ area: 'Enter the plot area in sq ft.' });
    expect(stepErrors('details', { ...RENT_FLAT, bedrooms: '' }).bedrooms).toBeDefined();
  });

  test('photos need a title, and the last step the owner saying they own it', () => {
    const draft = { ...RENT_FLAT, title: 'ab', isOwner: false };

    expect(Object.keys(stepErrors('photos', draft))).toEqual(['title']);
    expect(Object.keys(stepErrors('amenities', draft))).toEqual(['isOwner']);
  });
});

describe('the listing an owner sends', () => {
  test('a rental sends rent, deposit and rooms, and says it is the owner', () => {
    const request = toListingRequest(toFields(RENT_FLAT));

    expect(request).toMatchObject({
      relationship: 'owner',
      purpose: 'rent',
      propertyType: 'apartment',
      city: 'Dharwad',
      state: 'Karnataka',
      pincode: '580029',
      monthlyRentPaise: 15_000_00,
      securityDepositPaise: 50_000_00,
      bedrooms: 2,
      builtUpAreaSqft: 1050,
    });
    // Undefined is dropped by JSON.stringify: it never reaches the server.
    expect(request.salePricePaise).toBeUndefined();
  });

  test('a 1 RK is sent as no bedroom, not as no answer', () => {
    expect(toListingRequest(toFields({ ...RENT_FLAT, bedrooms: '0' })).bedrooms).toBe(0);
  });

  test('a plot sends plot area, and nothing a plot cannot have', () => {
    const request = toListingRequest(
      toFields({
        ...RENT_FLAT,
        purpose: 'sale',
        category: 'plot',
        propertyType: 'plot',
        price: '45,00,000',
        area: '2400',
        furnishing: 'fully_furnished',
        parking: 'both',
        possession: 'ready',
      }),
    );

    expect(request).toMatchObject({ salePricePaise: 45_00_000_00, plotAreaSqft: 2400, possessionStatus: 'ready' });
    for (const field of ['builtUpAreaSqft', 'bedrooms', 'furnishing', 'parking', 'monthlyRentPaise', 'securityDepositPaise'] as const) {
      expect(request[field]).toBeUndefined();
    }
  });
  test('ownership is sent for a sale and never for a rental', () => {
    const sale = toListingRequest(
      toFields({ ...RENT_FLAT, purpose: 'sale', price: '45,00,000', ownershipType: 'freehold' }),
    );
    expect(sale.ownershipType).toBe('freehold');

    const rental = toListingRequest(toFields({ ...RENT_FLAT, ownershipType: 'freehold' }));
    expect(rental.ownershipType).toBeUndefined();
  });

  test('a pinned location is sent as a pair, and a lone half not at all', () => {
    const pinned = toListingRequest(toFields({ ...RENT_FLAT, latitude: '15.451234', longitude: '75.012345' }));
    expect(pinned).toMatchObject({ latitude: 15.451234, longitude: 75.012345 });

    const half = toListingRequest(toFields({ ...RENT_FLAT, latitude: '15.451234' }));
    expect(half.latitude).toBeUndefined();
    expect(half.longitude).toBeUndefined();
  });
});

describe('furnishing items', () => {
  test('are sent for a furnished home', () => {
    const request = toListingRequest(
      toFields({ ...RENT_FLAT, furnishing: 'semi_furnished', furnishingItems: { fan: 3, geyser: 1 } }),
    );
    expect(request.furnishingItems).toEqual({ fan: 3, geyser: 1 });
  });

  test('are dropped when the home is unfurnished', () => {
    const request = toListingRequest(
      toFields({ ...RENT_FLAT, furnishing: 'unfurnished', furnishingItems: { fan: 3 } }),
    );
    expect(request.furnishingItems).toBeUndefined();
  });
});

describe('a suggested title', () => {
  test('reads the way a listing is written', () => {
    expect(suggestedTitle(RENT_FLAT)).toBe('2 BHK flat for rent in Vidyanagar');
    expect(suggestedTitle({ ...RENT_FLAT, bedrooms: '0' })).toBe('1 RK flat for rent in Vidyanagar');
    expect(
      suggestedTitle({ ...RENT_FLAT, purpose: 'sale', category: 'plot', propertyType: 'agricultural', locality: '' }),
    ).toBe('Agricultural land for sale');
  });
});

describe('the draft kept in this browser', () => {
  beforeEach(() => localStorage.clear());

  test('comes back as it was saved', () => {
    saveDraft(RENT_FLAT);
    expect(loadDraft()).toEqual(RENT_FLAT);
  });

  test('keeps only furnishing items this form offers, with sensible counts', () => {
    localStorage.setItem(
      'buybuild_owner_listing_draft_v1',
      JSON.stringify({ ...RENT_FLAT, furnishingItems: { fan: 3, jacuzzi: 1, geyser: 0, light: 99, ac: 'two' } }),
    );

    expect(loadDraft().furnishingItems).toEqual({ fan: 3 });
  });

  test('a stale or edited choice is dropped, not sent', () => {
    localStorage.setItem(
      'buybuild_owner_listing_draft_v1',
      JSON.stringify({ ...RENT_FLAT, purpose: 'lease', propertyType: 'castle', price: 15000 }),
    );

    expect(loadDraft()).toMatchObject({ purpose: 'rent', propertyType: '', price: '' });
  });

  test('a broken one is an empty form', () => {
    localStorage.setItem('buybuild_owner_listing_draft_v1', '{not json');
    expect(loadDraft()).toEqual(EMPTY_DRAFT);
  });
});
