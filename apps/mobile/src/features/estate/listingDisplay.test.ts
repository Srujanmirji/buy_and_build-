import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  FURNISHING_ITEM_MAX,
  cardHeadline,
  cardMeta,
  dealLabel,
  photoUrls,
  detailFacts,
  houseRules,
  rentTerms,
  pricePerSqft,
  furnishedItems,
  furnishingLabel,
  isListingPublic,
  listingFacts,
  listingPlace,
  listingPrice,
  listingSpecs,
  listingStatusLabel,
  mapsUrl,
  priceParts,
  propertyTypeLabel,
  sellerBadge,
  withItemCount,
} from './listingDisplay.ts';

const listing = (over: Partial<PublicListing> = {}): PublicListing => ({
  id: 'l1',
  listingCode: 'PROP-2026-580608',
  title: 'Villa in Vidyanagar',
  purpose: 'sale',
  propertyType: 'villa',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-09-01T00:00:00.000Z',
  salePricePaise: 8_800_000_000,
  ...over,
});

test('a sale quotes its price', () => {
  assert.equal(listingPrice(listing()), '₹8.8 Cr');
});

test('a rental quotes its rent per month', () => {
  assert.equal(
    listingPrice(listing({ purpose: 'rent', salePricePaise: null, monthlyRentPaise: 2_500_000 })),
    '₹25,000/month',
  );
});

test('no price says so, rather than showing zero', () => {
  assert.equal(listingPrice(listing({ salePricePaise: null })), 'Price on request');
  assert.equal(
    listingPrice(listing({ purpose: 'rent', monthlyRentPaise: null })),
    'Rent on request',
  );
});

test('facts show only what was filled in', () => {
  // How every listing in production looks today: a type and nothing else.
  assert.deepEqual(listingFacts(listing()), ['Villa or independent house']);

  assert.deepEqual(
    listingFacts(listing({ propertyType: 'apartment', bedrooms: 3, builtUpAreaSqft: 1450 })),
    ['Apartment', '3 BHK', '1,450 sq ft'],
  );
});

test('a zero is not a fact', () => {
  // "0 BHK" on a plot reads as a broken listing, not as land.
  assert.deepEqual(
    listingFacts(listing({ propertyType: 'plot', bedrooms: 0, builtUpAreaSqft: 0 })),
    ['Plot or land'],
  );
});

test('the place is the public locality, never more', () => {
  assert.equal(listingPlace(listing()), 'Vidyanagar, Hubballi');
  assert.equal(listingPlace(listing({ localityPublic: ' ' })), 'Hubballi');
});

test('every property type the API can send has a label', () => {
  for (const id of [
    'apartment',
    'villa',
    'plot',
    'commercial_office',
    'commercial_shop',
    'warehouse',
    'industrial',
    'agricultural',
  ] as const) {
    assert.notEqual(propertyTypeLabel(id), id, id);
  }
});

test('an owner sees every status in words', () => {
  assert.equal(listingStatusLabel('published'), 'Live');
  assert.equal(listingStatusLabel('rejected'), 'Taken down');
  assert.equal(listingStatusLabel('changes_required'), 'Changes needed');
});

test('a status the app does not know is shown as itself, not mislabelled', () => {
  assert.equal(listingStatusLabel('archived_by_admin'), 'archived by admin');
});

test('only a published listing has a public page to open', () => {
  assert.equal(isListingPublic('published'), true);
  for (const status of ['draft', 'pending_review', 'rejected', 'paused']) {
    assert.equal(isListingPublic(status), false, status);
  }
});

test('the seller badge says only what was checked', () => {
  assert.deepEqual(sellerBadge(listing({ listedBy: 'owner' })), {
    label: 'Posted by Owner',
    kind: 'owner',
    isVerified: false,
  });
  assert.deepEqual(sellerBadge(listing({ listedBy: 'owner', postedByVerifiedOwner: true })), {
    label: 'Verified Owner · ID checked',
    kind: 'owner_verified',
    isVerified: true,
  });
  assert.deepEqual(
    sellerBadge(
      listing({ listedBy: 'agent', postedByApprovedAgent: true, postedByBnbVerifiedAgent: true }),
    ),
    { label: 'Checked by Buy N Build', kind: 'bnb_verified_agent', isVerified: true },
  );
  assert.deepEqual(sellerBadge(listing({ listedBy: 'builder', postedByApprovedAgent: true })), {
    label: 'Posted by Builder',
    kind: 'builder',
    isVerified: false,
  });
  assert.deepEqual(sellerBadge(listing({ listedBy: 'agent' })), {
    label: 'Posted by Agent',
    kind: 'agent',
    isVerified: false,
  });
  assert.equal(sellerBadge(listing({ listedBy: undefined })), null);
});

test('furnishing lists only what comes with it, counted', () => {
  const furnished = listing({
    furnishing: 'semi_furnished',
    furnishingItems: { fan: 3, ac: 1, tv: 0 },
  });
  assert.equal(furnishingLabel(furnished), 'Semi-furnished');
  assert.deepEqual(furnishedItems(furnished), ['3 × Fan', 'AC']);
  assert.deepEqual(furnishedItems(listing()), []);
});

test('a map link needs both coordinates', () => {
  assert.equal(
    mapsUrl(listing({ latitude: 15.432228, longitude: 75.0123 })),
    'https://www.google.com/maps/search/?api=1&query=15.432228,75.0123',
  );
  assert.equal(mapsUrl(listing({ latitude: 15.4 })), null);
});

test('counting items never mutates, caps at the limit, and drops zeros', () => {
  const start = { fan: 2 };
  assert.deepEqual(withItemCount(start, 'ac', 1), { fan: 2, ac: 1 });
  assert.deepEqual(withItemCount(start, 'fan', 0), {});
  assert.deepEqual(withItemCount(start, 'fan', 99), { fan: FURNISHING_ITEM_MAX });
  assert.deepEqual(start, { fan: 2 });
});

test('the card always has its six facts, a dash where one was not given', () => {
  const specs = listingSpecs(
    listing({
      bedrooms: 2,
      bathrooms: 2,
      builtUpAreaSqft: 1000,
      furnishing: 'fully_furnished',
      facing: 'north_east',
      propertyFloor: 2,
      totalFloors: 4,
      parking: 'both',
    }),
  );
  assert.deepEqual(
    specs.map((spec) => [spec.label, spec.value]),
    [
      ['Config', '2 BHK + 2 Bath'],
      ['Area', '1,000 sq ft'],
      ['Furnishing', 'Fully furnished'],
      ['Facing', 'North east facing'],
      ['Floor', '2nd of 4'],
      ['Parking', 'Car and two-wheeler'],
    ],
  );
  assert.deepEqual(
    listingSpecs(listing({ propertyFloor: 0 })).map((spec) => spec.value),
    [null, null, null, null, 'Ground', null],
  );
});

test('rent prices carry their period apart from the amount', () => {
  assert.deepEqual(priceParts(listing({ purpose: 'rent', monthlyRentPaise: 399_900 })), {
    amount: '₹3,999',
    per: 'a month',
  });
  assert.deepEqual(priceParts(listing({ salePricePaise: null })), {
    amount: 'Price on request',
    per: null,
  });
});

test('a card leads with what it is, and only what was filled in', () => {
  assert.equal(
    cardHeadline(listing({ propertyType: 'apartment', bedrooms: 3, builtUpAreaSqft: 1540 })),
    '3 BHK apartment · 1,540 sq ft',
  );
  assert.equal(cardHeadline(listing({ propertyType: 'plot' })), 'Plot or land');
  assert.equal(cardHeadline(listing({ propertyType: 'pg', pgFor: 'women' })), 'PG for women');
});

test('price per sq ft is for sales with an area, in whole rupees', () => {
  assert.equal(
    pricePerSqft(listing({ salePricePaise: 620_000_000, builtUpAreaSqft: 1540 })),
    '₹4,026 / sq ft',
  );
  assert.equal(
    pricePerSqft(listing({ purpose: 'rent', monthlyRentPaise: 2_200_000, builtUpAreaSqft: 900 })),
    null,
  );
  assert.equal(pricePerSqft(listing({ builtUpAreaSqft: null })), null);
});

test('the quiet line says where, readiness and who posted when', () => {
  const now = new Date('2026-09-03T12:00:00.000Z');
  assert.equal(
    cardMeta(listing({ possessionStatus: 'ready', listedBy: 'owner' }), now),
    'Vidyanagar, Hubballi · Ready to move · Owner, 2 days ago',
  );
});

test('fact tiles show only what the poster filled in', () => {
  const facts = detailFacts(
    listing({
      purpose: 'rent',
      bedrooms: 2,
      propertyFloor: 2,
      totalFloors: 4,
      monthlyRentPaise: 2_800_000,
    }),
  );
  assert.deepEqual(
    facts.map((fact) => fact.label),
    ['Bedrooms', 'Floor'],
  );
  assert.equal(facts[1]?.value, '2 of 4');
});

test('the RERA number is a fact tile only when the poster gave one, and never on the card', () => {
  const building = listing({
    possessionStatus: 'under_construction',
    reraNumber: 'PRM/KA/RERA/1251',
  });
  assert.deepEqual(
    detailFacts(building).find((fact) => fact.label === 'RERA'),
    { label: 'RERA', value: 'PRM/KA/RERA/1251' },
  );
  assert.equal(
    detailFacts(listing({ reraNumber: null })).some((fact) => fact.label === 'RERA'),
    false,
  );
  assert.equal(cardMeta(building, new Date('2026-09-03T12:00:00.000Z')).includes('PRM'), false);
});

test('a rental lists its deposit and maintenance; a sale lists neither', () => {
  assert.equal(
    rentTerms({ purpose: 'rent', securityDepositPaise: 5_600_000, maintenancePaise: 200_000 }),
    'Deposit ₹56,000 · Maintenance ₹2,000/month',
  );
  assert.equal(rentTerms({ purpose: 'sale', securityDepositPaise: 5_600_000 }), null);
});

test('house rules say only what the owner said', () => {
  assert.equal(
    houseRules({ preferredTenants: ['family'], petsAllowed: true }),
    'Families · Pets allowed',
  );
  assert.equal(houseRules({}), null);
  assert.equal(dealLabel({ purpose: 'rent', propertyType: 'pg' }), 'PG');
});

test('photos come cover first, and fall back to the cover alone', () => {
  const photos = [
    { id: 'a', url: '/p/a.jpg', isCover: false, kind: 'photo' as const, tag: null },
    { id: 'b', url: '/p/b.jpg', isCover: true, kind: 'photo' as const, tag: null },
  ];
  assert.deepEqual(photoUrls({ photos }, 'https://api.example'), [
    'https://api.example/p/b.jpg',
    'https://api.example/p/a.jpg',
  ]);
  assert.deepEqual(photoUrls({ coverImageUrl: '/p/c.jpg' }, 'https://api.example'), [
    'https://api.example/p/c.jpg',
  ]);
  assert.deepEqual(photoUrls({}, 'https://api.example'), []);
});

test('a listing with only a carpet or super built-up area still shows an area and a rate', () => {
  const carpetOnly = listing({
    propertyType: 'apartment',
    salePricePaise: 90_000_000,
    builtUpAreaSqft: null,
    carpetAreaSqft: 900,
  });
  assert.ok(listingFacts(carpetOnly).includes('900 sq ft'));
  assert.equal(pricePerSqft(carpetOnly), '\u20b91,000 / sq ft');
  assert.ok(
    listingFacts(listing({ builtUpAreaSqft: null, superBuiltUpAreaSqft: 1200 })).includes(
      '1,200 sq ft',
    ),
  );
});
