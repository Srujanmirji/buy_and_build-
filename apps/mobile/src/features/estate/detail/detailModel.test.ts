import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  amenityNames,
  aboutRows,
  contactPoster,
  contactTitle,
  contactWords,
  isOwnerVerified,
  keyFacts,
  moreRows,
  moveInCost,
  ownerCard,
  ownTitle,
  pageTitle,
  pgOnly,
  placeLine,
  priceNote,
  ruleMarks,
  ruleRows,
  saleCost,
  spaceSections,
  staysInHome,
  tenantNames,
  visitsSection,
} from './detailModel.ts';

const NOW = new Date('2026-12-25T12:00:00+05:30');

const home = (over: Partial<PublicListing> = {}): PublicListing =>
  ({
    listingCode: 'BNB1',
    title: 'Villa',
    purpose: 'sale',
    propertyType: 'villa',
    isAvailable: true,
    listedBy: 'owner',
    publishedAt: '2026-12-23T10:00:00+05:30',
    localityPublic: 'Keshwapur',
    city: 'Hubballi',
    salePricePaise: 1_850_000_000,
    builtUpAreaSqft: 2850,
    bedrooms: 4,
    bathrooms: 4,
    facing: 'east',
    legalDocs: { khata: 'a_khata', saleDeed: true },
    ...over,
  }) as unknown as PublicListing;

const labels = (rows: readonly { label: string }[]) => rows.map((row) => row.label);

test('under the name stand the city and when it was posted', () => {
  assert.equal(placeLine(home({ pincode: '580023' }), NOW), 'Hubballi 580023. Posted 2 days ago');
  assert.equal(placeLine(home({ publishedAt: undefined }), NOW), 'Hubballi');
});

test('plots and offices have the drawn short names', () => {
  assert.equal(pageTitle(home({ propertyType: 'plot', bedrooms: null })), 'Plot, Keshwapur');
  assert.equal(
    pageTitle(home({ propertyType: 'commercial_office', bedrooms: null })),
    'Office, Keshwapur',
  );
  assert.equal(pageTitle(home()), '4 BHK villa, Keshwapur');
});

test('beside the price stands what it is for, and nothing when there is no price', () => {
  assert.equal(priceNote(home()), '₹6,491 a sq ft');
  assert.equal(priceNote(home({ purpose: 'rent', monthlyRentPaise: 2_800_000 })), 'a month');
  assert.equal(
    priceNote(home({ purpose: 'rent', propertyType: 'pg', monthlyRentPaise: 650_000 })),
    'a bed, a month',
  );
  assert.equal(priceNote(home({ purpose: 'rent', monthlyRentPaise: null })), null);
  assert.equal(priceNote(home({ salePricePaise: null })), null);
});

test('the figures follow the kind, and only what was given', () => {
  assert.deepEqual(labels(keyFacts(home({ possessionStatus: 'ready' }))), [
    'Bedrooms',
    'Bathrooms',
    'Square feet',
    'Facing',
    'Possession',
  ]);
  const one = home({ bedrooms: 1, bathrooms: 1 });
  const facts = [...keyFacts(one), ...moreRows(one, NOW, false)];
  assert.deepEqual(
    labels(facts).filter((label) => /^(Bed|Bath)room/.test(label)),
    ['Bedroom', 'Bathroom'],
  );
  const plot = home({
    propertyType: 'plot',
    bedrooms: null,
    plotLengthFt: 40,
    plotBreadthFt: 30,
    floorsAllowed: 3,
  });
  assert.deepEqual(labels(keyFacts(plot)), ['Plot size', 'Facing', 'Floors allowed']);
  assert.deepEqual(keyFacts(home({ propertyType: 'pg', purpose: 'rent' })), []);
});

test('what it costs to move in is added up only when every part falls due then', () => {
  const rent = {
    purpose: 'rent',
    monthlyRentPaise: 1_800_000,
    securityDepositPaise: 10_000_000,
    maintenancePaise: 150_000,
  } as const;
  assert.equal(moveInCost(home(rent))?.total, '₹1,19,500');
  assert.deepEqual(labels(moveInCost(home(rent))?.rows ?? []), [
    'Deposit',
    'First month of rent',
    'Maintenance a month',
  ]);
  assert.equal(moveInCost(home({ ...rent, maintenancePeriod: 'yearly' }))?.total, null);
  assert.equal(moveInCost(home({ ...rent, isMaintenanceIncluded: true }))?.total, '₹1,18,000');
  assert.equal(moveInCost(home({ ...rent, monthlyRentPaise: null }))?.total, null);
  assert.equal(moveInCost(home()), null);
});

test('the reveal sentence says what is shared and what it costs, with no number in it', () => {
  assert.equal(
    contactWords({ kind: 'can_reveal', remaining: 5, quota: 5, isFree: false }, 'the owner'),
    'Revealing shares your name and number with the owner, so they can call you back. This uses 1 of your 5 free reveals.',
  );
  assert.equal(
    contactWords({ kind: 'can_reveal', remaining: 1, quota: 5, isFree: false }, 'the owner'),
    'Revealing shares your name and number with the owner, so they can call you back. This uses your last free reveal this month.',
  );
  assert.equal(
    contactWords({ kind: 'signed_out' }, 'the owner'),
    "Sign in to see the owner's number. It's free.",
  );
});

test('the words name whoever posted it, and the owner when that is not said', () => {
  assert.equal(contactPoster(home({ listedBy: 'agent' })), 'agent');
  assert.equal(contactPoster(home({ listedBy: 'builder' })), 'builder');
  assert.equal(contactPoster(home({ listedBy: undefined })), 'owner');
  assert.match(contactWords({ kind: 'loading' }, 'the agent'), /with the agent,/);
  assert.equal(contactTitle({ kind: 'signed_out' }), 'The number is locked');
  assert.equal(contactTitle({ kind: 'can_reveal', remaining: 0, quota: 5, isFree: true }), 'You have seen this number');
  assert.match(contactWords({ kind: 'signed_out' }, 'the builder'), /the builder's number/);
});

test('no fact is said twice, and none is lost', () => {
  const given = {
    possessionStatus: 'ready',
    propertyFloor: 2,
    totalFloors: 4,
    furnishing: 'semi_furnished',
    propertyAgeYears: 3,
  } as const;
  const more = labels(moreRows(home(given), NOW, false));
  for (const label of ['Khata', 'Facing', 'Price per sq ft', 'Posted'])
    assert.equal(more.includes(label), false, label);
  for (const label of ['Floor', 'Furnishing', 'Age', 'Listed as'])
    assert.equal(more.includes(label), true, label);
  const office = home({
    propertyType: 'commercial_office',
    passengerLifts: 2,
    pantry: undefined,
    hasFireNoc: true,
    isPreLeased: true,
  });
  assert.deepEqual(
    spaceSections(office).map((section) => section.title),
    ['Inside the office', 'The building', 'Safety'],
  );
  const rest = labels(moreRows(office, NOW, false));
  assert.equal(rest.includes('Fire NOC'), false);
  assert.equal(rest.includes('Pre-leased'), true);
});

test('what stays is kept for a sale too, without the word a rental is drawn with', () => {
  const furnished = { furnishing: 'semi_furnished', furnishingItems: { fan: 2 } } as const;
  assert.deepEqual(staysInHome(home(furnished)), { title: null, items: ['2 × Fan'] });
  assert.equal(staysInHome(home({ ...furnished, purpose: 'rent' }))?.title, 'Semi-furnished');
  assert.equal(staysInHome(home()), null);
});

test('a plot keeps its papers in their own section, said once to be the owner’s word', () => {
  const plot = home({ propertyType: 'plot', bedrooms: null, reraApproved: true });
  const section = visitsSection(plot);
  assert.equal(section?.note, 'Khata, papers and RERA are as stated by the owner.');
  assert.equal(section?.rows.find((row) => row.label === 'RERA approved layout')?.value, 'Yes');
  assert.equal(labels(moreRows(plot, NOW, false)).includes('RERA approved layout'), false);
});

test('a rental says who it is for in tags, and a PG its rules in marks', () => {
  const rent = home({ purpose: 'rent', preferredTenants: ['family'], petsAllowed: false });
  assert.deepEqual(tenantNames(rent), ['Families']);
  assert.deepEqual(labels(ruleRows(rent)), ['Pets']);
  const pg = home({
    purpose: 'rent',
    propertyType: 'pg',
    guestsAllowed: false,
    petsAllowed: true,
    noticeMonths: 1,
  });
  assert.deepEqual(
    ruleMarks(pg).map((mark) => [mark.label, mark.isAllowed]),
    [
      ['No overnight guests', false],
      ['Pets allowed', true],
    ],
  );
  assert.deepEqual(labels(ruleRows(pg)), ['Notice period']);
  assert.deepEqual(tenantNames(home()), []);
  assert.deepEqual(
    labels(aboutRows(home({ propertyType: 'pg', purpose: 'rent', pgName: 'Sneha PG' }))),
    ['Name of the PG'],
  );
  assert.deepEqual(aboutRows(rent), []);
});

test('the owner card needs a name, and takes its initials', () => {
  assert.equal(ownerCard(home({ sellerName: null })), null);
  assert.deepEqual(
    ownerCard(home({ sellerName: 'Meena S.', sellerSince: '2026-10-02T00:00:00Z' })),
    {
      name: 'Meena S.',
      initials: 'MS',
      line: 'Owner, on Buy N Build since Oct 2026',
    },
  );
});

test('the maintenance row says how often it is billed', () => {
  const billed = (maintenancePeriod: PublicListing['maintenancePeriod']) =>
    moveInCost(home({ purpose: 'rent', maintenancePaise: 2_400_000, maintenancePeriod }))?.rows[0]
      ?.label;
  assert.equal(billed(undefined), 'Maintenance a month');
  assert.equal(billed('quarterly'), 'Maintenance a quarter');
  assert.equal(billed('half_yearly'), 'Maintenance every 6 months');
  assert.equal(billed('yearly'), 'Maintenance a year');
  assert.equal(billed('one_time'), 'Maintenance, one time');
});

test('floor 0 reads as the ground floor, in the figures and in More details', () => {
  const floor = (rows: readonly { label: string; value: string }[]) =>
    rows.find((row) => row.label === 'Floor')?.value;
  const ground = { propertyFloor: 0, totalFloors: 4 };
  assert.equal(floor(keyFacts(home({ purpose: 'rent', ...ground }))), 'Ground of 4');
  assert.equal(floor(moreRows(home(ground), NOW, false)), 'Ground of 4');
  assert.equal(floor(keyFacts(home({ purpose: 'rent', propertyFloor: 0 }))), 'Ground');
  assert.equal(
    floor(keyFacts(home({ purpose: 'rent', propertyFloor: 10, totalFloors: 14 }))),
    '10 of 14',
  );
});

test('maintenance is said once, in a cost card or in More details', () => {
  const upkeep = { maintenancePaise: 150_000, maintenancePeriod: 'monthly' } as const;
  const inMore = (patch: Partial<PublicListing>) =>
    labels(moreRows(home({ ...upkeep, ...patch }), NOW, false)).includes('Maintenance a month');
  assert.equal(inMore({}), true);
  assert.equal(inMore({ purpose: 'rent', propertyType: 'pg' }), true);
  assert.equal(inMore({ purpose: 'rent', monthlyRentPaise: 1_800_000 }), false);
  const office = { propertyType: 'commercial_office', salePricePaise: 1_680_000_000 } as const;
  assert.equal(inMore(office), false);
  assert.deepEqual(labels(saleCost(home({ ...upkeep, ...office }))), [
    'Price',
    'Maintenance a month',
  ]);
  assert.equal(inMore({ ...office, salePricePaise: undefined }), true);
  assert.deepEqual(saleCost(home(office)), []);
});

test('only a PG says who it is for, and not when anyone can stay', () => {
  assert.equal(pgOnly(home({ propertyType: 'pg', pgFor: 'women' })), 'Women only');
  assert.equal(pgOnly(home({ propertyType: 'pg', pgFor: 'men' })), 'Men only');
  assert.equal(pgOnly(home({ propertyType: 'pg', pgFor: 'anyone' })), null);
  assert.equal(pgOnly(home({ propertyType: 'plot', pgFor: 'women' })), null);
});

test('only an owner we checked is called verified, and no row says it of anyone else', () => {
  assert.equal(isOwnerVerified(home({ postedByVerifiedOwner: true })), true);
  assert.equal(isOwnerVerified(home({ listedBy: 'agent', postedByVerifiedOwner: true })), false);
  const agent = moreRows(home({ listedBy: 'agent', postedByBnbVerifiedAgent: true }), NOW, false);
  assert.equal(
    agent.some((row) => /verified/i.test(row.value)),
    false,
  );
});

test('the listing’s own title is kept only when the page does not already say it', () => {
  assert.equal(ownTitle(home({ title: '4 BHK villa, Keshwapur ' })), null);
  assert.equal(ownTitle(home({ title: 'Corner villa by the park' })), 'Corner villa by the park');
});

test('the papers note names only the papers that are there', () => {
  const plot = (over: Partial<PublicListing>) =>
    visitsSection(home({ propertyType: 'plot', bedrooms: null, legalDocs: undefined, ...over }));
  assert.equal(plot({ visitAvailability: { days: 'everyday', allDay: true } })?.note, undefined);
  assert.equal(plot({ ownershipType: 'freehold' })?.note, undefined);
  assert.equal(plot({ legalDocs: { khata: 'a_khata' } })?.note, 'Khata is as stated by the owner.');
  assert.equal(plot({ legalDocs: { saleDeed: true } })?.note, 'Papers are as stated by the owner.');
  assert.equal(
    plot({ legalDocs: { khata: 'a_khata', saleDeed: true } })?.note,
    'Papers and khata are as stated by the owner.',
  );
  assert.equal(plot({ reraApproved: false })?.note, 'RERA is as stated by the owner.');
});

test('amenities are named in words, and one the app does not know keeps its own', () => {
  assert.deepEqual(
    amenityNames(home({ amenities: ['car_parking', 'power_backup', 'Rooftop cafe'] })),
    ['Car parking', 'Power backup', 'Rooftop cafe'],
  );
});
