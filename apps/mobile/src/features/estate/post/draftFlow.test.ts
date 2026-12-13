import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { OwnedListing, PublicListing, StartListingDraftRequest, UpdateListingRequest } from '@buybuild/contracts/types';
import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { purposePatch } from '@buybuild/utils/listing-form/post-basics';
import {
  canLeave,
  draftPatch,
  errorsFor,
  nextStep,
  pickDraft,
  pincodePatch,
  resumeStep,
  saveDraft,
  savePlan,
  type DraftApi,
} from './draftFlow.ts';

const BASICS: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', purpose: 'rent', category: 'residential', propertyType: 'apartment' };
const LOCATED: OwnerListingDraft = { ...BASICS, pincode: '580020', city: 'Dharwad', state: 'Karnataka', locality: 'Vidyanagar' };

/** A fake server that records what it was sent. */
function fakeApi(fail?: 'update') {
  const calls: { start: StartListingDraftRequest[]; update: [string, UpdateListingRequest][]; remove: string[] } = {
    start: [],
    update: [],
    remove: [],
  };
  const api: DraftApi = {
    start: async (body) => {
      calls.start.push(body);
      return { id: `draft-${calls.start.length}` };
    },
    update: async (id, patch) => {
      calls.update.push([id, patch]);
      if (fail === 'update') throw new Error('Could not save your changes.');
      return null;
    },
    remove: async (id) => {
      calls.remove.push(id);
    },
  };
  return { api, calls };
}

/** The draft read back the way the server returns it (as the website's round-trip test does). */
function asOwned(draft: OwnerListingDraft, id = 'listing-1'): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const { relationship, unitNoPrivate, exactAddressPrivate, noBrokerResponses, isExclusive, shownBy, secondaryPhone, ...shown } = sent;
  return {
    listing: { ...shown, id, listingCode: 'PROP-2026-000001', isVerified: false, isAvailable: false, publishedAt: null } as PublicListing,
    status: 'draft',
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
  };
}

describe('step errors gate Next', () => {
  test('an empty basics step cannot be left, and says why', () => {
    assert.equal(canLeave('basics', EMPTY_DRAFT), false);
    const errors = errorsFor('basics', EMPTY_DRAFT);
    assert.ok(errors.role);
    assert.ok(errors.propertyType);
  });

  test('an agent must say how they were authorised', () => {
    assert.ok(errorsFor('basics', { ...BASICS, role: 'agent' }).agentMandate);
    assert.equal(canLeave('basics', { ...BASICS, role: 'agent', agentMandate: 'exclusive_agent' }), true);
  });

  test('location needs a pincode the lookup recognised, and a locality', () => {
    assert.equal(canLeave('location', { ...LOCATED, city: '' }), false);
    assert.ok(errorsFor('location', { ...LOCATED, locality: ' ' }).locality);
    assert.equal(canLeave('location', LOCATED), true);
  });

  test('a changed pincode forgets the old city, so it cannot pass on a stale one', () => {
    assert.equal(canLeave('location', { ...LOCATED, ...pincodePatch('58002') }), false);
    assert.deepEqual(pincodePatch('58 00-21x9'), { pincode: '580021', city: '', state: '' });
  });

  test('basics then location then done', () => {
    assert.equal(nextStep('basics'), 'location');
    assert.equal(nextStep('location'), 'done');
  });
});

describe('saving', () => {
  test('leaving step 1 starts the draft, then sends the answers to it', async () => {
    const { api, calls } = fakeApi();
    const draft = { ...BASICS, propertyType: 'commercial_office' as const, category: 'commercial' as const, propertySubtype: 'ready_to_move' };
    const started: OwnerListingDraft[] = [];
    const saved = await saveDraft(draft, api, (s) => started.push(s));

    assert.deepEqual(calls.start, [{ purpose: 'rent', propertyType: 'commercial_office', relationship: 'owner', city: undefined, state: undefined }]);
    assert.equal(saved.serverId, 'draft-1');
    assert.equal(started[0]?.serverId, 'draft-1');
    assert.equal(calls.update.length, 1);
    const [id, patch] = calls.update[0]!;
    assert.equal(id, 'draft-1');
    // Never the fields a draft fixes for life, nor text these steps do not ask.
    for (const key of ['purpose', 'relationship', 'referralCode', 'title', 'description']) assert.equal(key in patch, false, key);
    assert.equal(patch.propertySubtype, 'ready_to_move');
  });

  test('leaving step 2 only patches the same draft, with the place', async () => {
    const { api, calls } = fakeApi();
    const first = await saveDraft(BASICS, api);
    await saveDraft({ ...first, pincode: '580020', city: 'Dharwad', state: 'Karnataka', locality: 'Vidyanagar' }, api);

    assert.equal(calls.start.length, 1);
    const [id, patch] = calls.update[1]!;
    assert.equal(id, 'draft-1');
    assert.equal(patch.pincode, '580020');
    assert.equal(patch.city, 'Dharwad');
    assert.equal(patch.localityPublic, 'Vidyanagar');
  });

  test('a failed edit keeps the started draft, so Retry does not start a second', async () => {
    const failing = fakeApi('update');
    let kept: OwnerListingDraft = BASICS;
    await assert.rejects(saveDraft(BASICS, failing.api, (s) => (kept = s)));
    assert.equal(kept.serverId, 'draft-1');
    assert.deepEqual(savePlan(kept), { kind: 'patch', id: 'draft-1' });
  });

  test('changing purpose replaces the draft, deleting the old one', async () => {
    const { api, calls } = fakeApi();
    const first = await saveDraft(BASICS, api);
    const changed = { ...first, ...purposePatch(first, 'sale') };
    assert.deepEqual(savePlan(changed), { kind: 'restart', deleteId: 'draft-1' });
    const second = await saveDraft(changed, api);
    assert.deepEqual(calls.remove, ['draft-1']);
    assert.equal(second.serverId, 'draft-2');
  });

  test('the patch carries no title even when a resumed draft has one', () => {
    assert.equal('title' in draftPatch({ ...LOCATED, title: 'Old title with 9876543210', serverId: 'x' }), false);
  });
});

describe('resuming', () => {
  test('the newest draft is the one carried on', () => {
    const listings = [
      { id: 'live', status: 'published', createdAt: '2026-12-12T00:00:00Z' },
      { id: 'old', status: 'draft', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'new', status: 'draft', createdAt: '2026-12-10T00:00:00Z' },
    ];
    assert.equal(pickDraft(listings), 'new');
    assert.equal(pickDraft(listings.filter((l) => l.status !== 'draft')), null);
  });

  test('a server draft comes back as the form, keyed so the next save only patches it', () => {
    const draft = fromOwnedListing(asOwned({ ...LOCATED, role: 'agent', agentMandate: 'authorized_agent' }, 'draft-9'));
    assert.equal(draft.serverId, 'draft-9');
    assert.equal(draft.role, 'agent');
    assert.equal(draft.agentMandate, 'authorized_agent');
    assert.equal(draft.locality, 'Vidyanagar');
    assert.deepEqual(savePlan(draft), { kind: 'patch', id: 'draft-9' });
    assert.equal(resumeStep(draft), 'done');
  });

  test('a draft saved after step 1 resumes on the location step', () => {
    const draft = fromOwnedListing(asOwned(BASICS));
    assert.equal(resumeStep(draft), 'location');
    assert.equal(resumeStep(EMPTY_DRAFT), 'basics');
  });
});
