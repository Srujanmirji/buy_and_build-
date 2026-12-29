import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';

import express from 'express';
import { pino } from 'pino';
import sharp from 'sharp';

import { createErrorHandler } from '../../../platform/http/error.middleware.js';
import { makePhotoSizes } from '../../../platform/storage/photo-sizes.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { createServicesRouter } from './services.routes.js';

const CUSTOMER = '11111111-1111-4111-8111-111111111111';
const REQUEST = '22222222-2222-4222-8222-222222222222';
const PLACE = 'Flat 12, Vidyanagar';

/** The attach route on its own, with real file storage in a temporary folder. */
async function attachRoute(t: TestContext) {
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-attach-'));
  const storage = new StorageService(root);
  const keys: string[] = [];
  const tx = {
    lockRequest: async () => ({ status: 'open' }),
    attachments: async () => [],
    insertAttachment: async (row: { storageKey: string }) => {
      keys.push(row.storageKey);
      return { id: REQUEST };
    },
  };
  const app = express();
  app.use(
    createServicesRouter(
      { canReadRequest: async () => ({ customerId: CUSTOMER, status: 'open' }) } as never,
      { requireUser: async () => ({ id: CUSTOMER }), requireNotBlocked: () => {} } as never,
      { transaction: async (work: (store: typeof tx) => unknown) => work(tx) } as never,
      storage,
    ),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await rm(root, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  return {
    keys,
    attach: (body: Buffer, type: string) =>
      fetch(`http://127.0.0.1:${port}/requests/${REQUEST}/attachment`, {
        method: 'PUT',
        headers: { 'content-type': type },
        body: new Uint8Array(body),
      }),
    stored: async () => {
      const file = await storage.read(keys.at(-1)!);
      const chunks: Buffer[] = [];
      for await (const chunk of file.stream) chunks.push(chunk as Buffer);
      return Buffer.concat(chunks);
    },
  };
}

test('a photo on a service request is stored as the picture alone, in every accepted type', async (t) => {
  const route = await attachRoute(t);
  const picture = sharp({ create: { width: 40, height: 30, channels: 3, background: '#ab8' } });

  for (const format of ['jpeg', 'png', 'webp'] as const) {
    const photo = await picture
      .clone()
      .withExif({
        IFD0: { ImageDescription: PLACE },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '15/1 21/1 0/1' },
      })
      .toFormat(format)
      .toBuffer();
    assert.ok(photo.includes(PLACE), `the ${format} sent carries its details`);

    const response = await route.attach(photo, `image/${format}`);

    assert.equal(response.status, 200, await response.text());
    const kept = await route.stored();
    assert.equal(kept.includes(PLACE), false, format);
    const { width, height, exif } = await sharp(kept).metadata();
    assert.deepEqual({ width, height, exif }, { width: 40, height: 30, exif: undefined }, format);
  }
});

test('a picture that cannot be read is refused, and nothing is stored', async (t) => {
  const route = await attachRoute(t);

  const response = await route.attach(Buffer.from(`not a jpeg ${PLACE}`), 'image/jpeg');

  assert.equal(response.status, 400);
  assert.match(await response.text(), /IMAGE_UNREADABLE/);
  assert.deepEqual(route.keys, []);
});

test('a PDF on a service request is stored as sent', async (t) => {
  const route = await attachRoute(t);
  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');

  assert.equal((await route.attach(pdf, 'application/pdf')).status, 200);
  assert.deepEqual(await route.stored(), pdf);
});

test('a portfolio picture is served at the size asked for, and whole without one', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-portfolio-route-'));
  const storage = new StorageService(root);
  const photo = await sharp({
    create: { width: 800, height: 600, channels: 3, background: '#789' },
  })
    .png()
    .toBuffer();
  const { key } = await storage.save('professional_portfolio', photo, 'image/png');
  for (const size of await makePhotoSizes(photo))
    await storage.saveSized(key, size.width, size.bytes);
  const address = `/portfolio/${REQUEST}/image/${key.split('/')[1]}`;

  const app = express();
  app.use(
    createServicesRouter(
      {} as never,
      {} as never,
      {
        portfolioItem: async () => ({ providerId: CUSTOMER, imageUrl: `/v1/services${address}` }),
        provider: async () => ({ status: 'published' }),
      } as never,
      storage,
    ),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await rm(root, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}${address}`;

  const typeOf = async (url: string) => {
    const response = await fetch(url);
    const { width } = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    return [response.headers.get('content-type'), width];
  };
  assert.deepEqual(await typeOf(`${at}?w=480`), ['image/webp', 480]);
  assert.deepEqual(await typeOf(at), ['image/png', 800]);
  assert.deepEqual(await typeOf(`${at}?w=7`), ['image/png', 800]);
});
