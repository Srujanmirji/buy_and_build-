import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedFields, savePatch } from './post-draft.ts';
import { CATEGORIES, EMPTY_DRAFT, type OwnerListingDraft } from './post-property.ts';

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
