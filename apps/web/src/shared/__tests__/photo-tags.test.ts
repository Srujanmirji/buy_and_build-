import { describe, expect, test } from 'vitest';
import { zListingPhotoTag } from '@buybuild/contracts/schemas';
import type { PropertyKind } from '@buybuild/utils/listing-form/property-kind';
import { PHOTO_TAG_LABELS, photoTagsFor, takesFloorPlans } from '../lib/photo-tags';

const KINDS: PropertyKind[] = [
  'home',
  'house',
  'farmhouse',
  'office',
  'shop',
  'warehouse',
  'hospitality',
  'plot',
  'agricultural',
  'pg',
];

describe('photo tags', () => {
  test.each(KINDS)('%s offers contract tags only, once each, ending with Other', (kind) => {
    const tags = photoTagsFor(kind);
    for (const tag of tags) expect(zListingPhotoTag.options).toContain(tag);
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags.at(-1)).toBe('other');
  });

  test('every tag has words, and an unknown kind is offered every tag', () => {
    for (const tag of zListingPhotoTag.options) expect(PHOTO_TAG_LABELS[tag]).toBeTruthy();
    expect([...photoTagsFor(null)].sort()).toEqual([...zListingPhotoTag.options].sort());
  });

  test('a PG and its rooms; a house without "building"; land with its plan and map', () => {
    expect(photoTagsFor('pg')).toContain('double_sharing_room');
    expect(photoTagsFor('house')).not.toContain('building');
    expect(photoTagsFor('home')).toContain('building');
    expect(photoTagsFor('plot')).toEqual(['plot', 'road', 'view', 'master_plan', 'location_map', 'other']);
    expect(PHOTO_TAG_LABELS.double_sharing_room).toBe('Double sharing room');
  });

  test('floor plans for buildings, not for a PG or land', () => {
    expect(takesFloorPlans('home')).toBe(true);
    expect(takesFloorPlans(null)).toBe(true);
    for (const kind of ['pg', 'plot', 'agricultural'] as const) expect(takesFloorPlans(kind)).toBe(false);
  });
});
