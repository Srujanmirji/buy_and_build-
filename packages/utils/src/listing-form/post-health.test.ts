import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextActions, notUploaded } from './post-health.ts';

const HEALTH = {
  percent: 60,
  tips: [
    { text: 'Add three more photos.', fix: 'photos' as const },
    { text: 'Say how big it is.', fix: 'details' as const },
  ],
};

test('next actions are the strength tips, then the Verified badge, three at most', () => {
  const actions = nextActions(HEALTH, { isVerified: false, status: 'published' });
  assert.deepEqual(
    actions.map((action) => action.label),
    ['Add photos', 'Add details', 'Get verified'],
  );
});

test('a listing waiting for review, or already verified, is not offered the badge', () => {
  assert.deepEqual(nextActions({ percent: 100, tips: [] }, { isVerified: false, status: 'pending_review' }), []);
  assert.deepEqual(nextActions({ percent: 100, tips: [] }, { isVerified: true, status: 'published' }), []);
});

test('what did not upload is said in one sentence', () => {
  assert.equal(notUploaded({ photos: 0, floorPlans: 0, media: ['video'] }), 'The video did not upload.');
  assert.equal(notUploaded({ photos: 1, floorPlans: 0, media: [] }), 'One photo did not upload.');
  assert.equal(
    notUploaded({ photos: 2, floorPlans: 1, media: ['video'] }),
    '2 photos, one floor plan and the video did not upload.',
  );
  assert.equal(notUploaded({ photos: 0, floorPlans: 0, media: [] }), '');
});
