import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import { areaAsk, areaModel, placeSlug } from './areaModel.ts';

const home = {
  purpose: 'sale',
  propertyType: 'villa',
  city: 'Hubballi',
  localityPublic: 'Keshwapur',
  builtUpAreaSqft: 2850,
  salePricePaise: 1_850_000_000,
  monthlyRentPaise: null,
  isAvailable: true,
} as PublicListing;

const place = {
  city: 'Hubballi',
  locality: 'Keshwapur',
  total: 5,
  saleCount: 3,
  rentCount: 2,
  medianPricePerSqftPaise: 605_000,
  medianMonthlyRentPaise: null,
} as PlaceSummary;

test('the slug is the one the server builds', () => {
  assert.equal(placeSlug(' Gokul Road. '), 'gokul-road');
  assert.equal(placeSlug('Delhi NCR'), 'delhi-ncr');
  assert.equal(placeSlug('ಹುಬ್ಬಳ್ಳಿ'), '');
});

test('only a home for sale or rent with a locality asks', () => {
  assert.deepEqual(areaAsk(home), { citySlug: 'hubballi', localitySlug: 'keshwapur' });
  assert.equal(areaAsk({ ...home, localityPublic: ' ' }), null);
  assert.equal(areaAsk({ ...home, propertyType: 'plot' }), null);
  assert.equal(areaAsk({ ...home, propertyType: 'pg', purpose: 'rent' }), null);
});

test('a home above the middle price is set beside it, with the counts', () => {
  const model = areaModel(home, place);
  assert.equal(model?.headline, '7% above the middle price here');
  assert.deepEqual(model?.middle, { amount: '₹6,050', paise: 605_000 });
  assert.deepEqual(model?.own, { amount: '₹6,491', paise: 649_123 });
  assert.deepEqual(
    model?.counts.map((count) => `${count.value} ${count.label}`),
    ['5 Listed here', '3 For sale', '2 For rent'],
  );
  assert.match(model?.about ?? '', /per sq ft.*for sale in Keshwapur.*that give an area/);
});

test('without enough homes on the server there is nothing to show', () => {
  assert.equal(areaModel(home, { ...place, medianPricePerSqftPaise: null }), null);
  assert.equal(areaModel({ ...home, purpose: 'rent' }, place), null);
});

test('this home is left out where the two figures would not be alike', () => {
  const noArea = areaModel({ ...home, builtUpAreaSqft: null }, place);
  assert.equal(noArea?.own, null);
  assert.equal(noArea?.headline, 'The middle price here');
  assert.equal(areaModel({ ...home, isAvailable: false }, place)?.own, null);
});

test('rent is compared by the month, but not for a room or a share', () => {
  const rented = {
    ...home,
    purpose: 'rent',
    monthlyRentPaise: 1_800_000,
    salePricePaise: null,
  } as PublicListing;
  const rentals = { ...place, rentCount: 4, medianMonthlyRentPaise: 2_000_000 };
  const model = areaModel(rented, rentals);
  assert.equal(model?.headline, '10% below the middle rent here');
  assert.deepEqual(model?.own, { amount: '₹18,000', paise: 1_800_000 });
  assert.match(model?.about ?? '', /a month.*4 rentals listed in Keshwapur/);
  assert.equal(areaModel({ ...rented, occupancy: 'flatmates' }, rentals)?.own, null);
  assert.equal(
    areaModel({ ...rented, monthlyRentPaise: 2_010_000 }, rentals)?.headline,
    'Close to the middle rent here',
  );
});

test('the area is chosen as the server chooses it: built-up, super built-up, carpet', () => {
  const bare = { ...home, builtUpAreaSqft: null };
  assert.equal(areaModel({ ...bare, superBuiltUpAreaSqft: 3000 }, place)?.own?.paise, 616_667);
  assert.equal(areaModel({ ...bare, carpetAreaSqft: 2000 }, place)?.own?.paise, 925_000);
});
