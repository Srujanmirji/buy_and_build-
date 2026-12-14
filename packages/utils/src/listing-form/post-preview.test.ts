import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, newPgRoom, type OwnerListingDraft } from './post-property.ts';
import { listingStrength, previewListing } from './post-preview.ts';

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

test('listing strength starts low for an empty draft and says what to add first', () => {
  const { percent, tips } = listingStrength(EMPTY_DRAFT, 0);

  assert.equal(percent, 0);
  assert.equal(tips.length, 2);
  assert.match(tips[0] ?? '', /photo/i);
});

test('listing strength rises as the owner fills it in, and reaches 100 when everything is there', () => {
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

  assert.ok(partial > 0);
  assert.ok(partial < complete.percent);
  assert.deepEqual(complete, { percent: 100, tips: [] });
});

test('listing strength asks a plot for neither bedrooms nor furnishing', () => {
  const { tips } = listingStrength({ ...FLAT, category: 'plot', propertyType: 'plot', purpose: 'sale' }, 0);

  assert.doesNotMatch(tips.join(' '), /bedroom|furnish/i);
});

test('the preview card shows the draft as buyers will see it, cover photo first', () => {
  const listing = previewListing({ ...FLAT, bedrooms: '2', area: '950' }, 'blob:cover');

  assert.equal(listing.title, '2 BHK flat for rent in Vidyanagar');
  assert.equal(listing.purpose, 'rent');
  assert.equal(listing.monthlyRentPaise, 15_000_00);
  assert.equal(listing.salePricePaise, null);
  assert.equal(listing.bedrooms, 2);
  assert.equal(listing.builtUpAreaSqft, 950);
  assert.equal(listing.localityPublic, 'Vidyanagar');
  assert.equal(listing.city, 'Dharwad');
  assert.equal(listing.coverImageUrl, 'blob:cover');
});

test('the preview card measures a plot by its plot area', () => {
  const listing = previewListing({ ...FLAT, category: 'plot', propertyType: 'plot', purpose: 'sale', area: '2400' }, null);

  assert.equal(listing.plotAreaSqft, 2400);
  assert.equal(listing.builtUpAreaSqft, null);
  assert.equal(listing.salePricePaise, 15_000_00);
});

test('the preview card uses the title the owner typed over the suggested one', () => {
  assert.equal(previewListing({ ...FLAT, title: 'Sunny flat near the park' }, null).title, 'Sunny flat near the park');
});

test('the live preview of a PG shows who it is for and its cheapest bed', () => {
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

  assert.equal(card.pgFor, 'women');
  assert.equal(card.monthlyRentPaise, 800_000);
});
