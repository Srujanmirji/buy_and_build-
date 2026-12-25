import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProjectConfiguration, PublicProject } from '@buybuild/contracts/types';
import {
  buildingStages,
  factsLine,
  landAndUnits,
  projectPhotos,
  projectShareMessage,
  talkWords,
  unitRows,
} from './projectPage.ts';

const project = (patch: Partial<PublicProject>): PublicProject =>
  ({
    constructionStatus: 'under_construction',
    launchDate: '2026-03-01',
    possessionDate: '2028-12-01',
    bedrooms: [2, 3],
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    configurations: [{ propertyType: 'apartment', bedrooms: 2 }],
    ...patch,
  }) as PublicProject;

const stages = (patch: Partial<PublicProject>) =>
  buildingStages(project(patch)).map((s) => [s.title, s.when, s.state]);

test('the stage a project is at says Now, the others their month', () => {
  assert.deepEqual(stages({}), [
    ['New launch', 'Mar 2026', 'past'],
    ['Under construction', 'Now', 'current'],
    ['Possession', 'Dec 2028', 'next'],
  ]);
  assert.deepEqual(stages({ constructionStatus: 'upcoming', possessionDate: null }), [
    ['New launch', 'Now', 'current'],
    ['Under construction', null, 'next'],
    ['Possession', null, 'next'],
  ]);
  assert.deepEqual(stages({ constructionStatus: 'ready', launchDate: null }), [
    ['New launch', null, 'past'],
    ['Construction', null, 'past'],
    ['Ready to move', 'Now', 'current'],
  ]);
});

test('the line under the name says what is built and where', () => {
  assert.equal(factsLine(project({})), '2 and 3 BHK flats, Gokul Road, Hubballi');
  assert.equal(
    factsLine(project({ bedrooms: [0, 1, 2], configurations: [{ propertyType: 'villa' }] })),
    '1 RK, 1 and 2 BHK, Gokul Road, Hubballi',
  );
  assert.equal(factsLine(project({ bedrooms: [], configurations: [] })), 'Gokul Road, Hubballi');
});

const unit = (patch: Partial<ProjectConfiguration>): ProjectConfiguration => ({
  propertyType: 'apartment',
  ...patch,
});

test('each unit type has its price, its areas and where it sits in the range', () => {
  const rows = unitRows([
    unit({
      bedrooms: 2,
      pricePaiseFrom: 62_00_000_00,
      pricePaiseTo: 74_00_000_00,
      carpetAreaSqft: 860,
      builtUpAreaSqft: 1120,
    }),
    unit({ bedrooms: 3, pricePaiseFrom: 88_00_000_00, pricePaiseTo: 1_10_00_000_00 }),
  ]);
  assert.deepEqual(rows[0], {
    title: '2 BHK flat',
    price: '₹62 L to ₹74 L',
    bar: { left: 0, width: 0.25 },
    areas: [
      { label: 'Carpet area', value: '860 sq.ft' },
      { label: 'Built-up area', value: '1,120 sq.ft' },
    ],
  });
  assert.equal(rows[1]?.areas.length, 0);
  assert.equal(rows[1]?.bar?.left.toFixed(3), '0.542');
});

test('a unit with one price, none, no bedrooms or a studio is worded honestly', () => {
  const rows = unitRows([
    unit({ bedrooms: 0, pricePaiseFrom: 20_00_000_00 }),
    unit({ propertyType: 'plot' }),
    unit({ bedrooms: 2, pricePaiseFrom: 50_00_000_00, pricePaiseTo: 50_00_000_00 }),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.title, r.price]),
    [
      ['1 RK flat', 'From ₹20 L'],
      ['Plot', 'Price on request'],
      ['2 BHK flat', '₹50 L'],
    ],
  );
  assert.equal(rows[1]?.bar, null);
});

test('one price across the whole project draws no bar', () => {
  assert.equal(
    unitRows([unit({ bedrooms: 2, pricePaiseFrom: 50_00_000_00, pricePaiseTo: 50_00_000_00 })])[0]
      ?.bar,
    null,
  );
});

test('only the numbers the builder gave get a tile', () => {
  assert.deepEqual(landAndUnits({ totalUnits: 240, towerCount: 3, landAreaSqft: 130680 }), [
    { value: '240', label: 'Units' },
    { value: '3', label: 'Towers' },
    { value: '1,30,680', label: 'Sq ft of land' },
  ]);
  assert.deepEqual(landAndUnits({ totalUnits: 1, towerCount: 1, landAreaSqft: null }), [
    { value: '1', label: 'Unit' },
    { value: '1', label: 'Tower' },
  ]);
});

const image = (id: string, kind: 'photo' | 'floor_plan', isCover = false) => ({
  id,
  kind,
  url: `/v1/projects/media/${id}`,
  isCover,
});

test('photos open with the cover, plans keep their order, neither holds the other', () => {
  const media = [image('a', 'photo'), image('p', 'floor_plan'), image('b', 'photo', true)];
  assert.deepEqual(
    projectPhotos(media, 'photo', 'https://api.test').map((p) => p.uri),
    ['https://api.test/v1/projects/media/b', 'https://api.test/v1/projects/media/a'],
  );
  assert.deepEqual(projectPhotos(media, 'floor_plan', 'https://api.test'), [
    { uri: 'https://api.test/v1/projects/media/p', label: null },
  ]);
});

test('sharing sends the name and the website’s page, or the code with no site', () => {
  const shared = { name: 'Sample Heights', projectCode: 'PRJ-1' };
  assert.equal(
    projectShareMessage(shared, 'https://site.test/'),
    'Sample Heights: https://site.test/properties/projects/PRJ-1',
  );
  assert.equal(projectShareMessage(shared, ''), 'Sample Heights (PRJ-1) on Buy N Build');
});

test('the builder panel says what a reveal shares and costs before the tap', () => {
  const shares =
    'Revealing shares your name and number with the builder, so they can call you back.';
  assert.equal(talkWords({ kind: 'signed_out' }, false), `${shares} Asking a question is free.`);
  assert.equal(
    talkWords({ kind: 'can_reveal', remaining: 5, quota: 5, isFree: false }, false),
    `${shares} This uses 1 of your 5 free reveals. Asking a question is free.`,
  );
  assert.equal(
    talkWords({ kind: 'can_reveal', remaining: 0, quota: 5, isFree: true }, false),
    'You revealed this before, so it is free. Asking a question is free.',
  );
  assert.equal(
    talkWords({ kind: 'quota_reached', quota: 5 }, false),
    `${shares} You have no free reveals left this month. Asking a question is free.`,
  );
  assert.equal(
    talkWords({ kind: 'can_reveal', remaining: 4, quota: 5, isFree: false }, true),
    'You have this number. Asking a question is free.',
  );
});

test('a unit type with only a top price says it, as the top of the page does', () => {
  assert.equal(unitRows([unit({ pricePaiseTo: 50_00_000_00 })])[0]?.price, 'Up to ₹50 L');
});
