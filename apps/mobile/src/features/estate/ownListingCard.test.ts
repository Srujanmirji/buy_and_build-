import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Listing } from '@buybuild/contracts/types';
import { cardActionLabel, ownListingCard, ownListingHref } from './ownListingCard.ts';

const NOW = new Date('2026-12-25T10:00:00Z');
const SOON = '2026-12-30T10:00:00Z';
const LATER = '2027-02-01T10:00:00Z';

const listing = (status: Listing['status'], extra: Partial<Listing> = {}) => ({
  status,
  expiresAt: null,
  coverImageUrl: '/photo.webp',
  ...extra,
});
const card = (status: Listing['status'], extra: Partial<Listing> = {}) => ownListingCard(listing(status, extra), NOW);

describe('a listing card’s actions', () => {
  test('a draft is continued', () => {
    assert.deepEqual(card('draft'), { primary: 'continue', menu: ['delete'], note: 'Finish and post it', canAddPhotos: false });
  });

  test('live: nothing is urged until its last week', () => {
    const live = card('published', { expiresAt: LATER });
    assert.equal(live.primary, null);
    assert.deepEqual(live.menu, ['edit', 'pause', 'mark_unavailable', 'delete']);
    assert.equal(live.note, null);
  });

  test('live in its last week, or past its date, is kept live', () => {
    for (const expiresAt of [SOON, '2026-12-20T10:00:00Z']) {
      const due = card('published', { expiresAt });
      assert.equal(due.primary, 'keep_live', expiresAt);
      assert.deepEqual(due.menu, ['edit', 'pause', 'mark_unavailable', 'delete']);
      assert.match(due.note ?? '', /search/);
    }
  });

  test('paused is resumed, expired is renewed', () => {
    assert.deepEqual(card('paused'), { primary: 'resume', menu: ['edit', 'delete'], note: 'Hidden from buyers', canAddPhotos: false });
    const expired = card('expired');
    assert.equal(expired.primary, 'renew');
    assert.deepEqual(expired.menu, ['edit', 'delete']);
    assert.match(expired.note ?? '', /Renew/);
  });

  test('rented or sold can be put back from the menu', () => {
    const gone = card('unavailable');
    assert.equal(gone.primary, null);
    assert.deepEqual(gone.menu, ['edit', 'put_back', 'delete']);
  });

  test('taken down or archived is posted again', () => {
    for (const status of ['rejected', 'archived'] as const) {
      assert.equal(card(status).primary, 'post_again', status);
      assert.deepEqual(card(status).menu, ['delete'], status);
    }
  });

  test('waiting for our team can be edited or deleted', () => {
    for (const status of ['pending_review', 'under_review', 'changes_required'] as const) {
      assert.equal(card(status).primary, null, status);
      assert.deepEqual(card(status).menu, ['edit', 'delete'], status);
    }
  });

  test('offers to add photos where there are none and buyers will see them', () => {
    const none = { coverImageUrl: null };
    for (const status of ['published', 'paused', 'pending_review', 'expired'] as const) {
      assert.equal(card(status, none).canAddPhotos, true, status);
    }
    for (const status of ['draft', 'unavailable', 'rejected', 'archived'] as const) {
      assert.equal(card(status, none).canAddPhotos, false, status);
    }
    assert.equal(card('published').canAddPhotos, false);
  });

  test('names each action in the owner’s words', () => {
    assert.deepEqual(
      (['continue', 'edit', 'post_again', 'renew', 'mark_unavailable'] as const).map((action) => cardActionLabel(action, 'rent')),
      ['Continue', 'Edit listing', 'Post again', 'Renew', 'Mark rented'],
    );
  });

  test('Add photos opens posting at the photo step', () => {
    assert.equal(ownListingHref('id-1', 'published', 'photos'), '/sell/property?edit=id-1&step=photos');
    assert.equal(ownListingHref('id-1', 'draft', 'photos'), '/sell/property?draft=id-1&step=photos');
    assert.equal(ownListingHref('id-1', 'draft'), '/sell/property?draft=id-1');
  });
});
