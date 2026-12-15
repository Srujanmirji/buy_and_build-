import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editListingPath, nextActions, notUploaded } from './post-health.ts';
import { strengthOf } from './listing-strength.ts';

const HEALTH = {
  percent: 60,
  tips: [
    { text: 'Add three more photos.', fix: 'photos' as const, step: 'photos' as const },
    { text: 'Say how big it is.', fix: 'details' as const, step: 'details' as const },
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

test('each next action says the step of the edit form that asks for it', () => {
  const actions = nextActions(HEALTH, { isVerified: false, status: 'published' });
  assert.deepEqual(
    actions.map((action) => action.step),
    ['photos', 'details', undefined],
  );
});

test('every strength tip names a step, and the edit link opens on it', () => {
  const { tips } = strengthOf({
    isRent: true,
    isPlot: false,
    asksBedrooms: true,
    photoCount: 0,
    hasType: false,
    hasLocation: false,
    hasPrice: false,
    hasArea: false,
    hasBedrooms: false,
    hasFurnishing: false,
    hasDeposit: false,
    hasAvailableFrom: false,
    hasPossession: false,
    descriptionLength: 0,
  });
  assert.ok(tips.length > 5);
  const steps = new Map(tips.map((tip) => [tip.text, tip.step]));
  assert.equal(steps.get('Add the pincode and locality.'), 'location');
  assert.equal(steps.get('Add the monthly rent.'), 'pricing');
  assert.equal(steps.get('Add the security deposit.'), 'pricing');
  assert.equal(steps.get('Add the built-up area.'), 'details');
  assert.equal(steps.get('Choose what kind of property it is.'), 'basics');
  assert.equal(steps.get('Describe it in a few lines: light, neighbours, what is nearby.'), 'photos');
});

test('the edit path opens a listing, on a step when one is named', () => {
  assert.equal(editListingPath('abc-1'), '/properties/edit/abc-1');
  assert.equal(editListingPath('abc-1', 'basics'), '/properties/edit/abc-1');
  assert.equal(editListingPath('abc-1', 'photos'), '/properties/edit/abc-1?step=photos');
});
