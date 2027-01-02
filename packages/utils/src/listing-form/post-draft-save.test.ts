import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedFields, savePatch, stepPatch, toDraftPatch, withoutRefusedAnswers } from './post-draft.ts';
import { CATEGORIES, EMPTY_DRAFT, FORM_TEXT_FIELDS, stepErrors, type OwnerListingDraft } from './post-property.ts';
import { LISTING_TEXT_FIELDS } from '@buybuild/contracts/contact-details';

const DRAFT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'rent',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15000',
  title: 'Two bedroom flat in Vidyanagar',
  description: 'Light and quiet.',
};

test('a title and description the server already holds are not sent again', () => {
  const patch = savePatch(DRAFT, { title: DRAFT.title, description: DRAFT.description });
  assert.equal('title' in patch, false);
  assert.equal('description' in patch, false);
  assert.equal(patch.monthlyRentPaise, 1_500_000);
});

test('a changed title is sent, and an emptied description is sent as empty to clear it', () => {
  const patch = savePatch({ ...DRAFT, title: 'A brighter title for it', description: '' }, { title: DRAFT.title, description: DRAFT.description });
  assert.equal(patch.title, 'A brighter title for it');
  assert.equal(patch.description, '');
});

test('text with contact details waits for the photos step instead of failing every save', () => {
  const patch = savePatch({ ...DRAFT, description: 'Call me on 9845012345' }, { title: DRAFT.title, description: DRAFT.description });
  assert.equal('description' in patch, false);
});

test('any public text with contact details waits on its own step instead of failing every save', () => {
  const draft = { ...DRAFT, landmark: 'Call 98450 12345', projectName: 'Sai Residency' };
  const patch = savePatch(draft, {});
  assert.equal('landmark' in patch, false);
  assert.equal(savePatch({ ...draft, category: 'commercial', propertyType: 'commercial_office', idealFor: ['98450', '12345'] }, {}).idealFor, undefined);
  assert.equal(patch.projectName, 'Sai Residency');
  assert.match(stepErrors('location', draft).landmark ?? '', /from the landmark; buyers reach you/);
  assert.equal(stepErrors('location', draft).projectName, undefined);
  assert.match(stepErrors('details', { ...draft, pgName: 'Sai PG wa.me/919845012345' }).pgName ?? '', /from the PG name/);
});

test('an emoji area or a price over the limit waits on its own step instead of failing every save', () => {
  const emoji = savePatch({ ...DRAFT, locality: 'Vidyanagar 🏠' }, {});
  assert.equal('localityPublic' in emoji, false);
  assert.equal(emoji.monthlyRentPaise, 1_500_000);
  const rent = savePatch({ ...DRAFT, price: '20000000' }, {});
  assert.equal('monthlyRentPaise' in rent, false);
  assert.equal(rent.localityPublic, 'Vidyanagar');
  assert.equal(savePatch({ ...DRAFT, price: '10000000' }, {}).monthlyRentPaise, 1_000_000_000);
  assert.equal('salePricePaise' in savePatch({ ...DRAFT, purpose: 'sale', price: '20000000000' }, {}), false);
  const beds = (rentPaise: number) =>
    withoutRefusedAnswers({ pgRoomOptions: [{ occupancy: 'single', rentPaise }] } as Parameters<typeof withoutRefusedAnswers>[0]);
  assert.equal('pgRoomOptions' in beds(2_000_000_000), false);
  assert.equal('pgRoomOptions' in beds(1_000_000), true);
});

test('an edit leaves stored text with a number alone unless the owner changes or empties it', () => {
  const stored = { ...DRAFT, landmark: 'Call 98450 12345', towerName: 'Tower B' };
  const before = stepPatch(stored, {});
  const edit = (draft: OwnerListingDraft) => withoutRefusedAnswers(changedFields(before, stepPatch(draft, {})));
  // Only the rent changed: the landmark is neither sent nor cleared.
  assert.deepEqual(edit({ ...stored, price: '16000' }), { monthlyRentPaise: 1_600_000 });
  // Rubbed out, it is cleared; corrected, the new words are sent.
  assert.equal(edit({ ...stored, landmark: '' }).landmark, '');
  assert.equal(edit({ ...stored, landmark: 'Near the temple' }).landmark, 'Near the temple');
});

test('the form checks every public text field a poster types', () => {
  const asked = new Set(FORM_TEXT_FIELDS.map(({ field }) => field));
  // The city and state come from the pincode, not typing.
  const typed = Object.keys(LISTING_TEXT_FIELDS).filter((field) => field !== 'city' && field !== 'state');
  assert.deepEqual(typed.filter((field) => !asked.has(field as keyof typeof LISTING_TEXT_FIELDS)), []);
});

test('an edit sends only the fields that differ from what the server holds', () => {
  const before = savePatch(DRAFT, { title: DRAFT.title, description: DRAFT.description });
  const after = savePatch({ ...DRAFT, price: '16000' }, { title: DRAFT.title, description: DRAFT.description });
  assert.deepEqual(changedFields(before, after), { monthlyRentPaise: 1_600_000 });
  assert.deepEqual(changedFields(before, before), {});
});

test('a list field is compared by what it holds, not by identity', () => {
  const before = savePatch({ ...DRAFT, amenities: ['lift'] }, {});
  const same = savePatch({ ...DRAFT, amenities: ['lift'] }, {});
  const more = savePatch({ ...DRAFT, amenities: ['lift', 'gym'] }, {});
  assert.deepEqual(changedFields(before, same), {});
  assert.ok('amenities' in changedFields(before, more));
});

test('an optional text or list the owner emptied is sent as a clear, not dropped', () => {
  const sent = { title: DRAFT.title, description: DRAFT.description };
  const before = savePatch({ ...DRAFT, landmark: 'Near the park', directions: 'Second gate', amenities: ['lift'] }, sent);
  const after = savePatch({ ...DRAFT, landmark: '', directions: '', amenities: [] }, sent);
  const changed = changedFields(before, after) as Record<string, unknown>;
  assert.equal(changed.landmark, '');
  assert.equal(changed.directions, '');
  assert.deepEqual(changed.amenities, []);
});

test('an emptied RERA number is sent as null, and PG rooms are never cleared', () => {
  const sent = { title: DRAFT.title, description: DRAFT.description };
  const before = { ...savePatch(DRAFT, sent), reraNumber: 'RERA123', pgRoomOptions: [{ kind: 'single', rentPaise: 500000 }] } as never;
  const changed = changedFields(before, savePatch(DRAFT, sent)) as Record<string, unknown>;
  assert.equal('pgRoomOptions' in changed, false);
  const cleared = changedFields({ ...(before as object), reraNumber: 'RERA123' } as never, { ...savePatch(DRAFT, sent), reraNumber: undefined } as never) as Record<string, unknown>;
  assert.equal(cleared.reraNumber, null);
});

test('eighteen property types are on offer across the four categories', () => {
  assert.equal(CATEGORIES.flatMap((category) => category.types).length, 18);
});

const LOCATION_ANSWERS = ['subLocality', 'landmark', 'towerName', 'projectName', 'directions', 'unitNoPrivate', 'exactAddressPrivate'] as const;

test('a location answer left or rubbed empty is sent as empty, so a draft does not keep the old one', () => {
  for (const blank of ['', '  ']) {
    const patch = toDraftPatch({ ...DRAFT, ...Object.fromEntries(LOCATION_ANSWERS.map((key) => [key, blank])) });
    for (const key of LOCATION_ANSWERS) assert.equal(patch[key], '', key);
  }
  const typed = toDraftPatch({ ...DRAFT, directions: ' Second left ' });
  assert.equal(typed.directions, 'Second left');
});
