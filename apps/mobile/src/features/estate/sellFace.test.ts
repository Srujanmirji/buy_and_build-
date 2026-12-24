import assert from 'node:assert/strict';
import test from 'node:test';
import { applyingTitleLook, sellFace } from './sellFace.ts';

const nothing = { isLoading: false, application: null, listings: 0, leads: 0 } as const;

test('no face is chosen until the requests have settled', () => {
  assert.equal(sellFace({ ...nothing, isLoading: true }), 'loading');
});

test('only an application in progress takes over the tab', () => {
  for (const application of [
    'submitted',
    'identity_review',
    'professional_review',
    'more_info_required',
  ] as const) {
    assert.equal(sellFace({ ...nothing, application, listings: 2, leads: 5 }), 'applying');
  }
  for (const application of ['draft', 'rejected', 'approved'] as const) {
    assert.equal(sellFace({ ...nothing, application, listings: 2, leads: 5 }), 'hub');
    assert.equal(sellFace({ ...nothing, application }), 'nothing');
  }
});

test('nothing posted and nobody asking, or else the hub', () => {
  assert.equal(sellFace(nothing), 'nothing');
  assert.equal(sellFace({ ...nothing, leads: 1 }), 'hub');
  // A request that failed is not "nothing": the hub's section says why.
  assert.equal(sellFace({ ...nothing, listings: undefined }), 'hub');
});

test('a title with a long word is smaller and wider, and takes the row with large text', () => {
  assert.deepEqual(applyingTitleLook('We need a little more', 1), {
    isLongWord: false,
    width: '64%',
  });
  assert.deepEqual(applyingTitleLook('With our verification team', 1), {
    isLongWord: true,
    width: '74%',
  });
  assert.deepEqual(applyingTitleLook('Identity being checked', 1.3), {
    isLongWord: false,
    width: '100%',
  });
});
