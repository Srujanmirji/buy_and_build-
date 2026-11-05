import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { UnauthorizedError } from '../../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../../identity/session-cookie.js';
import { createListingPhotosRouter } from './listing-photos.routes.js';

/**
 * The HTTP edge of listing photos: body parsing, ids, headers. What the
 * service does with them is covered against a real database elsewhere.
 */
const LISTING = '3f1c1d6e-1111-4a4a-9b9b-000000000001';
const PHOTO = '3f1c1d6e-2222-4a4a-9b9b-000000000002';

async function serve({ hasCopies = true } = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  const record = (method: string) => async (...args: unknown[]) => {
    calls.push({ method, args });
    const isSized = hasCopies && args[2] !== undefined;
    return method === 'file'
      ? {
          contentType: isSized ? 'image/webp' : 'image/jpeg',
          sizeBytes: 3,
          stream: Readable.from([Buffer.from([1, 2, 3])]),
          isSized,
        }
      : method === 'add'
        ? { id: PHOTO, url: `/v1/listings/photos/${PHOTO}`, isCover: true }
        : [];
  };
  const photos = {
    add: record('add'),
    file: record('file'),
    list: record('list'),
    makeCover: record('makeCover'),
    remove: record('remove'),
  };
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (token !== 'good') throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      return { id: 'owner', role: 'buyer' };
    },
  };

  const router = createListingPhotosRouter(photos as never, identity as never);
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, router).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  return {
    calls,
    url: (path: string) => `http://127.0.0.1:${address.port}/v1/listings${path}`,
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

const signedIn = { cookie: `${SESSION_COOKIE}=good` };

test('a photo arrives as raw bytes and comes back as 201', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url(`/${LISTING}/photos`), {
      method: 'POST',
      headers: { ...signedIn, 'content-type': 'image/jpeg' },
      body: Buffer.from([0xff, 0xd8, 0xff]),
    });

    assert.equal(response.status, 201);
    const [call] = app.calls;
    assert.equal(call?.method, 'add');
    assert.equal(call?.args[0], LISTING);
    assert.equal(call?.args[1], 'owner');
    assert.deepEqual(call?.args[2], Buffer.from([0xff, 0xd8, 0xff]));
  } finally {
    await app.close();
  }
});

test('an upload of a type that is not a photo never reaches the service', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url(`/${LISTING}/photos`), {
      method: 'POST',
      headers: { ...signedIn, 'content-type': 'image/svg+xml' },
      body: '<svg onload="alert(1)"/>',
    });

    assert.equal(response.status, 400);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test('uploading needs a session', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url(`/${LISTING}/photos`), {
      method: 'POST',
      headers: { 'content-type': 'image/jpeg' },
      body: Buffer.from([0xff, 0xd8]),
    });

    assert.equal(response.status, 401);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test('a malformed id is a 404, not a database error', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url('/not-a-uuid/photos'), { headers: signedIn });

    assert.equal(response.status, 404);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test('a public photo is served with its type pinned and cached publicly', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url(`/photos/${PHOTO}`));

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/jpeg');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=86400');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from([1, 2, 3]));
    assert.equal(app.calls[0]?.args[1], null);
  } finally {
    await app.close();
  }
});

test("a bad cookie on a photo is treated as no session, not refused", async () => {
  // An <img> cannot do anything useful with a 401.
  const app = await serve();
  try {
    const response = await fetch(app.url(`/photos/${PHOTO}`), {
      headers: { cookie: `${SESSION_COOKIE}=stale` },
    });

    assert.equal(response.status, 200);
    assert.equal(app.calls[0]?.args[1], null);
  } finally {
    await app.close();
  }
});

test("a signed-in viewer's photo is cached privately", async () => {
  // A shared cache must never hand a paused listing's photo to someone else.
  const app = await serve();
  try {
    const response = await fetch(app.url(`/photos/${PHOTO}`), { headers: signedIn });

    assert.equal(response.headers.get('cache-control'), 'private, max-age=300');
    assert.deepEqual(app.calls[0]?.args[1], { id: 'owner', role: 'buyer' });
  } finally {
    await app.close();
  }
});

test('choosing a cover takes only { isCover: true }', async () => {
  const app = await serve();
  try {
    const bad = await fetch(app.url(`/${LISTING}/photos/${PHOTO}`), {
      method: 'PATCH',
      headers: { ...signedIn, 'content-type': 'application/json' },
      body: JSON.stringify({ isCover: false }),
    });
    const good = await fetch(app.url(`/${LISTING}/photos/${PHOTO}`), {
      method: 'PATCH',
      headers: { ...signedIn, 'content-type': 'application/json' },
      body: JSON.stringify({ isCover: true }),
    });

    assert.equal(bad.status, 400);
    assert.equal(good.status, 200);
    assert.deepEqual(app.calls.map((call) => call.method), ['makeCover']);
  } finally {
    await app.close();
  }
});

test('removing a photo is a 204', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url(`/${LISTING}/photos/${PHOTO}`), {
      method: 'DELETE',
      headers: signedIn,
    });

    assert.equal(response.status, 204);
    assert.deepEqual(app.calls[0]?.args, [LISTING, PHOTO, 'owner']);
  } finally {
    await app.close();
  }
});

test('a sized copy is asked for by width and cached for a year: it never changes', async () => {
  const app = await serve();
  try {
    const response = await fetch(app.url(`/photos/${PHOTO}?w=480`));

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/webp');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(app.calls[0]?.args[2], 480);
  } finally {
    await app.close();
  }
});

test('a width with no copy yet is served whole, cached briefly so the copy can replace it', async () => {
  const app = await serve({ hasCopies: false });
  try {
    const response = await fetch(app.url(`/photos/${PHOTO}?w=1600`));

    assert.equal(response.headers.get('content-type'), 'image/jpeg');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=3600');
  } finally {
    await app.close();
  }
});

test('a width that is not one of ours is ignored, not an error', async () => {
  // An <img> cannot do anything useful with a 400.
  const app = await serve();
  try {
    const response = await fetch(app.url(`/photos/${PHOTO}?w=99999`));

    assert.equal(response.status, 200);
    assert.equal(app.calls[0]?.args[2], undefined);
  } finally {
    await app.close();
  }
});
