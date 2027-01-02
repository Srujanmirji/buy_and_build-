import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createPhotoQueue, type PhotoApi, type PhotoQueueState } from './photoQueue.ts';
import { PHOTO_FAILED_HOLD, PHOTO_REFUSED_HOLD, uploadProgress } from '@buybuild/utils/listing-form/post-photos';
import { photoTile, removalQuestion, tryAgainWords } from './photoTile.ts';

/** A queue over a server that answers every upload with `failure`, until it is cleared. */
function setUp() {
  const server = { failure: null as Error | null };
  let state: PhotoQueueState = { items: [], busy: new Set(), takenDown: [] };
  const api: PhotoApi = {
    upload: async () => {
      if (server.failure) throw server.failure;
      return { id: 'server-1', isCover: true, tag: null };
    },
    list: async () => [],
    update: async () => undefined,
    remove: async () => undefined,
  };
  const queue = createPhotoQueue(api, { onChange: (next) => (state = next), onProblem: () => undefined });
  const add = async () => {
    await queue.load('draft-1');
    await queue.add([{ uri: 'file:///a.jpg', mimeType: 'image/jpeg' }], 'photo');
  };
  return { queue, server, add, item: () => state.items[0]! };
}

const refused = (message: string, code?: string) => Object.assign(new Error(message), { code });

describe('photo tile states', () => {
  test('waiting, uploading and done', () => {
    const item = { status: 'waiting' as const };
    assert.deepEqual(photoTile(item), { state: 'waiting', label: 'Waiting to upload', reason: null, canRetry: false });
    assert.equal(photoTile({ status: 'uploading' }).state, 'uploading');
    assert.equal(photoTile({ status: 'uploaded' }).state, 'done');
  });

  test('a failed upload keeps its reason and can be tried again', async () => {
    const { server, add, item } = setUp();
    server.failure = refused('No connection.');
    await add();
    assert.deepEqual(photoTile(item()), { state: 'failed', label: 'Did not upload', reason: 'No connection.', canRetry: true });
  });

  test('every way the server says too large offers no Retry', async () => {
    for (const code of ['PHOTO_TOO_LARGE', 'FILE_TOO_LARGE', 'PAYLOAD_TOO_LARGE']) {
      const { server, add, item } = setUp();
      server.failure = refused('Refused.', code);
      await add();
      const tile = photoTile(item());
      assert.equal(tile.state, 'too_large', code);
      assert.equal(tile.canRetry, false, code);
      assert.ok(tile.reason, code);
    }
  });

  test('an unreadable file offers no Retry; a full quota does, once room is made', async () => {
    const answers = [
      ['PHOTO_UNREADABLE', false],
      ['IMAGE_UNREADABLE', false],
      ['FILE_TYPE_NOT_ALLOWED', false],
      ['STORAGE_QUOTA_EXCEEDED', true],
    ] as const;
    for (const [code, canRetry] of answers) {
      const { server, add, item } = setUp();
      server.failure = refused('Refused.', code);
      await add();
      assert.equal(photoTile(item()).state, 'failed', code);
      assert.equal(photoTile(item()).canRetry, canRetry, code);
    }
  });

  test('Retry clears the reason', async () => {
    const { queue, server, add, item } = setUp();
    server.failure = refused('No connection.');
    await add();
    server.failure = null;
    await queue.retry(item().id);
    assert.equal(item().failure, undefined);
    assert.equal(photoTile(item()).state, 'done');
  });

  test('a replaced draft starts the photo again without its old reason', async () => {
    const { queue, server, add, item } = setUp();
    server.failure = refused('No connection.');
    await add();
    server.failure = null;
    queue.restart('draft-2');
    await queue.drain();
    assert.equal(item().failure, undefined);
    assert.equal(photoTile(item()).state, 'done');
  });
});

test('only a photo or plan already on the server is asked about before it is removed', () => {
  assert.equal(removalQuestion({ status: 'uploaded', kind: 'photo' })?.title, 'Remove this photo?');
  assert.equal(removalQuestion({ status: 'uploaded', kind: 'floor_plan' })?.title, 'Remove this floor plan?');
  for (const status of ['waiting', 'uploading', 'failed'] as const) assert.equal(removalQuestion({ status, kind: 'photo' }), null);
});

test('the shared sentences name the button this app has, "Try again"', () => {
  const failed = uploadProgress([{ status: 'uploaded' }, { status: 'failed' }], () => true);
  assert.equal(tryAgainWords(failed), '1 did not upload. Try again, or remove it to go on.');
  assert.equal(tryAgainWords(PHOTO_FAILED_HOLD), 'A photo did not upload. Try it again, or remove it, to go on.');
  assert.equal(tryAgainWords(PHOTO_REFUSED_HOLD), PHOTO_REFUSED_HOLD);
});
