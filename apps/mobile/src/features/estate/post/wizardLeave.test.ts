import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { answersHeld, asDraftStep, canSaveQuietly, canSaveStep, openingStep } from './draftFlow.ts';
import { backAction, createQuietSaves, leaveWarning, type LeaveWork } from './wizardLeave.ts';

const BASICS: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', purpose: 'rent', category: 'residential', propertyType: 'apartment' };
const STARTED: OwnerListingDraft = { ...BASICS, serverId: 'draft-1', serverKey: 'rent|owner' };
const LOCATED: OwnerListingDraft = { ...STARTED, pincode: '580020', city: 'Dharwad', state: 'Karnataka', locality: 'Vidyanagar' };

const work = (patch: Partial<LeaveWork>): LeaveWork => ({
  saved: LOCATED,
  draft: LOCATED,
  unsentPhotos: 0,
  hasVideo: false,
  isEditing: false,
  ...patch,
});

describe('Back', () => {
  test('goes one step', () => {
    assert.deepEqual(backAction('review', false), { kind: 'step', to: 'amenities' });
    assert.deepEqual(backAction('location', false), { kind: 'step', to: 'basics' });
  });

  test('leaves from the first step and waits while a step saves', () => {
    assert.deepEqual(backAction('basics', false), { kind: 'leave' });
    assert.deepEqual(backAction('photos', true), { kind: 'wait' });
  });
});

describe('leaving', () => {
  test('nothing to lose asks nothing', () => {
    assert.equal(leaveWarning(work({})), null);
    assert.equal(leaveWarning(work({ saved: EMPTY_DRAFT, draft: EMPTY_DRAFT })), null);
    // The server's ids arriving is not an answer the poster typed.
    assert.equal(leaveWarning(work({ saved: BASICS, draft: STARTED })), null);
  });

  test('asks when an answer changed since the last save, and says the draft stays', () => {
    const warning = leaveWarning(work({ draft: { ...LOCATED, locality: 'Keshwapur' } }));
    assert.match(warning?.message ?? '', /since the last save/);
    assert.match(warning?.message ?? '', /My listings/);
  });

  test('a brand-new form with answers has no draft to fall back on', () => {
    const warning = leaveWarning(work({ saved: EMPTY_DRAFT, draft: BASICS }));
    assert.doesNotMatch(warning?.message ?? '', /My listings/);
  });

  test('asks for photos still to upload and for a picked video', () => {
    assert.match(leaveWarning(work({ unsentPhotos: 1 }))?.message ?? '', /1 photo /);
    assert.match(leaveWarning(work({ unsentPhotos: 3 }))?.message ?? '', /3 photos /);
    assert.match(leaveWarning(work({ hasVideo: true }))?.message ?? '', /video/);
  });

  test('an edit speaks of the listing, not of a draft', () => {
    const warning = leaveWarning(work({ isEditing: true, draft: { ...LOCATED, price: '9' } }));
    assert.match(warning?.message ?? '', /your listing/);
    assert.doesNotMatch(warning?.message ?? '', /draft/);
  });
});

describe('saving without moving on', () => {
  test('only a finished step of a started draft', () => {
    assert.equal(canSaveStep('location', LOCATED, false), true);
    assert.equal(canSaveStep('location', { ...LOCATED, locality: '' }, false), false);
    assert.equal(canSaveStep('location', { ...LOCATED, serverId: '' }, false), false);
    // Purpose changed: saving would delete the draft, which is only done when asked.
    assert.equal(canSaveStep('location', { ...LOCATED, purpose: 'sale' }, false), false);
  });
});

describe('saving as the app goes away', () => {
  test('a started draft is saved even with its step half answered', () => {
    assert.equal(canSaveQuietly({ ...LOCATED, locality: '' }, false), true);
  });

  test('never a posted listing, a draft not started, or one a save would replace', () => {
    assert.equal(canSaveQuietly(LOCATED, true), false);
    assert.equal(canSaveQuietly(BASICS, false), false);
    assert.equal(canSaveQuietly({ ...LOCATED, purpose: 'sale' }, false), false);
  });
});

describe('what a save leaves behind', () => {
  test('text the save held back still warns; what it sent does not', () => {
    const typed = { ...LOCATED, title: 'ab', price: '15,000' };
    const held = answersHeld(LOCATED, typed, 'review');
    assert.equal(held.title, LOCATED.title);
    assert.equal(held.price, '15,000');
    assert.match(leaveWarning(work({ saved: held, draft: typed }))?.message ?? '', /will be lost/);
  });

  test('a title typed on the photos step is not saved by going back and leaving an earlier one', () => {
    const typed = { ...LOCATED, title: 'Sunny flat' };
    assert.equal(answersHeld(LOCATED, typed, 'pricing').title, '');
    assert.equal(answersHeld(LOCATED, typed, 'photos').title, 'Sunny flat');
  });

  test('steps not reached yet are nothing to lose', () => {
    assert.equal(leaveWarning(work({ saved: answersHeld(LOCATED, LOCATED, 'location') })), null);
  });
});

describe('a save made as the app went away', () => {
  test('is finished before one the poster asked for, and before the next quiet one', async () => {
    const saves = createQuietSaves();
    const order: string[] = [];
    let finish = () => {};
    saves.run(() => new Promise<void>((resolve) => (finish = resolve)).then(() => void order.push('first')));
    saves.run(async () => void order.push('second'));
    const asked = saves.settled().then(() => order.push('asked'));
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(order, []);

    finish();
    await asked;
    assert.deepEqual(order, ['first', 'second', 'asked']);
  });

  test('that failed holds nothing up', async () => {
    const saves = createQuietSaves();
    saves.run(() => Promise.reject(new Error('offline')));
    await saves.settled();
  });
});

describe('opening at a step', () => {
  test('only a real step name is taken from the link', () => {
    assert.equal(asDraftStep('photos'), 'photos');
    assert.equal(asDraftStep('done'), undefined);
    assert.equal(asDraftStep(['photos']), undefined);
    assert.equal(asDraftStep(undefined), undefined);
  });

  test('a posted listing opens where asked, else at the start', () => {
    assert.equal(openingStep(LOCATED, { wanted: 'photos', isEditing: true }), 'photos');
    assert.equal(openingStep(LOCATED, { isEditing: true }), 'basics');
  });

  test('a draft never skips a step that is still unanswered', () => {
    assert.equal(openingStep(LOCATED, { wanted: 'photos', isEditing: false }), 'details');
    const priced = { ...LOCATED, bedrooms: '2', area: '1050', price: '15,000' };
    assert.equal(openingStep(priced, { wanted: 'photos', isEditing: false }), 'photos');
    assert.equal(openingStep(priced, { wanted: 'location', isEditing: false }), 'location');
    assert.equal(openingStep(priced, { isEditing: false }), 'photos');
  });
});
