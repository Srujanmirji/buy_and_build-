import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  amenityNames,
  aboutRows,
  contactPoster,
  contactWords,
  headline,
  lockedCard,
  moreRows,
  ownerCard,
  ownTitle,
  pageTitle,
  postedByLine,
  priceNote,
  ruleTiles,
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

test('a home for sale says it was listed, and everything else posted', () => {
  assert.equal(postedByLine(home(), NOW), 'Listed by the owner 2 days ago');
  assert.equal(postedByLine(home({ purpose: 'rent' }), NOW), 'Posted by the owner 2 days ago');
});

test('plots and offices have the drawn short names', () => {
  assert.equal(pageTitle(home({ propertyType: 'plot', bedrooms: null })), 'Plot, Keshwapur');
  assert.equal(pageTitle(home({ propertyType: 'commercial_office', bedrooms: null })), 'Office, Keshwapur');
  assert.equal(pageTitle(home()), '4 BHK villa, Keshwapur');
});

test('the words under the footer price follow the kind, and never claim a lock after a reveal', () => {
  assert.equal(priceNote(home(), false), 'Number is locked');
  assert.equal(priceNote(home(), true), '4 BHK villa');
  assert.equal(priceNote(home({ purpose: 'rent', monthlyRentPaise: 2_800_000 }), false), 'a month');
  assert.equal(priceNote(home({ purpose: 'rent', propertyType: 'pg', monthlyRentPaise: 650_000 }), false), 'a month, per bed');
  assert.equal(priceNote(home({ propertyType: 'plot', plotAreaSqft: 2400 }), false), '2,400 sq ft');
});

test('a sale fills the area tile; a rent fills none and adds its two money tiles', () => {
  assert.deepEqual(
    headline(home()).tiles.map((tile) => [tile.label, tile.isStrong]),
    [['Bedrooms', false], ['Bathrooms', false], ['Square feet', true]],
  );
  const rent = headline(home({ purpose: 'rent', securityDepositPaise: 10_000_000, maintenancePaise: 200_000 }));
  assert.equal(rent.tiles.some((tile) => tile.isStrong), false);
  assert.deepEqual(labels(rent.money), ['Deposit', 'Maintenance a month']);
});

test('the reveal sentence says what is shared and what it costs, with no number in it', () => {
  assert.equal(
    contactWords({ kind: 'can_reveal', remaining: 5, quota: 5, isFree: false }, 'the owner'),
    'Revealing shares your name and number with the owner, so they can call you back. This uses 1 of your 5 free reveals.',
  );
  assert.equal(contactWords({ kind: 'signed_out' }, 'the owner'), "Sign in to see the owner's number. It's free.");
});

test('the words name whoever posted it, and the owner when that is not said', () => {
  assert.equal(contactPoster(home({ listedBy: 'agent' })), 'agent');
  assert.equal(contactPoster(home({ listedBy: 'builder' })), 'builder');
  assert.equal(contactPoster(home({ listedBy: undefined })), 'owner');
  assert.match(contactWords({ kind: 'loading' }, 'the agent'), /with the agent,/);
  assert.match(contactWords({ kind: 'signed_out' }, 'the builder'), /the builder's number/);
});

test('a sale lists its facts in the drawn order and repeats none below', () => {
  const rows = aboutRows(home());
  assert.deepEqual(labels(rows), [
    'Price per sq ft',
    'Facing',
    'Khata, as stated by the owner',
    'Owner says they have',
  ]);
  const more = labels(moreRows(home(), NOW, false));
  for (const label of [...labels(rows), 'Khata']) assert.equal(more.includes(label), false, label);
});

test('a plot keeps its papers in their own section, said once to be the owner’s word', () => {
  const plot = home({ propertyType: 'plot', bedrooms: null, reraApproved: true });
  const section = visitsSection(plot);
  assert.equal(section?.note, 'Khata, papers and RERA are as stated by the owner.');
  assert.equal(section?.rows.find((row) => row.label === 'RERA approved layout')?.value, 'Yes');
  assert.equal(labels(moreRows(plot, NOW, false)).includes('RERA approved layout'), false);
});

test('a rental draws its yes-or-no rules as tiles', () => {
  const rent = home({ purpose: 'rent', preferredTenants: ['family'], petsAllowed: false, nonVegAllowed: false });
  assert.deepEqual(ruleTiles(rent).map((rule) => rule.label), ['Families', 'No pets', 'Vegetarian only']);
  assert.deepEqual(ruleTiles(home()), []);
});

test('the owner card needs a name, and takes its initials', () => {
  assert.equal(ownerCard(home({ sellerName: null })), null);
  assert.deepEqual(ownerCard(home({ sellerName: 'Meena S.', sellerSince: '2026-10-02T00:00:00Z' })), {
    name: 'Meena S.',
    initials: 'MS',
    line: 'Owner, on Buy N Build since Oct 2026',
  });
});

test('the maintenance tile says how often it is billed', () => {
  const billed = (maintenancePeriod: PublicListing['maintenancePeriod']) =>
    headline(home({ purpose: 'rent', maintenancePaise: 2_400_000, maintenancePeriod })).money[0]?.label;
  assert.equal(billed(undefined), 'Maintenance a month');
  assert.equal(billed('monthly'), 'Maintenance a month');
  assert.equal(billed('quarterly'), 'Maintenance a quarter');
  assert.equal(billed('half_yearly'), 'Maintenance every 6 months');
  assert.equal(billed('yearly'), 'Maintenance a year');
  assert.equal(billed('one_time'), 'Maintenance, one time');
});

test('a rental with no rent says nothing about months', () => {
  assert.equal(priceNote(home({ purpose: 'rent', monthlyRentPaise: null }), false), 'Number is locked');
  assert.equal(priceNote(home({ purpose: 'rent', propertyType: 'pg', monthlyRentPaise: null }), false), 'Number is locked');
});

test('floor 0 reads as the ground floor, in the card and in More details', () => {
  const floor = (rows: readonly { label: string; value: string }[]) => rows.find((row) => row.label === 'Floor')?.value;
  const ground = { propertyFloor: 0, totalFloors: 4 };
  assert.equal(floor(aboutRows(home({ purpose: 'rent', ...ground }))), 'Ground of 4');
  assert.equal(floor(moreRows(home(ground), NOW, false)), 'Ground of 4');
  assert.equal(floor(aboutRows(home({ purpose: 'rent', propertyFloor: 0 }))), 'Ground');
  assert.equal(floor(aboutRows(home({ purpose: 'rent', propertyFloor: 10, totalFloors: 14 }))), '10 of 14');
});

test('More details repeats neither the house tab nor the posted line', () => {
  const more = labels(moreRows(home(), NOW, false));
  assert.equal(more.includes('Listed as'), false);
  assert.equal(more.includes('Posted'), false);
  // "Sold" on the tab does not say what it was listed for.
  assert.equal(labels(moreRows(home({ isAvailable: false }), NOW, false)).includes('Listed as'), true);
});

test('the checked row joins its words without a dot', () => {
  const rows = moreRows(home({ postedByVerifiedOwner: true }), NOW, false);
  assert.equal(rows.find((row) => row.label === 'Checked')?.value, 'Verified Owner, ID checked');
});

test('the listing’s own title is kept only when the page does not already say it', () => {
  assert.equal(ownTitle(home({ title: '4 BHK villa, Keshwapur ' })), null);
  assert.equal(ownTitle(home({ title: 'Corner villa by the park' })), 'Corner villa by the park');
});

test('the named card is on screen only for a live, locked page that is not a sale', () => {
  const rent = home({ purpose: 'rent', sellerName: 'Meena S.' });
  assert.equal(lockedCard(rent, false)?.name, 'Meena S.');
  assert.equal(lockedCard(home({ sellerName: 'Meena S.' }), false), null);
  assert.equal(lockedCard({ ...rent, isAvailable: false }, false), null);
  assert.equal(lockedCard(rent, true), null);
});

test('the papers note names only the papers that are there', () => {
  const plot = (over: Partial<PublicListing>) =>
    visitsSection(home({ propertyType: 'plot', bedrooms: null, legalDocs: undefined, ...over }));
  assert.equal(plot({ visitAvailability: { days: 'everyday', allDay: true } })?.note, undefined);
  assert.equal(plot({ ownershipType: 'freehold' })?.note, undefined);
  assert.equal(plot({ legalDocs: { khata: 'a_khata' } })?.note, 'Khata is as stated by the owner.');
  assert.equal(plot({ legalDocs: { saleDeed: true } })?.note, 'Papers are as stated by the owner.');
  assert.equal(plot({ legalDocs: { khata: 'a_khata', saleDeed: true } })?.note, 'Papers and khata are as stated by the owner.');
  assert.equal(plot({ reraApproved: false })?.note, 'RERA is as stated by the owner.');
});

test('amenities are named in words, and one the app does not know keeps its own', () => {
  assert.deepEqual(amenityNames(home({ amenities: ['car_parking', 'power_backup', 'Rooftop cafe'] })), [
    'Car parking',
    'Power backup',
    'Rooftop cafe',
  ]);
});
