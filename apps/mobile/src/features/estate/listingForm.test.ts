import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, restoreDraft, stepErrors } from '@buybuild/utils/listing-form/post-property';

// The posting form's rules live in @buybuild/utils and are shared with the web. This
// test runs them under node's type stripping, the way the app's tests run, so a
// change that only a bundler understands fails here first.
const MODULES = [
  'post-property',
  'post-draft',
  'post-branches',
  'post-living',
  'post-terms',
  'post-options',
  'post-review',
  'post-health',
  'amenities',
  'land-units',
  'listing-request',
  'property-kind',
  'listing-health',
  'furnishing-items',
  'listing-strength',
] as const;

test('every shared listing-form module loads under type stripping', async () => {
  for (const name of MODULES) {
    const loaded: Record<string, unknown> = await import(`@buybuild/utils/listing-form/${name}`);
    assert.ok(Object.keys(loaded).length > 0, name);
  }
});

test("an empty draft's basics step asks for the role and the property type", () => {
  assert.deepEqual(Object.keys(stepErrors('basics', EMPTY_DRAFT)), ['role', 'propertyType']);
});

test('a saved draft that is not an object restores to the empty draft', () => {
  assert.equal(restoreDraft(null), EMPTY_DRAFT);
  assert.equal(restoreDraft('nonsense'), EMPTY_DRAFT);
});
