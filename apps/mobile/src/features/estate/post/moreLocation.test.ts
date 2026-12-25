import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fromOwnedListing,
  changedFields,
  stepPatch,
} from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import type { OwnedListing } from '@buybuild/contracts/types';
import {
  buyersSee,
  locationLines,
  pickedProject,
  projectSuggestions,
  unitLabel,
} from './moreLocation.ts';
import { reviewLine } from './rowValues.ts';

const flat: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  category: 'residential',
  propertyType: 'apartment',
  pincode: '580023',
  city: 'Hubballi',
  state: 'Karnataka',
  locality: 'Keshwapur',
};

const PUBLIC = {
  projectName: 'Sample Enclave',
  subLocality: 'Shirur Park',
  towerName: 'Tower B',
  landmark: 'Near the water tank',
  directions: 'Second left after the bus stop.',
};
const PRIVATE = { unitNoPrivate: '12', exactAddressPrivate: '12 Sample Enclave, Keshwapur' };

test('buyers see the project before the locality, or else the locality and city', () => {
  assert.equal(buyersSee(flat), 'Keshwapur, Hubballi');
  assert.equal(buyersSee({ ...flat, ...PUBLIC, ...PRIVATE }), 'Sample Enclave, Keshwapur');
  assert.equal(buyersSee({ ...flat, ...PRIVATE, locality: ' ', city: '' }), '');
});

test('a plot is asked its plot number, everything else its unit number', () => {
  assert.equal(unitLabel('plot'), 'Plot no.');
  assert.equal(unitLabel('residential'), 'Unit no.');
  assert.equal(unitLabel('commercial'), 'Unit no.');
});

test('the review shows what was said, with the private part marked as private', () => {
  const lines = locationLines({ ...flat, ...PUBLIC, ...PRIVATE });
  assert.deepEqual(lines, [
    'Sample Enclave, Tower B, Shirur Park, Keshwapur, Hubballi',
    'Landmark: Near the water tank',
    'Directions: Second left after the bus stop.',
    'Only you and our team: Unit no. 12, 12 Sample Enclave, Keshwapur',
  ]);
  assert.equal(reviewLine('location', { ...flat, ...PUBLIC, ...PRIVATE }), lines.join('\n'));
  assert.deepEqual(locationLines(flat), ['Keshwapur, Hubballi']);
  assert.deepEqual(locationLines({ ...flat, category: 'plot', unitNoPrivate: ' 27 ' }), [
    'Keshwapur, Hubballi',
    'Only you and our team: Plot no. 27',
  ]);
});

test('the seven answers are saved, come back with the listing, and are cleared when emptied', () => {
  const sent = stepPatch({ ...flat, ...PUBLIC, ...PRIVATE }, {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries({ ...PUBLIC, ...PRIVATE }))
    assert.equal(sent[key], value, key);
  const owned = {
    listing: {
      id: 'l1',
      purpose: 'sale',
      propertyType: 'apartment',
      city: 'Hubballi',
      state: 'Karnataka',
      localityPublic: 'Keshwapur',
      title: '',
      ...PUBLIC,
    },
    status: 'published',
    relationship: 'owner',
    ...PRIVATE,
  } as unknown as OwnedListing;
  const back = fromOwnedListing(owned);
  for (const [key, value] of Object.entries({ ...PUBLIC, ...PRIVATE }))
    assert.equal(back[key as keyof typeof PUBLIC], value, key);
  const cleared = changedFields(
    stepPatch({ ...flat, ...PUBLIC, ...PRIVATE }, {}),
    stepPatch(flat, {}),
  ) as Record<string, unknown>;
  for (const key of Object.keys({ ...PUBLIC, ...PRIVATE })) assert.equal(cleared[key], '', key);
});

test('project names are suggested until one of them is in the field', () => {
  const found = [
    { name: 'Sample Enclave', localityPublic: 'Keshwapur' },
    { name: 'Sample Heights', localityPublic: 'Vidyanagar' },
  ];
  assert.deepEqual(projectSuggestions(found, 'Samp'), found);
  assert.deepEqual(projectSuggestions(found, ' sample enclave '), []);
  assert.deepEqual(projectSuggestions(found, 'S'), []);
  assert.equal(
    projectSuggestions(
      Array.from({ length: 20 }, (_, n) => ({ name: `P${n}`, localityPublic: '' })),
      'pp',
    ).length,
    8,
  );
});

test('picking a project fills in its locality only where none is typed', () => {
  const project = { name: 'Sample Heights', localityPublic: 'Vidyanagar' };
  assert.deepEqual(pickedProject(flat, project), { projectName: 'Sample Heights' });
  assert.deepEqual(pickedProject({ ...flat, locality: ' ' }, project), {
    projectName: 'Sample Heights',
    locality: 'Vidyanagar',
  });
});
