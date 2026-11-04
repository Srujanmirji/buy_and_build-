import { describe, expect, test } from 'vitest';

import { createDraft } from '../agent-drafts.store';
import { toSubmitRequest } from '../listing-submission';
import type { AgentPropertyListing } from '../types';

/**
 * What the agent's wizard sends. The rule under test: only what the agent
 * said reaches the server — a default nobody chose is not a fact about a
 * property.
 */
function draft(purpose: 'sale' | 'rent'): AgentPropertyListing {
  const blank = createDraft(purpose);
  return {
    ...blank,
    basicDetails: { ...blank.basicDetails, title: '  3 BHK near Vidyanagar  ' },
    location: {
      ...blank.location,
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      pincode: '580021',
    },
    authorization: { ...blank.authorization, relationship: 'owner' },
  };
}

/** The keys JSON.stringify would actually send. */
const sent = (listing: AgentPropertyListing) =>
  JSON.parse(JSON.stringify(toSubmitRequest(listing))) as Record<string, unknown>;

describe('a new draft starts with nothing said', () => {
  test('no sample city, size, price or amenities', () => {
    const blank = createDraft('sale');

    expect(blank.location.city).toBe('');
    expect(blank.specifications.bedrooms).toBeUndefined();
    expect(blank.specifications.builtUpAreaSqft).toBeUndefined();
    expect(blank.specifications.furnishing).toBeUndefined();
    expect(blank.basicDetails.constructionStatus).toBeUndefined();
    expect(blank.pricing.salePricePaise).toBeUndefined();
    expect(blank.amenities).toEqual([]);
  });

  test('so an untouched draft sends no details at all', () => {
    const body = sent(draft('sale'));

    for (const key of [
      'bedrooms',
      'bathrooms',
      'builtUpAreaSqft',
      'furnishing',
      'possessionStatus',
      'amenities',
      'maintenancePaise',
      'salePricePaise',
    ]) {
      expect(body).not.toHaveProperty(key);
    }
    expect(body.title).toBe('3 BHK near Vidyanagar');
  });
});

describe('what the agent filled in is sent', () => {
  test('furnishing items go only with a furnished home', () => {
    const furnished = draft('rent');
    furnished.specifications = { ...furnished.specifications, furnishing: 'fully_furnished', furnishingItems: { ac: 2 } };
    expect(sent(furnished).furnishingItems).toEqual({ ac: 2 });

    furnished.specifications = { ...furnished.specifications, furnishing: 'unfurnished' };
    expect(sent(furnished).furnishingItems).toBeUndefined();
  });

  test('a sale sends its details and possession', () => {
    const listing = draft('sale');
    const body = sent({
      ...listing,
      basicDetails: { ...listing.basicDetails, constructionStatus: 'under_construction' },
      specifications: {
        ...listing.specifications,
        bedrooms: 3,
        bathrooms: 2,
        builtUpAreaSqft: 1450,
        furnishing: 'semi_furnished',
      },
      amenities: ['Lift', ' ', 'Power Backup'],
      pricing: { ...listing.pricing, salePricePaise: 85_00_000_00, isPriceNegotiable: true },
    });

    expect(body).toMatchObject({
      bedrooms: 3,
      bathrooms: 2,
      builtUpAreaSqft: 1450,
      furnishing: 'semi_furnished',
      possessionStatus: 'under_construction',
      amenities: ['Lift', 'Power Backup'],
      salePricePaise: 85_00_000_00,
      isPriceNegotiable: true,
    });
  });

  test('"upcoming" is sent as under construction — the API has no third state', () => {
    const listing = draft('sale');
    const body = sent({
      ...listing,
      basicDetails: { ...listing.basicDetails, constructionStatus: 'upcoming' },
    });

    expect(body.possessionStatus).toBe('under_construction');
  });

  test('a rental sends deposit and date, and no sale price or possession', () => {
    const listing = draft('rent');
    const body = sent({
      ...listing,
      basicDetails: { ...listing.basicDetails, constructionStatus: 'ready' },
      pricing: {
        ...listing.pricing,
        salePricePaise: 50_00_000_00,
        monthlyRentPaise: 25_000_00,
        securityDepositPaise: 1_00_000_00,
        availableFromDate: '2026-11-01',
      },
    });

    expect(body).toMatchObject({
      monthlyRentPaise: 25_000_00,
      securityDepositPaise: 1_00_000_00,
      availableFrom: '2026-11-01',
    });
    expect(body).not.toHaveProperty('salePricePaise');
    expect(body).not.toHaveProperty('possessionStatus');
  });

  test('a zero typed into a count is not sent as a fact', () => {
    const listing = draft('sale');
    const body = sent({
      ...listing,
      specifications: { ...listing.specifications, bathrooms: 0, builtUpAreaSqft: 0 },
    });

    expect(body).not.toHaveProperty('bathrooms');
    expect(body).not.toHaveProperty('builtUpAreaSqft');
  });

  test('zero bedrooms is a 1 RK, and is sent', () => {
    const listing = draft('rent');
    const body = sent({ ...listing, specifications: { ...listing.specifications, bedrooms: 0 } });

    expect(body).toMatchObject({ bedrooms: 0 });
  });

  test('parking is sent only once the agent picks it', () => {
    const listing = draft('sale');
    expect(sent(listing)).not.toHaveProperty('parking');

    const legacy = { ...listing.specifications, parking: 'covered' } as unknown as typeof listing.specifications;
    expect(sent({ ...listing, specifications: legacy })).not.toHaveProperty('parking');

    expect(
      sent({ ...listing, specifications: { ...listing.specifications, parking: 'both' } }),
    ).toMatchObject({ parking: 'both' });
  });
});
