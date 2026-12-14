import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PropertyKind } from './property-kind.ts';
import { PHOTO_TAG_LABELS, photoTagsFor, takesFloorPlans } from './photo-tags.ts';

const KINDS: PropertyKind[] = ['home', 'house', 'farmhouse', 'office', 'shop', 'warehouse', 'hospitality', 'plot', 'agricultural', 'pg'];
const ALL_TAGS = Object.keys(PHOTO_TAG_LABELS);

test('every kind offers known tags only, once each, ending with Other', () => {
  for (const kind of KINDS) {
    const tags = photoTagsFor(kind);
    for (const tag of tags) assert.ok(ALL_TAGS.includes(tag), `${kind}: ${tag}`);
    assert.equal(new Set(tags).size, tags.length, kind);
    assert.equal(tags.at(-1), 'other', kind);
  }
});

test('an unknown kind is offered every tag; a PG its rooms; a house no "building"; land its plan and map', () => {
  assert.deepEqual([...photoTagsFor(null)].sort(), [...ALL_TAGS].sort());
  assert.ok(photoTagsFor('pg').includes('double_sharing_room'));
  assert.ok(!photoTagsFor('house').includes('building'));
  assert.ok(photoTagsFor('home').includes('building'));
  assert.deepEqual(photoTagsFor('plot'), ['plot', 'road', 'view', 'master_plan', 'location_map', 'other']);
  assert.equal(PHOTO_TAG_LABELS.double_sharing_room, 'Double sharing room');
});

test('floor plans for buildings, not for a PG or land', () => {
  assert.equal(takesFloorPlans('home'), true);
  assert.equal(takesFloorPlans(null), true);
  for (const kind of ['pg', 'plot', 'agricultural'] as const) assert.equal(takesFloorPlans(kind), false);
});
