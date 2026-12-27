import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { homeWords, newestHomes } from './homeListings.ts';

const NOW = new Date('2026-12-24T12:00:00Z');
const home = (patch: Partial<PublicListing>): PublicListing =>
  ({
    listingCode: 'A',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    ...patch,
  }) as PublicListing;

test('the newest home with a photo opens Home, and the next three follow it', () => {
  const plain = home({ listingCode: 'P', publishedAt: '2026-12-23T00:00:00Z' });
  const photo = home({
    listingCode: 'Q',
    publishedAt: '2026-12-22T00:00:00Z',
    coverImageUrl: 'q.jpg',
  });
  const older = home({
    listingCode: 'R',
    publishedAt: '2026-12-20T00:00:00Z',
    coverImageUrl: 'r.jpg',
  });
  const undated = home({ listingCode: 'S', publishedAt: null });
  const extra = home({ listingCode: 'T', publishedAt: null });
  const { featured, others } = newestHomes([undated, older, photo, plain, extra]);
  assert.equal(featured, photo);
  assert.deepEqual(others, [plain, older, undated]);
});

test('a shop or a plot never opens Home over a home, but does when there is nothing else', () => {
  const shop = home({
    listingCode: 'P',
    propertyType: 'commercial_shop',
    publishedAt: '2026-12-23T00:00:00Z',
    coverImageUrl: 'p.jpg',
  });
  const land = home({
    listingCode: 'Q',
    propertyType: 'plot',
    publishedAt: '2026-12-22T00:00:00Z',
    coverImageUrl: 'q.jpg',
  });
  const flat = home({
    listingCode: 'R',
    publishedAt: '2026-12-20T00:00:00Z',
    coverImageUrl: 'r.jpg',
  });
  const plain = home({ listingCode: 'S', publishedAt: '2026-12-21T00:00:00Z' });
  assert.deepEqual(newestHomes([shop, land, plain, flat]), {
    featured: flat,
    others: [shop, land, plain],
  });
  assert.equal(newestHomes([shop, plain]).featured, plain);
  assert.equal(newestHomes([land, shop]).featured, shop);
});

test('a home for sale opens Home before a newer one to rent, because Buy is chosen above it', () => {
  const rental = home({
    listingCode: 'P',
    purpose: 'rent',
    publishedAt: '2026-12-23T00:00:00Z',
    coverImageUrl: 'p.jpg',
  });
  const sale = home({
    listingCode: 'Q',
    publishedAt: '2026-12-20T00:00:00Z',
    coverImageUrl: 'q.jpg',
  });
  assert.deepEqual(newestHomes([rental, sale]), { featured: sale, others: [rental] });
  assert.equal(newestHomes([rental]).featured, rental);
});

test('without photos the newest home opens it, and without homes nothing does', () => {
  const only = home({});
  assert.deepEqual(newestHomes([only]), { featured: only, others: [] });
  assert.deepEqual(newestHomes([]), { featured: null, others: [] });
});

test('a home for sale reads in its own words', () => {
  const words = homeWords(
    home({ bedrooms: 3, salePricePaise: 1_24_00_000_00, builtUpAreaSqft: 1640 }),
    NOW,
  );
  assert.deepEqual(words, {
    price: '₹1.24 Cr',
    home: '3 BHK flat, 1,640 sq ft',
    place: 'Gokul Road',
    featured: '3 BHK flat, Gokul Road',
  });
});

test('whether a home is ready follows the place, with no middle dot', () => {
  const words = homeWords(
    home({ propertyType: 'independent_house', bedrooms: 3, possessionStatus: 'ready' }),
    NOW,
  );
  assert.equal(words.place, 'Gokul Road, ready to move');
  assert.equal(words.featured, '3 BHK house, Gokul Road, ready to move');
  assert.equal(words.home, '3 BHK house');
});

test('a rental says when it is free, only when the poster did', () => {
  const rental = { purpose: 'rent', monthlyRentPaise: 18_000_00, localityPublic: ' ' } as const;
  const words = homeWords(home({ ...rental, bedrooms: 2, availableFrom: '2026-12-01' }), NOW);
  assert.equal(words.price, '₹18,000 a month');
  assert.equal(words.featured, '2 BHK flat, Hubballi, available now');
  assert.match(
    homeWords(home({ ...rental, availableFrom: '2027-01-15' }), NOW).place,
    /^Hubballi, available from 1[45] Jan 2027$/,
  );
  assert.equal(homeWords(home(rental), NOW).place, 'Hubballi');
});

test('a plot and a PG are named without bedrooms', () => {
  const plot = homeWords(home({ propertyType: 'plot', plotAreaSqft: 1200 }), NOW);
  assert.equal(plot.featured, 'Plot or land, Gokul Road');
  assert.equal(plot.home, 'Plot or land, 1,200 sq ft');
  assert.equal(
    homeWords(home({ propertyType: 'pg', pgFor: 'women' }), NOW).featured,
    'PG for women, Gokul Road',
  );
});
