import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, newPgRoom, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { listingStrength, previewListing } from '../post-preview';

const FLAT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  purpose: 'rent',
  category: 'residential',
  propertyType: 'apartment',
  pincode: '580031',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15,000',
};

describe('listing strength', () => {
  it('starts low for an empty draft and says what to add first', () => {
    const { percent, tips } = listingStrength(EMPTY_DRAFT, 0);

    expect(percent).toBe(0);
    expect(tips).toHaveLength(2);
    expect(tips[0]).toMatch(/photo/i);
  });

  it('rises as the owner fills it in, and reaches 100 when everything is there', () => {
    const partial = listingStrength(FLAT, 0).percent;
    const complete = listingStrength(
      {
        ...FLAT,
        area: '950',
        bedrooms: '2',
        furnishing: 'semi_furnished',
        deposit: '45,000',
        availableFrom: '2026-12-01',
        description: 'Second floor flat with morning light, a covered parking spot and a quiet lane.',
      },
      4,
    );

    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(complete.percent);
    expect(complete).toEqual({ percent: 100, tips: [] });
  });

  it('asks a plot for neither bedrooms nor furnishing', () => {
    const { tips } = listingStrength({ ...FLAT, category: 'plot', propertyType: 'plot', purpose: 'sale' }, 0);

    expect(tips.join(' ')).not.toMatch(/bedroom|furnish/i);
  });
});

describe('the preview card', () => {
  it('shows the draft as buyers will see it, cover photo first', () => {
    const listing = previewListing({ ...FLAT, bedrooms: '2', area: '950' }, 'blob:cover');

    expect(listing).toMatchObject({
      title: '2 BHK flat for rent in Vidyanagar',
      purpose: 'rent',
      monthlyRentPaise: 15_000_00,
      salePricePaise: null,
      bedrooms: 2,
      builtUpAreaSqft: 950,
      localityPublic: 'Vidyanagar',
      city: 'Dharwad',
      coverImageUrl: 'blob:cover',
    });
  });

  it('measures a plot by its plot area', () => {
    const listing = previewListing({ ...FLAT, category: 'plot', propertyType: 'plot', purpose: 'sale', area: '2400' }, null);

    expect(listing).toMatchObject({ plotAreaSqft: 2400, builtUpAreaSqft: null, salePricePaise: 15_000_00 });
  });

  it('uses the title the owner typed over the suggested one', () => {
    expect(previewListing({ ...FLAT, title: 'Sunny flat near the park' }, null).title).toBe('Sunny flat near the park');
  });
});

describe('the live preview of a PG', () => {
  it('shows who it is for and its cheapest bed', () => {
    const pg: OwnerListingDraft = {
      ...FLAT,
      category: 'pg',
      propertyType: 'pg',
      price: '',
      pgFor: 'women',
      pgRooms: [
        { ...newPgRoom('1'), rent: '12,000' },
        { ...newPgRoom('2'), rent: '8,000' },
      ],
    };

    const card = previewListing(pg, null);

    expect(card.pgFor).toBe('women');
    expect(card.monthlyRentPaise).toBe(800_000);
  });
});
