import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  aboutFacts,
  floorPlanUrls,
  goneBadge,
  goneLabel,
  headlineTiles,
  homeStats,
  listedLine,
  listingPapers,
  mediaPhotos,
  mediaUrls,
  moreFacts,
  posterLine,
  savedRows,
  missingView,
  fireAndForget,
  nullWhenNotFound,
  shareMessage,
  shouldRecordView,
  unavailableCopy,
  youtubeLink,
} from './listingPage.ts';

const stub = { listingCode: 'BNB-1', title: '2 BHK in Indiranagar', city: 'Bengaluru', localityPublic: 'Indiranagar', propertyType: 'apartment' } as const;

test('a view counts only for a live listing the viewer does not own', () => {
  assert.equal(shouldRecordView({ isAvailable: true }, false), true);
  assert.equal(shouldRecordView({ isAvailable: true }, true), false);
  assert.equal(shouldRecordView({ isAvailable: false }, false), false);
  assert.equal(shouldRecordView(undefined, false), false);
});

test('the stub says expired and paused differently, and names the place', () => {
  const expired = unavailableCopy({ ...stub, reason: 'expired' });
  const paused = unavailableCopy({ ...stub, reason: 'paused' });
  assert.match(expired.message, /has expired/);
  assert.match(paused.message, /paused it/);
  assert.match(paused.message, /Indiranagar, Bengaluru/);
  assert.equal(paused.title, 'This home is no longer listed');
});

test('a saved row that dropped out is badged by why', () => {
  assert.equal(goneBadge({ reason: 'paused' }), 'Paused');
  assert.equal(goneBadge({ reason: 'expired' }), 'No longer listed');
});

test('papers and visit times read as the website does, credited to the poster', () => {
  const rows = listingPapers({
    listedBy: 'agent',
    visitAvailability: { days: 'weekdays', allDay: false, from: '10:00', to: '18:00' },
    legalDocs: { saleDeed: true, occupancyCertificate: true, khata: 'a_khata' },
    reraApproved: true,
  });
  assert.deepEqual(rows, [
    { label: 'Visits', value: 'Weekdays, 10:00–18:00' },
    { label: 'Agent says they have', value: 'Sale deed, Occupancy certificate' },
    { label: 'Khata', value: 'A khata (as stated by the agent)' },
    { label: 'RERA approved layout', value: 'Yes (as stated by the agent)' },
  ]);
});

test('nothing is shown for papers the poster left out, or a khata of none', () => {
  assert.deepEqual(listingPapers({ legalDocs: { khata: 'none' } }), []);
  const rows = listingPapers({ visitAvailability: { days: 'everyday', allDay: true }, reraApproved: false });
  assert.deepEqual(rows[0], { label: 'Visits', value: 'Every day, any time' });
  assert.equal(rows[1]?.value, 'No (as stated by the poster)');
});

test('floor plans are separate from photos', () => {
  const listing = {
    coverImageUrl: '/v1/listings/photos/p1',
    photos: [{ id: 'p1', url: '/v1/listings/photos/p1', isCover: true, kind: 'photo', tag: null }],
    floorPlans: [{ id: 'f1', url: '/v1/listings/photos/f1', isCover: false, kind: 'floor_plan', tag: null }],
  } as Pick<PublicListing, 'photos' | 'coverImageUrl' | 'floorPlans'>;
  assert.deepEqual(floorPlanUrls(listing, 'https://api.test'), ['https://api.test/v1/listings/photos/f1']);
  assert.deepEqual(mediaUrls(listing, 'https://api.test', false), ['https://api.test/v1/listings/photos/p1']);
  assert.deepEqual(mediaUrls(listing, 'https://api.test', true), ['https://api.test/v1/listings/photos/f1']);
  assert.deepEqual(floorPlanUrls({}, 'https://api.test'), []);
});

test('a 404 asks for the stub before it says gone; other failures stay errors', () => {
  const none = { isPending: false, isError: false, data: null };
  assert.equal(missingView(false, none), 'error');
  assert.equal(missingView(true, { isPending: true, isError: false, data: undefined }), 'checking');
  assert.equal(missingView(true, { isPending: false, isError: true, data: undefined }), 'error');
  assert.equal(missingView(true, none), 'gone');
  assert.equal(missingView(true, { ...none, data: { ...stub, reason: 'paused' } }), 'stub');
});

test('the Saved tab keeps homes that dropped out, after the live ones', () => {
  const live = { listingCode: 'BNB-2' } as PublicListing;
  const rows = savedRows({ items: [live], noLongerListed: [{ ...stub, reason: 'expired' }] });
  assert.deepEqual(rows.map((row) => row.kind), ['live', 'gone']);
  assert.deepEqual(savedRows(undefined), []);
  assert.equal(savedRows({ items: [] })[0], undefined);
  assert.equal(goneLabel({ ...stub, reason: 'paused' }), 'Paused. 2 BHK in Indiranagar, Indiranagar, Bengaluru');
});

test('a 404 from the stub endpoint is null; other failures still throw', async () => {
  assert.equal(await nullWhenNotFound(() => Promise.reject(Object.assign(new Error('x'), { status: 404 }))), null);
  assert.deepEqual(await nullWhenNotFound(() => Promise.resolve(stub)), stub);
  await assert.rejects(nullWhenNotFound(() => Promise.reject(Object.assign(new Error('x'), { status: 500 }))));
  await assert.rejects(nullWhenNotFound(() => Promise.reject(new Error('offline'))));
});

test('a view that fails, 5xx or throws outright, never reaches the caller', async () => {
  let calls = 0;
  fireAndForget(() => { calls += 1; return Promise.reject(Object.assign(new Error('x'), { status: 503 })); });
  fireAndForget(() => { calls += 1; throw new Error('offline'); });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
});

test('sharing a home sends its title and its website page in the words, the only part Android keeps', () => {
  const listing = { title: '2 BHK in Vidyanagar', listingCode: 'PROP-2026-000001' };
  const link = '2 BHK in Vidyanagar — https://site.example/properties/PROP-2026-000001';
  assert.equal(shareMessage(listing, 'https://site.example'), link);
  assert.equal(shareMessage(listing, 'https://site.example/'), link);
  assert.equal(shareMessage(listing, ''), '2 BHK in Vidyanagar (PROP-2026-000001) on Buy N Build');
});

const HOME = {
  purpose: 'sale',
  propertyType: 'villa',
  bedrooms: 4,
  bathrooms: 4,
  builtUpAreaSqft: 2850,
  localityPublic: 'Keshwapur',
  city: 'Hubballi',
  salePricePaise: 1_85_00_000_00,
  facing: 'east',
  parking: 'four_wheeler',
  propertyAgeYears: 3,
  listedBy: 'owner',
  isAvailable: true,
  publishedAt: null,
} as PublicListing;

test('a full home fills the drawn lines, numbers and facts in order', () => {
  assert.equal(listedLine(HOME), 'Hubballi · Listed by the owner');
  assert.equal(posterLine(HOME), 'Owner of this villa');
  assert.deepEqual(homeStats(HOME).map((stat) => stat.value), ['4', '4', '2,850']);
  assert.deepEqual(aboutFacts(HOME), [
    { label: 'Facing', value: 'East' },
    { label: 'Parking', value: 'Car' },
    { label: 'Age', value: '3 years' },
    { label: 'Price per sq ft', value: '₹6,491' },
  ]);
});

test('a plot with little filled in shows only what it has', () => {
  const plot = {
    ...HOME, propertyType: 'plot', bedrooms: null, bathrooms: null, builtUpAreaSqft: null, plotAreaSqft: 1200,
    localityPublic: ' ', facing: null, parking: null, listedBy: undefined,
  } as PublicListing;
  assert.equal(listedLine(plot), '');
  assert.equal(posterLine(plot), 'Contact for this plot or land');
  assert.deepEqual(homeStats(plot), [{ label: 'Square feet', value: '1,200' }]);
  assert.deepEqual(aboutFacts(plot), []);
});

test('a home off the market says so in place of who listed it', () => {
  assert.equal(listedLine({ ...HOME, isAvailable: false }), 'Hubballi · Sold, no longer available');
});

test('the rest of the facts never repeat the large numbers, and claim a check only when there was one', () => {
  const labels = moreFacts({ ...HOME, furnishing: 'unfurnished' }, new Date('2026-12-24')).map((fact) => fact.label);
  assert.deepEqual(labels, ['Furnishing', 'Listed as']);
  assert.ok(moreFacts({ ...HOME, postedByVerifiedOwner: true }, new Date()).some((fact) => fact.label === 'Checked'));
});

const flat = (over: Partial<PublicListing> = {}) =>
  ({ purpose: 'sale', propertyType: 'apartment', salePricePaise: 2_400_000_000, ...over }) as PublicListing;

test('a home leads with bedrooms, bathrooms and area', () => {
  assert.deepEqual(headlineTiles(flat({ bedrooms: 4, bathrooms: 1, builtUpAreaSqft: 2850 })), [
    { value: '4', label: 'Bedrooms' },
    { value: '1', label: 'Bathroom' },
    { value: '2,850', label: 'Square feet' },
  ]);
});

test('an office leads with area, floor and price per sq ft, a plot with rate and facing', () => {
  assert.deepEqual(headlineTiles(flat({ propertyType: 'commercial_office', bedrooms: 2, builtUpAreaSqft: 3200, propertyFloor: 4, totalFloors: 7 })), [
    { value: '3,200', label: 'Square feet' },
    { value: '4 of 7', label: 'Floor' },
    { value: '\u20b97,500', label: 'Per sq ft' },
  ]);
  assert.deepEqual(headlineTiles(flat({ propertyType: 'plot', salePricePaise: 480_000_000, plotAreaSqft: 2400, facing: 'north_east' })), [
    { value: '\u20b92,000', label: 'Per sq ft' },
    { value: 'North east', label: 'Facing' },
  ]);
});

test('a tile with nothing to say is dropped, and a PG has its rooms instead', () => {
  assert.deepEqual(headlineTiles(flat({ propertyType: 'commercial_shop', purpose: 'rent', builtUpAreaSqft: 400, propertyFloor: 0 })), [
    { value: '400', label: 'Square feet' },
    { value: 'Ground', label: 'Floor' },
  ]);
  assert.deepEqual(headlineTiles(flat({ propertyType: 'plot', salePricePaise: null })), []);
  assert.deepEqual(headlineTiles(flat({ propertyType: 'pg', bedrooms: 3, builtUpAreaSqft: 900 })), []);
});

test('photos and plans keep what each shows as its label', () => {
  const listing = {
    coverImageUrl: '/c',
    photos: [
      { id: 'p2', url: '/p2', isCover: false, kind: 'photo', tag: null },
      { id: 'p1', url: '/p1', isCover: true, kind: 'photo', tag: 'living_room' },
    ],
    floorPlans: [{ id: 'f1', url: '/f1', isCover: false, kind: 'floor_plan', tag: null }],
  } as Pick<PublicListing, 'photos' | 'coverImageUrl' | 'floorPlans'>;
  assert.deepEqual(mediaPhotos(listing, 'https://api.test', false), [
    { uri: 'https://api.test/p1', label: 'Living room' },
    { uri: 'https://api.test/p2', label: null },
  ]);
  assert.deepEqual(mediaPhotos(listing, 'https://api.test', true), [{ uri: 'https://api.test/f1', label: null }]);
  assert.deepEqual(mediaPhotos({ coverImageUrl: '/c' }, 'https://api.test', false), [{ uri: 'https://api.test/c', label: null }]);
});

test('a video link is offered only when it is a YouTube one, in its one safe form', () => {
  const watch = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
  assert.equal(youtubeLink({ videoUrl: 'https://youtu.be/dQw4w9WgXcQ?si=x' }), watch);
  assert.equal(youtubeLink({ videoUrl: watch }), watch);
  assert.equal(youtubeLink({ videoUrl: 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ' }), null);
  assert.equal(youtubeLink({ videoUrl: 'intent://watch#Intent;end' }), null);
  assert.equal(youtubeLink({ videoUrl: null }), null);
  assert.equal(youtubeLink({}), null);
});
