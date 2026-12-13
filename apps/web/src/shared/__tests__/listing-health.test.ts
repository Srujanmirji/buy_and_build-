import { describe, expect, it } from 'vitest';
import type { Listing } from '@buybuild/contracts/types';
import { listingHealth } from '@buybuild/utils/listing-form/listing-health';

/** The strength bar on an owner's own listing. */
const FULL = {
  photoCount: 4,
  descriptionLength: 120,
  hasArea: true,
  hasBedrooms: true,
  hasDeposit: true,
  hasAvailableFrom: true,
  hasPossession: false,
};

const RENTAL = {
  id: 'l1',
  listingCode: 'PROP-1',
  title: '2 BHK',
  purpose: 'rent',
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580031',
  furnishing: 'semi_furnished',
  monthlyRentPaise: 15_000_00,
  completeness: FULL,
} as Listing;

describe('listing health', () => {
  it('is complete, with nothing left to add, when everything is filled in', () => {
    expect(listingHealth(RENTAL)).toEqual({ percent: 100, tips: [] });
  });

  it('says what to add next, photos first, two at most', () => {
    const health = listingHealth({
      ...RENTAL,
      completeness: { ...FULL, photoCount: 0, descriptionLength: 0, hasDeposit: false },
    });

    expect(health?.percent).toBeLessThan(100);
    expect(health?.tips).toHaveLength(2);
    expect(health?.tips[0]).toMatchObject({ fix: 'photos' });
  });

  it('asks a plot for no bedrooms or furnishing', () => {
    const health = listingHealth({
      ...RENTAL,
      purpose: 'sale',
      propertyType: 'plot',
      salePricePaise: 50_00_000_00,
      furnishing: null,
      completeness: { ...FULL, hasBedrooms: false, hasDeposit: false, hasAvailableFrom: false, hasPossession: true },
    });

    expect(health).toEqual({ percent: 100, tips: [] });
  });

  it('shows nothing for a listing that is sold, taken down or archived', () => {
    for (const status of ['unavailable', 'rejected', 'archived']) {
      expect(listingHealth({ ...RENTAL, status })).toBeNull();
    }
  });

  it('shows nothing when the list did not say how complete it is', () => {
    expect(listingHealth({ ...RENTAL, completeness: undefined })).toBeNull();
  });
});
