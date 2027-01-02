import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { PHOTO_FAILED_HOLD, PHOTO_REFUSED_HOLD, PHOTO_UPLOADING_HOLD } from '@buybuild/utils/listing-form/post-photos';
import { CANCEL_CHECK_HOLD, PHOTO_LOADING_HOLD, PHOTO_LOAD_HOLD, VIDEO_PREPARING_HOLD, createPhotoQueue, mediaHold, standingNote, takenDownLines, type PhotoApi, type PhotoKind, type PhotoQueueState } from './photoQueue.ts';

type Call = [string, ...unknown[]];

/** A server that keeps what it is sent, with uploads that wait until the test lets them go. */
function fakeServer(listed: Awaited<ReturnType<PhotoApi['list']>> = []) {
  const calls: Call[] = [];
  const failing = new Set<string>();
  let held: (() => void)[] | null = null;
  let next = 0;
  const api: PhotoApi = {
    upload: async (listingId, photo, options) => {
      calls.push(['upload', listingId, photo.uri, options.kind, options.tag]);
      if (held) await new Promise<void>((resolve) => held?.push(resolve));
      if (failing.has(photo.uri)) throw new Error('A photo did not upload.');
      next += 1;
      // The server makes its first photo the cover, never a floor plan.
      const isCover = options.kind === 'photo' && !calls.some(([name, , , kind], at) => name === 'upload' && kind === 'photo' && at < calls.length - 1);
      return { id: `server-${next}`, isCover, tag: options.tag };
    },
    list: async (listingId) => {
      calls.push(['list', listingId]);
      return listed;
    },
    update: async (listingId, photoId, patch) => {
      calls.push(['update', listingId, photoId, patch]);
    },
    remove: async (listingId, photoId) => {
      calls.push(['remove', listingId, photoId]);
    },
  };
  return {
    api,
    calls,
    failing,
    hold: () => {
      held = [];
    },
    release: () => {
      const waiting = held ?? [];
      held = null;
      waiting.forEach((resolve) => resolve());
    },
  };
}

function setUp(server = fakeServer()) {
  const problems: string[] = [];
  let state: PhotoQueueState = { items: [], busy: new Set(), takenDown: [] };
  const queue = createPhotoQueue(server.api, { onChange: (next) => (state = next), onProblem: (message) => (message ? problems.push(message) : (problems.length = 0)) }, [0, 0]);
  return { queue, server, problems, state: () => state };
}

const picked = (...names: string[]) => names.map((name) => ({ uri: `file:///${name}.jpg`, mimeType: 'image/jpeg' }));
const uploads = (calls: readonly Call[]) => calls.filter(([name]) => name === 'upload').map(([, , uri]) => uri);
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('photo queue', () => {
  test('photos our team removed are only said: not listed, counted or made the cover', async () => {
    const gone = (id: string, kind: PhotoKind, removedReason: string) => ({ id, url: id, kind, tag: null, isCover: false, removedReason });
    const server = fakeServer([
      gone('bad', 'photo', 'It shows a phone number'),
      { id: 'good', url: 'good', kind: 'photo', tag: null, isCover: false, removedReason: null },
      gone('plan', 'floor_plan', 'Not this home'),
    ]);
    const { queue, state } = setUp(server);
    await queue.load('draft-1');

    assert.deepEqual(state().items.map((item) => item.id), ['good']);
    assert.equal(queue.hold(), '');
    assert.equal(takenDownLines(state().takenDown), 'Photo: It shows a phone number\nFloor plan: Not this home');

    // The first photo still there becomes the cover, never the removed one before it.
    await queue.add(picked('new'), 'photo');
    assert.deepEqual(server.calls.filter(([name]) => name === 'update'), [['update', 'draft-1', 'good', { isCover: true }]]);

    queue.restart('draft-2');
    assert.deepEqual(state().takenDown, []);
  });

  test('a cover picked while the first photo is being made cover is sent after it', async () => {
    const server = fakeServer(['a', 'b', 'c'].map((id) => ({ id, url: id, kind: 'photo' as const, tag: null, isCover: false })));
    const sent: string[] = [];
    let arrive = () => undefined as void;
    server.api.update = async (_listingId, photoId) => {
      sent.push(photoId);
      if (sent.length === 1) await new Promise<void>((resolve) => (arrive = () => resolve()));
    };
    const { queue, state } = setUp(server);
    await queue.load('draft-1');

    // Removing a photo makes the first one the cover; "Make cover" on another follows before that lands.
    const removed = queue.remove('c');
    await flush();
    const made = queue.makeCover('b');
    await flush();
    assert.deepEqual(sent, ['a']);

    arrive();
    assert.equal(await removed, true);
    assert.equal(await made, true);
    assert.deepEqual(sent, ['a', 'b']);
    assert.equal(state().items[0]?.id, 'b');
  });

  test('picks upload in the order picked, one at a time, to the draft', async () => {
    const { queue, server, state } = setUp();
    await queue.load('draft-1');
    await queue.add(picked('a', 'b', 'c'), 'photo');
    assert.deepEqual(uploads(server.calls), ['file:///a.jpg', 'file:///b.jpg', 'file:///c.jpg']);
    assert.deepEqual(state().items.map((item) => [item.status, item.serverId]), [
      ['uploaded', 'server-1'],
      ['uploaded', 'server-2'],
      ['uploaded', 'server-3'],
    ]);
    // The first was the server's cover already: nothing more to send.
    assert.equal(server.calls.filter(([name]) => name === 'update').length, 0);
    assert.equal(queue.hold(), '');
  });

  test('a full storage quota or an oversize photo says why instead of leaving a silent failed tile', async () => {
    const refused = (code: string, message: string) => Object.assign(new Error(message), { code });
    for (const [code, message, hold] of [
      // Can go up once room is made, so its Retry stays.
      ['STORAGE_QUOTA_EXCEEDED', 'Your listings have reached their storage limit.', PHOTO_FAILED_HOLD],
      ['PHOTO_TOO_LARGE', 'That photo is too large.', PHOTO_REFUSED_HOLD],
    ] as const) {
      const server = fakeServer();
      server.api.upload = async () => {
        throw refused(code, message);
      };
      const { queue, state, problems } = setUp(server);
      await queue.load('draft-1');
      await queue.add(picked('a'), 'photo');
      assert.deepEqual(state().items.map((item) => item.status), ['failed'], code);
      assert.deepEqual(problems, [message], code);
      assert.equal(queue.hold(), hold, code);
    }
  });

  test('a passing upload fault stays a quiet Retry with no message', async () => {
    const server = fakeServer();
    server.failing.add('file:///a.jpg');
    const { queue, problems } = setUp(server);
    await queue.load('draft-1');
    await queue.add(picked('a'), 'photo');
    assert.deepEqual(problems, []);
  });

  test('a failure becomes failed and holds the step; Retry sends only it again', async () => {
    const server = fakeServer();
    server.failing.add('file:///b.jpg');
    const { queue, state } = setUp(server);
    await queue.load('draft-1');
    await queue.add(picked('a', 'b', 'c'), 'photo');
    assert.deepEqual(state().items.map((item) => item.status), ['uploaded', 'failed', 'uploaded']);
    assert.equal(queue.hold(), PHOTO_FAILED_HOLD);

    server.failing.clear();
    server.calls.length = 0;
    const failed = state().items[1]!;
    await queue.retry(failed.id);
    assert.deepEqual(uploads(server.calls), ['file:///b.jpg']);
    assert.equal(state().items[1]!.status, 'uploaded');
    assert.equal(queue.hold(), '');
  });

  test('Continue is held while a photo is on its way', async () => {
    const { queue, server, state } = setUp();
    await queue.load('draft-1');
    server.hold();
    const going = queue.add(picked('a'), 'photo');
    await flush();
    assert.equal(state().items[0]!.status, 'uploading');
    assert.equal(queue.hold(), PHOTO_UPLOADING_HOLD);
    server.release();
    await going;
    assert.equal(queue.hold(), '');
  });

  test('Remove of an uploaded photo deletes it on the server, and the next photo becomes the cover', async () => {
    const { queue, server, state } = setUp();
    await queue.load('draft-1');
    await queue.add(picked('a', 'b'), 'photo');
    server.calls.length = 0;
    assert.equal(await queue.remove(state().items[0]!.id), true);
    assert.deepEqual(server.calls, [
      ['remove', 'draft-1', 'server-1'],
      ['update', 'draft-1', 'server-2', { isCover: true }],
    ]);
    assert.deepEqual(state().items.map((item) => item.serverId), ['server-2']);
  });

  test('a photo removed while on its way is deleted once it lands', async () => {
    const { queue, server, state } = setUp();
    await queue.load('draft-1');
    server.hold();
    const going = queue.add(picked('a'), 'photo');
    await flush();
    assert.equal(await queue.remove(state().items[0]!.id), true);
    server.release();
    await going;
    assert.deepEqual(server.calls.at(-1), ['remove', 'draft-1', 'server-1']);
    assert.equal(state().items.length, 0);
  });

  test('Make cover moves the photo first and tells the server; a floor plan never becomes the cover', async () => {
    const { queue, server, state } = setUp();
    await queue.load('draft-1');
    await queue.add(picked('a', 'b'), 'photo');
    await queue.add(picked('plan'), 'floor_plan');
    server.calls.length = 0;
    const second = state().items[1]!;
    assert.equal(await queue.makeCover(second.id), true);
    assert.deepEqual(server.calls, [['update', 'draft-1', 'server-2', { isCover: true }]]);
    assert.equal(state().items[0]!.id, second.id);

    const plan = state().items.find((item) => item.kind === 'floor_plan')!;
    assert.equal(await queue.makeCover(plan.id), false);
    assert.equal(server.calls.length, 1);
  });

  test('a floor plan uploads as one, with no tag, and is never made the cover after a remove', async () => {
    const { queue, server, state } = setUp();
    await queue.load('draft-1');
    await queue.add(picked('plan'), 'floor_plan');
    await queue.add(picked('a'), 'photo');
    assert.deepEqual(server.calls.filter(([name]) => name === 'upload')[0], ['upload', 'draft-1', 'file:///plan.jpg', 'floor_plan', null]);
    await queue.setTag(state().items[0]!.id, 'bedroom');
    assert.equal(state().items[0]!.tag, null);
    server.calls.length = 0;
    await queue.remove(state().items[1]!.id);
    assert.deepEqual(server.calls, [['remove', 'draft-1', 'server-2']]);
  });

  test('a tag is sent with the upload, or saved at once once the photo is up; a refused tag goes back', async () => {
    const { queue, server, state, problems } = setUp();
    await queue.load('draft-1');
    server.hold();
    const going = queue.add(picked('a'), 'photo');
    await flush();
    await queue.setTag(state().items[0]!.id, 'kitchen');
    server.release();
    await going;
    // Tagged while on its way: the server stored none, so the tag follows.
    assert.deepEqual(server.calls.at(-1), ['update', 'draft-1', 'server-1', { tag: 'kitchen' }]);

    server.api.update = async () => {
      throw new Error('Could not save what this photo shows.');
    };
    await queue.setTag(state().items[0]!.id, 'bedroom' satisfies ListingPhotoTag);
    assert.equal(state().items[0]!.tag, 'kitchen');
    assert.deepEqual(problems, ['Could not save what this photo shows.']);
  });

  test('a resumed draft shows its server photos, cover first, then plans', async () => {
    const server = fakeServer([
      { id: 'p1', url: '/v1/listings/photos/p1', kind: 'photo', tag: 'bedroom', isCover: true },
      { id: 'p2', url: '/v1/listings/photos/p2', kind: 'photo', tag: null, isCover: false },
      { id: 'f1', url: '/v1/listings/photos/f1', kind: 'floor_plan', tag: null, isCover: false },
    ]);
    const { queue, state } = setUp(server);
    await queue.load('draft-1');
    const items = state().items;
    assert.deepEqual(items.map((item) => [item.id, item.kind, item.status, item.serverId, item.uri]), [
      ['p1', 'photo', 'uploaded', 'p1', null],
      ['p2', 'photo', 'uploaded', 'p2', null],
      ['f1', 'floor_plan', 'uploaded', 'f1', null],
    ]);
    assert.equal(items[0]!.url, '/v1/listings/photos/p1');
    assert.equal(items[0]!.tag, 'bedroom');
    assert.deepEqual(server.calls, [['list', 'draft-1']]);
  });

  test('a replaced draft sends the photos picked here again and says how many from the server were lost', async () => {
    const server = fakeServer([{ id: 'p1', url: '/p1', kind: 'photo', tag: null, isCover: true }]);
    const { queue, state } = setUp(server);
    await queue.load('draft-1');
    await queue.add(picked('a'), 'photo' satisfies PhotoKind);
    server.calls.length = 0;
    assert.equal(queue.restart('draft-2'), 1);
    await queue.drain();
    assert.deepEqual(uploads(server.calls), ['file:///a.jpg']);
    assert.equal(server.calls.find(([name]) => name === 'upload')?.[1], 'draft-2');
    assert.deepEqual(state().items.map((item) => item.status), ['uploaded']);
  });

  test('a draft list that fails to load holds the step until reload reads it', async () => {
    const server = fakeServer([{ id: 'server-9', url: '/photos/9', kind: 'photo', tag: null, isCover: true }]);
    const list = server.api.list;
    let isDown = true;
    server.api.list = async (listingId) => {
      if (isDown) throw new Error('No connection.');
      return list(listingId);
    };
    const { queue, problems, state } = setUp(server);
    await queue.load('draft-1');
    assert.equal(queue.loaded(), false);
    assert.equal(queue.hold(), PHOTO_LOAD_HOLD);
    assert.deepEqual(problems, ['No connection.']);
    isDown = false;
    await queue.reload();
    assert.equal(queue.loaded(), true);
    assert.equal(queue.hold(), '');
    assert.deepEqual(state().items.map((item) => item.serverId), ['server-9']);
  });

  test('a photo the draft list already shows is kept once when its upload lands', async () => {
    const server = fakeServer();
    const { queue, state } = setUp(server);
    const list = server.api.list;
    let isRead: () => void = () => undefined;
    // The list is read after the upload reached the server, and answers before the upload does.
    server.api.list = async (listingId) => {
      await new Promise<void>((resolve) => (isRead = resolve));
      await list(listingId);
      return [{ id: 'server-1', url: '/photos/1', kind: 'photo', tag: null, isCover: true }];
    };
    server.hold();
    const loading = queue.load('draft-1');
    const adding = queue.add(picked('a'), 'photo');
    await flush();
    isRead();
    await flush();
    assert.equal(state().items.length, 2);
    server.release();
    await Promise.all([loading, adding]);
    assert.deepEqual(state().items.map((item) => [item.id, item.serverId]), [['picked-1', 'server-1']]);
  });
});

test('a video still being prepared holds the step, after anything the photos are waiting for', () => {
  assert.equal(mediaHold('', false), '');
  assert.equal(mediaHold('', true), VIDEO_PREPARING_HOLD);
  assert.equal(mediaHold(PHOTO_FAILED_HOLD, true), PHOTO_FAILED_HOLD);
});

test('a photo says how far it has got, and removing it stops the upload', async () => {
  const server = fakeServer();
  let stopped: AbortSignal | undefined;
  server.api.upload = (_listingId, _photo, options) =>
    new Promise((_resolve, reject) => {
      options.onProgress?.(0.4);
      stopped = options.signal;
      options.signal?.addEventListener('abort', () => reject(new Error('Upload cancelled.')));
    });
  const { queue, state, problems } = setUp(server);
  await queue.load('draft-1');
  const done = queue.add(picked('a'), 'photo');
  await flush();
  assert.equal(state().items[0]?.progress, 40);

  assert.equal(await queue.remove(state().items[0]?.id ?? ''), true);
  await done;
  assert.equal(stopped?.aborted, true);
  assert.deepEqual([state().items, problems], [[], []]);
});

test('a photo stored just before it was cancelled is shown again, however late, and the step waits for it', async () => {
  const server = fakeServer();
  server.api.upload = (_listingId, _photo, options) =>
    new Promise((_resolve, reject) => {
      options.onProgress?.(0.6);
      options.signal?.addEventListener('abort', () => reject(new Error('Upload cancelled.')));
    });
  const { queue, state, problems } = setUp(server);
  await queue.load('draft-1');
  const done = queue.add(picked('a'), 'photo');
  await flush();
  // Still being stored at the first look.
  let looks = 0;
  server.api.list = async () => {
    looks += 1;
    return looks === 1 ? [] : [{ id: 'server-9', url: '/9', kind: 'photo', tag: null, isCover: true }];
  };

  await queue.remove(state().items[0]?.id ?? '');
  assert.equal(queue.hold(), CANCEL_CHECK_HOLD);
  await done;
  assert.equal(queue.hold(), '');
  assert.deepEqual(state().items.map((item) => [item.serverId, item.status]), [['server-9', 'uploaded']]);
  assert.deepEqual(problems, ['That photo was already sent. Remove it if you do not want it.']);
});

/** A queue whose first try at each photo fails after `sent` of it went; the draft then lists `listed`. */
async function afterFailedUpload(listed: Awaited<ReturnType<PhotoApi['list']>>, sent = 0.6, cause: Error = new TypeError('No connection.')) {
  const server = fakeServer(listed);
  const send = server.api.upload;
  let isDown = true;
  server.api.upload = async (listingId, photo, options) => {
    if (!isDown) return send(listingId, photo, options);
    options.onProgress?.(sent);
    throw cause;
  };
  server.api.list = async () => [];
  const set = setUp(server);
  await set.queue.load('draft-1');
  await set.queue.add(picked('a'), 'photo');
  isDown = false;
  server.api.list = async () => listed;
  server.calls.length = 0;
  return set;
}

const stored = (id: string) => ({ id, url: `/${id}`, kind: 'photo' as const, tag: null, isCover: false });

test('a photo stored without an answer is not sent again, keeps its place and is made the cover', async () => {
  const { queue, server, state } = await afterFailedUpload([stored('server-9')]);
  const failed = state().items[0]!;
  await queue.retry(failed.id);
  assert.deepEqual(uploads(server.calls), []);
  assert.deepEqual(state().items.map((item) => [item.id, item.serverId, item.status, item.url, item.uri]), [
    [failed.id, 'server-9', 'uploaded', '/server-9', null],
  ]);
  assert.deepEqual(server.calls, [['update', 'draft-1', 'server-9', { isCover: true }]]);
  assert.equal(queue.hold(), '');
});

test('two unknown photos are both shown and the photo goes again', async () => {
  const { queue, server, state } = await afterFailedUpload([stored('other-1'), stored('other-2')]);
  await queue.retry(state().items[0]!.id);
  assert.deepEqual(uploads(server.calls), ['file:///a.jpg']);
  assert.deepEqual(state().items.map((item) => item.serverId), ['server-1', 'other-1', 'other-2']);
});

test('a photo refused by the server, or barely sent, goes again without a look at the draft', async () => {
  for (const [sent, cause] of [
    [0.6, Object.assign(new Error('Refused.'), { status: 400 })],
    [0.2, new TypeError('No connection.')],
  ] as const) {
    const { queue, server, state } = await afterFailedUpload([stored('server-9')], sent, cause);
    await queue.retry(state().items[0]!.id);
    assert.deepEqual(uploads(server.calls), ['file:///a.jpg']);
    assert.equal(server.calls.some(([name]) => name === 'list'), false);
    assert.deepEqual(state().items.map((item) => item.serverId), ['server-1']);
  }
});

test('a photo stays failed while the draft cannot be read, and is not sent blind', async () => {
  const { queue, server, state } = await afterFailedUpload([stored('server-9')]);
  server.api.list = async () => {
    throw new TypeError('No connection.');
  };
  await queue.retry(state().items[0]!.id);
  assert.deepEqual(uploads(server.calls), []);
  assert.equal(state().items[0]!.status, 'failed');
  server.api.list = async () => [stored('server-9')];
  await queue.retry(state().items[0]!.id);
  assert.deepEqual(uploads(server.calls), []);
  assert.deepEqual(state().items.map((item) => item.serverId), ['server-9']);
});

test('a gateway that answers for the server leaves it open whether the photo was stored', async () => {
  for (const status of [502, 503, 504]) {
    const { queue, server, state } = await afterFailedUpload([stored('server-9')], 1, Object.assign(new Error('Bad gateway.'), { status }));
    await queue.retry(state().items[0]!.id);
    assert.deepEqual(uploads(server.calls), [], String(status));
    assert.deepEqual(state().items.map((item) => item.serverId), ['server-9']);
  }
});

const ALREADY_SENT = 'That photo was already sent. Remove it if you do not want it.';

test('removing a failed photo whose answer was lost shows it again if the draft has it, and the step waits', async () => {
  const { queue, state, problems } = await afterFailedUpload([stored('server-9')]);
  assert.equal(await queue.remove(state().items[0]!.id), true);
  assert.equal(queue.hold(), CANCEL_CHECK_HOLD);
  await queue.drain();
  assert.equal(queue.hold(), '');
  assert.deepEqual(state().items.map((item) => [item.serverId, item.status, item.failure]), [['server-9', 'uploaded', undefined]]);
  assert.deepEqual(problems, [ALREADY_SENT]);
});

test('a message goes once the photos are changed again, but not while they could not be read', async () => {
  const { queue, server, state, problems } = await afterFailedUpload([stored('server-9')]);
  await queue.remove(state().items[0]!.id);
  await queue.drain();
  assert.deepEqual(problems, [ALREADY_SENT]);
  await queue.remove(state().items[0]!.id);
  assert.deepEqual(problems, []);

  server.api.list = async () => {
    throw new TypeError('No connection.');
  };
  await queue.reload();
  assert.equal(problems.length, 1);
  void queue.add(picked('b'), 'photo');
  assert.equal(problems.length, 1);
});

test('a photo removed while the draft is being read for it is shown again if it is there', async () => {
  const { queue, server, state, problems } = await afterFailedUpload([stored('server-9')]);
  let answer = () => undefined as void;
  server.api.list = async () => {
    await new Promise<void>((resolve) => (answer = () => resolve()));
    server.api.list = async () => [stored('server-9')];
    return [stored('server-9')];
  };
  const { id } = state().items[0]!;
  const going = queue.retry(id);
  await flush();
  await queue.remove(id);
  answer();
  await going;
  await queue.drain();
  assert.deepEqual(uploads(server.calls), []);
  assert.deepEqual([state().items.map((item) => item.serverId), problems], [['server-9'], [ALREADY_SENT]]);
});

test('a photo removed once all of it was sent is shown again if its answer is lost and the draft has it', async () => {
  const server = fakeServer();
  let drop = () => undefined as void;
  server.api.upload = (_listingId, _photo, options) =>
    new Promise((_resolve, reject) => {
      options.onProgress?.(1);
      drop = () => reject(new TypeError('No connection.'));
    });
  const { queue, state, problems } = setUp(server);
  await queue.load('draft-1');
  const done = queue.add(picked('a'), 'photo');
  await flush();
  await queue.remove(state().items[0]!.id);
  server.api.list = async () => [stored('server-9')];
  drop();
  await done;
  assert.deepEqual([state().items.map((item) => item.serverId), problems], [['server-9'], [ALREADY_SENT]]);
});

test('a removed photo that may still turn up is not taken for another whose answer was lost', async () => {
  const { queue, server, state } = await afterFailedUpload([stored('server-9')]);
  // A second photo loses its answer too; then the first is removed while the draft cannot be read.
  const send = server.api.upload;
  server.api.upload = async (_listingId, _photo, options) => {
    options.onProgress?.(0.6);
    throw new TypeError('No connection.');
  };
  await queue.add(picked('b'), 'photo');
  server.api.upload = send;
  const read = server.api.list;
  server.api.list = async () => {
    throw new TypeError('No connection.');
  };
  await queue.remove(state().items[0]!.id);
  await queue.drain();
  server.api.list = read;

  await queue.retry(state().items[0]!.id);
  assert.deepEqual(state().items.map((item) => [item.uri, item.serverId]), [['file:///b.jpg', 'server-1'], [null, 'server-9']]);
});

test('a replaced draft is not shown a photo removed from the old one', async () => {
  const { queue, state } = await afterFailedUpload([stored('server-9')]);
  await queue.remove(state().items[0]!.id);
  queue.restart('draft-2');
  await queue.drain();
  assert.deepEqual([state().items, queue.hold()], [[], '']);
});

test('several failed photos removed together are asked about once, and all that arrived are shown', async () => {
  const { queue, server, state } = await afterFailedUpload([]);
  const send = server.api.upload;
  server.api.upload = async (_listingId, _photo, options) => {
    options.onProgress?.(0.6);
    throw new TypeError('No connection.');
  };
  await queue.add(picked('b', 'c'), 'photo');
  server.api.upload = send;
  let looks = 0;
  server.api.list = async () => {
    looks += 1;
    return looks === 1 ? [] : [stored('server-8'), stored('server-9')];
  };
  await Promise.all(state().items.map(({ id }) => queue.remove(id)));
  await queue.drain();
  assert.deepEqual([looks, state().items.map((item) => item.serverId), queue.hold()], [2, ['server-8', 'server-9'], '']);
});

test('a photo is looked for before every new try until it is up, not only the first', async () => {
  const { queue, server, state } = await afterFailedUpload([]);
  const send = server.api.upload;
  server.api.upload = async () => {
    throw new TypeError('No connection.');
  };
  await queue.retry(state().items[0]!.id);
  assert.equal(state().items[0]!.status, 'failed');
  server.api.upload = send;
  // The first copy took longer to store than the second try took to fail.
  server.api.list = async () => [stored('server-9')];
  await queue.retry(state().items[0]!.id);
  assert.deepEqual([uploads(server.calls), state().items.map((item) => item.serverId)], [[], ['server-9']]);
});

test('a photo found on the draft goes up again from the phone when the draft is replaced', async () => {
  const { queue, server, state } = await afterFailedUpload([stored('server-9')]);
  await queue.retry(state().items[0]!.id);
  server.calls.length = 0;
  assert.equal(queue.restart('draft-2'), 0);
  await queue.drain();
  assert.deepEqual(uploads(server.calls), ['file:///a.jpg']);
  assert.deepEqual(state().items.map((item) => [item.uri, item.url, item.status]), [['file:///a.jpg', 'file:///a.jpg', 'uploaded']]);
});

test('the reason Add was refused goes once the photos are read, and other reasons stay', () => {
  for (const hold of [PHOTO_LOADING_HOLD, PHOTO_LOAD_HOLD]) {
    assert.equal(standingNote(hold, false), hold);
    assert.equal(standingNote(hold, true), '');
  }
  assert.equal(standingNote('Up to 10 photos. Remove one to add another.', true), 'Up to 10 photos. Remove one to add another.');
});
