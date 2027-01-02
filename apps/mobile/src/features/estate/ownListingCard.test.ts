import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AgentApplicationStatus, Listing } from '@buybuild/contracts/types';
import {
  cardActionLabel,
  cardControls,
  ownListingCard,
  ownListingHref,
  shownVerified,
} from './ownListingCard.ts';

const NOW = new Date('2026-12-25T10:00:00Z');
const SOON = '2026-12-30T10:00:00Z';
const LATER = '2027-02-01T10:00:00Z';

const listing = (status: Listing['status'], extra: Partial<Listing> = {}) => ({
  status,
  expiresAt: null,
  coverImageUrl: '/photo.webp',
  isVerified: false,
  ...extra,
});
const card = (status: Listing['status'], extra: Partial<Listing> = {}) =>
  ownListingCard(listing(status, extra), NOW);

describe('a listing card’s actions', () => {
  test('a draft is continued', () => {
    assert.deepEqual(card('draft'), {
      primary: 'continue',
      menu: ['delete'],
      note: 'Buyers cannot see this',
      verified: null,
      canAddPhotos: false,
    });
  });

  test('live: nothing is urged until its last week', () => {
    const live = card('published', { expiresAt: LATER });
    assert.equal(live.primary, null);
    assert.deepEqual(live.menu, ['edit', 'papers', 'pause', 'mark_unavailable', 'delete']);
    assert.equal(live.note, null);
  });

  test('live in its last week, or past its date, is kept live', () => {
    for (const expiresAt of [SOON, '2026-12-20T10:00:00Z']) {
      const due = card('published', { expiresAt });
      assert.equal(due.primary, 'keep_live', expiresAt);
      assert.deepEqual(due.menu, ['edit', 'papers', 'pause', 'mark_unavailable', 'delete']);
      assert.match(due.note ?? '', /search/);
    }
  });

  test('paused is resumed, expired is renewed', () => {
    assert.deepEqual(card('paused'), {
      primary: 'resume',
      menu: ['edit', 'papers', 'delete'],
      note: 'Hidden from buyers',
      verified: 'Not verified',
      canAddPhotos: false,
    });
    const expired = card('expired');
    assert.equal(expired.primary, 'renew');
    assert.deepEqual(expired.menu, ['edit', 'papers', 'delete']);
    assert.match(expired.note ?? '', /Renew/);
  });

  test('rented or sold can be put back from the menu', () => {
    const gone = card('unavailable');
    assert.equal(gone.primary, null);
    assert.deepEqual(gone.menu, ['edit', 'papers', 'put_back', 'delete']);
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
      assert.deepEqual(card(status).menu, ['edit', 'papers', 'delete'], status);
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

  test('a listing says whether it is verified, and asks for papers only until it is', () => {
    const verified = card('published', { isVerified: true, expiresAt: LATER });
    assert.equal(verified.verified, 'Verified by Buy N Build');
    assert.deepEqual(verified.menu, ['edit', 'pause', 'mark_unavailable', 'delete']);
    assert.equal(card('pending_review').verified, 'Not verified');
    // Nothing can be added to these, so nothing is said to be missing.
    for (const status of ['draft', 'rejected', 'archived'] as const) {
      assert.equal(card(status).verified, null, status);
      assert.equal(card(status).menu.includes('papers'), false, status);
    }
    assert.equal(cardActionLabel('papers', 'sale'), 'Add your papers');
  });

  test('never calls an agent or builder verified, nor anyone before that is known', () => {
    const mark = 'Verified by Buy N Build';
    const applied = { status: 'draft' } as unknown as AgentApplicationStatus;
    assert.equal(shownVerified(mark, null, 'user'), mark);
    assert.equal(shownVerified(mark, undefined, 'user'), null);
    assert.equal(shownVerified(mark, applied, 'user'), null);
    assert.equal(shownVerified(mark, null, 'agent'), null);
  });

  test('names each action in the owner’s words', () => {
    assert.deepEqual(
      (['continue', 'edit', 'post_again', 'renew', 'mark_unavailable'] as const).map((action) =>
        cardActionLabel(action, 'rent'),
      ),
      ['Continue', 'Edit listing', 'Post again', 'Renew', 'Mark rented'],
    );
  });

  test('Add photos opens posting at the photo step', () => {
    assert.equal(
      ownListingHref('id-1', 'published', 'photos'),
      '/sell/property?edit=id-1&step=photos',
    );
    assert.equal(
      ownListingHref('id-1', 'draft', 'photos'),
      '/sell/property?draft=id-1&step=photos',
    );
    assert.equal(ownListingHref('id-1', 'draft'), '/sell/property?draft=id-1');
  });
});

describe('how a card on My listings reaches its actions', () => {
  const states: [Listing['status'], Partial<Listing>][] = [
    ['draft', {}],
    ['published', { expiresAt: LATER }],
    ['published', { expiresAt: SOON }],
    ['paused', {}],
    ['unavailable', {}],
    ['expired', {}],
    ['rejected', {}],
    ['archived', {}],
    ['pending_review', {}],
  ];

  test('nothing is lost: the button, the sheet or the Delete link reaches every action', () => {
    for (const [status, extra] of states) {
      const { primary, menu } = card(status, extra);
      const { button, tap } = cardControls(listing(status, extra), NOW);
      const opensSheet = button === 'manage' || tap === 'sheet';
      // A taken-down card has no sheet: what is not its button is its Delete link.
      const beside = opensSheet || tap === 'none' ? menu : [];
      const reached = [...(button === 'manage' ? [] : [button]), ...beside];
      assert.deepEqual(reached.sort(), [...(primary ? [primary] : []), ...menu].sort(), status);
      if (tap === 'none') assert.deepEqual(menu, ['delete'], status);
    }
  });

  test('the sheet offers the page buyers see whenever there is one', () => {
    for (const [status, extra] of states) {
      const controls = cardControls(listing(status, extra), NOW);
      const hasPage = status === 'published' || status === 'unavailable';
      assert.equal(controls.canView, hasPage, status);
      if (controls.tap === 'page') assert.equal(hasPage, true, status);
    }
  });

  test('a card that needs nothing has Manage, and one that does has that button', () => {
    assert.equal(cardControls(listing('published', { expiresAt: LATER }), NOW).button, 'manage');
    assert.equal(cardControls(listing('published', { expiresAt: SOON }), NOW).button, 'keep_live');
    assert.equal(cardControls(listing('draft'), NOW).button, 'continue');
  });
});
