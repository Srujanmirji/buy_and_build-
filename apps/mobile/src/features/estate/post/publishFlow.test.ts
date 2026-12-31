import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Listing, UpdateListingRequest } from '@buybuild/contracts/types';
import { draftKey } from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { publishDraft, sendVideo, type PickedVideo, type PublishApi } from './publishFlow.ts';

const BASE: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'rent',
  category: 'residential',
  propertyType: 'apartment',
  visitDays: 'weekends',
};
const DRAFT: OwnerListingDraft = { ...BASE, serverId: 'draft-1', serverKey: draftKey(BASE) };
const LIVE = { id: 'draft-1', listingCode: 'BNB-1', status: 'published' } as Listing;
const VIDEO: PickedVideo = { uri: 'file:///walk.mp4', type: 'video/mp4', size: 1024 };

function fakeApi(fail: { publish?: boolean; video?: number; mine?: Listing[] } = {}) {
  const calls = { update: [] as [string, UpdateListingRequest][], remove: [] as string[], publish: [] as string[], video: [] as string[] };
  let videoFailures = fail.video ?? 0;
  const api: PublishApi = {
    start: () => Promise.resolve({ id: 'new' }),
    update: (id, patch) => {
      calls.update.push([id, patch]);
      return Promise.resolve(undefined);
    },
    remove: (id) => {
      calls.remove.push(id);
      return Promise.resolve(undefined);
    },
    publish: (id) => {
      calls.publish.push(id);
      return fail.publish ? Promise.reject(new Error('Add a price before posting.')) : Promise.resolve(LIVE);
    },
    listMine: () => Promise.resolve(fail.mine ?? [{ ...LIVE, status: 'draft' }]),
    uploadVideo: (listingId) => {
      calls.video.push(listingId);
      if (videoFailures > 0) {
        videoFailures -= 1;
        return Promise.reject(new Error('The upload stopped.'));
      }
      return Promise.resolve(undefined);
    },
  };
  return { api, calls };
}

test('posting saves the review answers, publishes the draft, then sends the video', async () => {
  const { api, calls } = fakeApi();
  const result = await publishDraft(DRAFT, VIDEO, api);

  assert.equal(result.kind, 'posted');
  assert.equal(result.kind === 'posted' && result.failedVideo, null);
  assert.deepEqual(calls.update[0]?.[1].visitAvailability, { days: 'weekends', allDay: true });
  assert.deepEqual(calls.publish, ['draft-1']);
  assert.deepEqual(calls.video, ['draft-1']);
});

test('a post refused for contact details names the field and its step, and keeps the draft', async () => {
  const { api, calls } = fakeApi();
  const refused = Object.assign(new Error('Remove the phone number from the title.'), { code: 'TITLE_HAS_CONTACT_DETAILS' });
  api.publish = () => Promise.reject(refused);
  const result = await publishDraft(DRAFT, VIDEO, api);

  assert.equal(result.kind, 'failed');
  assert.deepEqual(result.kind === 'failed' && result.refusal, {
    message: 'Remove the phone number from the title.',
    field: 'title',
    step: 'photos',
  });
  assert.deepEqual(calls.video, []);
});

test('a refused post keeps the draft, says why, and sends no video', async () => {
  const { api, calls } = fakeApi({ publish: true });
  const result = await publishDraft(DRAFT, VIDEO, api);

  assert.deepEqual(result, {
    kind: 'failed',
    message: 'Add a price before posting.',
    refusal: { message: 'Add a price before posting.' },
    saved: DRAFT,
  });
  assert.deepEqual(calls.remove, []);
  assert.deepEqual(calls.video, []);
  // Trying again posts the same draft.
  const again = await publishDraft(DRAFT, VIDEO, fakeApi().api);
  assert.equal(again.kind, 'posted');
});

test('a video that does not go up is handed back; the listing is live anyway', async () => {
  const { api, calls } = fakeApi({ video: 1 });
  const result = await publishDraft(DRAFT, VIDEO, api);

  assert.equal(result.kind, 'posted');
  assert.deepEqual(result.kind === 'posted' && result.failedVideo, { video: VIDEO, refusal: null });

  // Retry sends only the video: nothing is saved or posted a second time.
  assert.equal(await sendVideo(LIVE.id, VIDEO, api), null);
  assert.deepEqual(calls.publish, ['draft-1']);
  assert.equal(calls.update.length, 1);
  assert.deepEqual(calls.video, ['draft-1', 'draft-1']);
});

test('posting with no video picked sends none', async () => {
  const { api, calls } = fakeApi();
  const result = await publishDraft(DRAFT, null, api);
  assert.equal(result.kind === 'posted' && result.failedVideo, null);
  assert.deepEqual(calls.video, []);
});

test('a post whose reply was lost but went through counts as posted, and the video still goes up', async () => {
  const { api, calls } = fakeApi({ publish: true, mine: [LIVE] });
  const result = await publishDraft(DRAFT, VIDEO, api);

  assert.equal(result.kind, 'posted');
  assert.equal(result.kind === 'posted' && result.listing, LIVE);
  assert.deepEqual(calls.video, ['draft-1']);
});

test('a refused post says what to do about a registered professional posting as owner', async () => {
  const refused = Object.assign(new Error('raw server words'), { code: 'PROFESSIONAL_CANNOT_POST_AS_OWNER' });
  const { api } = fakeApi();
  const result = await publishDraft(DRAFT, null, { ...api, publish: () => Promise.reject(refused) });
  assert.equal(result.kind, 'failed');
  if (result.kind === 'failed') assert.match(result.message, /choose Agent or Builder/);
});

test('a video refused for storage says why and is not offered a retry', async () => {
  const { api } = fakeApi();
  const full = Object.assign(new Error('Storage is full.'), { code: 'STORAGE_QUOTA_EXCEEDED' });
  const refused = await sendVideo(LIVE.id, VIDEO, { uploadVideo: async () => { throw full; } });
  assert.deepEqual(refused, { video: VIDEO, refusal: 'Storage is full.' });
  assert.equal(await sendVideo(LIVE.id, VIDEO, api), null);
});

test('a video that cannot be read says why and is not offered a retry, even with no words from the server', async () => {
  for (const code of ['MEDIA_UNREADABLE', 'FILE_TYPE_NOT_ALLOWED', 'FILE_TOO_LARGE']) {
    const cause = Object.assign(new Error(''), { code });
    const failed = await sendVideo(LIVE.id, VIDEO, { uploadVideo: () => Promise.reject(cause) });
    assert.ok(failed?.refusal, code);
  }
});

test('offline with the reply lost and the list unreachable, the post is not claimed and the draft is kept', async () => {
  const { api, calls } = fakeApi({ publish: true });
  const offline = () => Promise.reject(new TypeError('You seem to be offline. Check your connection and try again.'));
  const result = await publishDraft(DRAFT, VIDEO, { ...api, listMine: offline });

  assert.equal(result.kind, 'failed');
  assert.equal(result.saved.serverId, DRAFT.serverId);
  assert.deepEqual(calls.video, []);
});
