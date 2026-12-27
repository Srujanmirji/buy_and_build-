import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { OwnedListing, PublicListing, UpdateListingRequest } from '@buybuild/contracts/types';
import {
  EMPTY_DRAFT,
  toFields,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import {
  FIXED_ANSWERS_MESSAGE,
  canEdit,
  canPostAgain,
  editChanges,
  editBadge,
  editExplainer,
  placeNote,
  explainerParts,
  editedNotice,
  openForEdit,
  postAgainNote,
  readPostAgainNotice,
  saveEdit,
  startPostAgain,
  type PostAgainApi,
} from './editFlow.ts';

const POSTED: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'rent',
  category: 'residential',
  propertyType: 'apartment',
  pincode: '580020',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  title: 'Sunny 2 BHK',
  description: 'Near the park.',
  bedrooms: '2',
  price: '28000',
};

/** The listing read back the way the server returns it to its owner. */
function owned(draft: OwnerListingDraft, status = 'published', id = 'live-1'): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const {
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
    ...shown
  } = sent;
  return {
    listing: {
      ...shown,
      id,
      listingCode: 'PROP-2026-000009',
      isVerified: false,
      isAvailable: true,
      publishedAt: null,
    } as PublicListing,
    status,
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
  };
}

function updateApi(status = 'published') {
  const sent: [string, UpdateListingRequest][] = [];
  return {
    sent,
    api: {
      update: async (id: string, patch: UpdateListingRequest) => {
        sent.push([id, patch]);
        return { status };
      },
    },
  };
}

describe('which listings open the wizard', () => {
  test('live, paused, sold, expired and waiting listings are edited; drafts, taken-down and archived are not', () => {
    for (const status of [
      'published',
      'paused',
      'unavailable',
      'expired',
      'pending_review',
      'changes_required',
      'under_review',
    ]) {
      assert.equal(canEdit(status), true, status);
    }
    for (const status of ['draft', 'rejected', 'archived'])
      assert.equal(canEdit(status), false, status);
  });

  test('only a taken-down or archived listing is posted again', () => {
    assert.equal(canPostAgain('rejected'), true);
    assert.equal(canPostAgain('archived'), true);
    for (const status of [
      'published',
      'paused',
      'draft',
      'expired',
      'unavailable',
      'pending_review',
    ]) {
      assert.equal(canPostAgain(status), false, status);
    }
  });
});

describe('editing sends only what changed', () => {
  test('a listing opened and saved untouched sends nothing', async () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    const { api, sent } = updateApi();
    const result = await saveEdit(draft, baseline, api);
    assert.deepEqual(sent, []);
    assert.equal(result.isAwaitingCheck, false);
  });

  test('a changed rent goes alone, on the listing itself', async () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    const { api, sent } = updateApi();
    await saveEdit({ ...draft, price: '30000' }, baseline, api);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.[0], 'live-1');
    assert.deepEqual(Object.keys(sent[0]?.[1] ?? {}), ['monthlyRentPaise']);
    assert.equal(sent[0]?.[1].monthlyRentPaise, 3_000_000);
  });

  test('the confirmation is not asked again on a posted listing', () => {
    assert.equal(openForEdit(owned(POSTED)).draft.isOwner, true);
  });

  test('saving twice sends a change once: the next save compares with what was last saved', async () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    const { api, sent } = updateApi();
    const edited = { ...draft, title: 'Sunny 2 BHK near the park' };
    const first = await saveEdit(edited, baseline, api);
    await saveEdit(edited, first.baseline, api);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.[1].title, 'Sunny 2 BHK near the park');
  });

  test('an emptied description is cleared, not left as it was', () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    assert.equal(editChanges({ ...draft, description: '' }, baseline).description, '');
  });

  test('text the server would refuse for contact details is not sent', () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    const changes = editChanges({ ...draft, title: 'Call 98450 12345 now' }, baseline);
    assert.equal('title' in changes, false);
  });

  test('who is posting and rent or sale cannot change: nothing is sent and no other listing is started', async () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    const { api, sent } = updateApi();
    await assert.rejects(
      saveEdit({ ...draft, purpose: 'sale' }, baseline, api),
      new Error(FIXED_ANSWERS_MESSAGE),
    );
    await assert.rejects(
      saveEdit({ ...draft, role: 'agent', agentMandate: 'authorized_agent' }, baseline, api),
      new Error(FIXED_ANSWERS_MESSAGE),
    );
    assert.deepEqual(sent, []);
  });

  test('a refused save passes the failure on and keeps the baseline, so the retry sends the change again', async () => {
    const { draft, baseline } = openForEdit(owned(POSTED));
    const edited = { ...draft, price: '31000' };
    await assert.rejects(
      saveEdit(edited, baseline, {
        update: async () => {
          throw new Error('Offline.');
        },
      }),
      /Offline/,
    );
    const { api, sent } = updateApi();
    await saveEdit(edited, baseline, api);
    assert.equal(sent.length, 1);
  });
});

describe("what an edit does, said from the server's own answer", () => {
  test('an edit the server put back in review says so; one that stayed live does not', async () => {
    const { draft, baseline } = openForEdit(
      owned({ ...POSTED, role: 'agent', agentMandate: 'authorized_agent' }),
    );
    const edited = { ...draft, price: '30000' };
    const back = await saveEdit(edited, baseline, updateApi('pending_review').api);
    assert.equal(back.isAwaitingCheck, true);
    const stayed = await saveEdit(edited, baseline, updateApi('published').api);
    assert.equal(stayed.isAwaitingCheck, false);
    assert.match(editedNotice(true, true), /checks them before your listing shows again/);
    assert.equal(editedNotice(false, true), 'Buyers see the new version now.');
    assert.equal(editedNotice(false, false), 'Your changes are saved.');
  });

  test('the explainer tells an owner it stays live and an agent or builder what sends it back', () => {
    assert.match(editExplainer('owner', 'published'), /stays live/);
    assert.match(editExplainer('owner', 'published'), /registered as an agent or builder/);
    assert.doesNotMatch(editExplainer('owner', 'paused'), /stays live/);
    for (const role of ['agent', 'builder'] as const)
      assert.match(editExplainer(role, 'published'), /back to our team/);
    assert.match(editExplainer('agent', 'pending_review'), /waiting for our team/);
  });

  test('the badge after a save says whether buyers can see the listing', () => {
    assert.equal(editBadge('published', false), 'Live');
    assert.equal(editBadge('published', true), 'Waiting for approval');
    assert.equal(editBadge('pending_review', false), 'Waiting for approval');
    assert.equal(editBadge('paused', false), 'Paused');
    assert.equal(editBadge('sold', false), null);
  });

  test('the explainer is drawn as a heading, the reason, and that changes are saved', () => {
    const { title, body, saved } = explainerParts(editExplainer('owner', 'published'));
    assert.equal(title, 'Your listing usually stays live while you edit');
    assert.match(body, /^If your account .* sends it back to our team first\.$/);
    assert.equal(saved, 'Changes are saved as you go.');
    assert.deepEqual(explainerParts(editExplainer('owner', 'paused')), {
      title: 'Changes are saved as you go',
      body: '',
      saved: '',
    });
  });
});

describe('Post again', () => {
  function postAgainApi(fail?: 'update') {
    const calls = {
      start: 0,
      update: [] as [string, UpdateListingRequest][],
      remove: [] as string[],
    };
    const api: PostAgainApi = {
      getOwn: async () => owned(POSTED, 'rejected', 'old-1'),
      start: async () => {
        calls.start += 1;
        return { id: 'new-1' };
      },
      update: async (id, patch) => {
        calls.update.push([id, patch]);
        if (fail) throw new Error('Could not save your answers.');
      },
      remove: async (id) => {
        calls.remove.push(id);
      },
    };
    return { api, calls };
  }

  test('starts a new draft carrying the answers, text included, and leaves the old listing alone', async () => {
    const { api, calls } = postAgainApi();
    assert.equal(await startPostAgain('old-1', api), 'new-1');
    assert.equal(calls.start, 1);
    assert.equal(calls.update.length, 1);
    assert.equal(calls.update[0]?.[0], 'new-1');
    assert.equal(calls.update[0]?.[1].title, 'Sunny 2 BHK');
    assert.equal(calls.update[0]?.[1].description, 'Near the park.');
    assert.deepEqual(calls.remove, []);
  });

  test('a draft that could not be filled is deleted, and the failure is passed on', async () => {
    const { api, calls } = postAgainApi('update');
    await assert.rejects(startPostAgain('old-1', api), /Could not save your answers/);
    assert.deepEqual(calls.remove, ['new-1']);
  });

  test('the note says the photos are not copied, and the 30-day check only for a take-down', () => {
    assert.match(postAgainNote('rejected'), /add them again/);
    assert.match(postAgainNote('rejected'), /30 days/);
    assert.match(postAgainNote('archived'), /add them again/);
    assert.doesNotMatch(postAgainNote('archived'), /30 days/);
  });

  test('the notice is read from link parameters only when the code is a listing code', () => {
    assert.deepEqual(readPostAgainNotice('PROP-2026-000009', 'Photos were of another flat.'), {
      listingCode: 'PROP-2026-000009',
      reason: 'Photos were of another flat.',
    });
    assert.deepEqual(readPostAgainNotice('PROP-2026-000009', undefined), {
      listingCode: 'PROP-2026-000009',
      reason: '',
    });
    for (const code of [undefined, '', 'hello', 'PROP-2026-000009/../x', ['PROP-2026-000009']]) {
      assert.equal(readPostAgainNotice(code, 'x'), null);
    }
    assert.equal(readPostAgainNotice('PROP-2026-000009', 'a'.repeat(5000))?.reason.length, 1000);
  });
});

test('the location step of an edit says that moving the property costs the Verified badge', () => {
  assert.match(placeNote(true, 'location'), /Verified badge/);
  assert.equal(placeNote(true, 'pricing'), '');
  assert.equal(placeNote(false, 'location'), '');
});
