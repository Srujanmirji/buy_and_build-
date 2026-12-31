import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';
import sharp from 'sharp';

import { createApp } from '../../app.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { StorageService } from '../../platform/storage/storage.service.js';
import { pngInManyParts } from '../../test-support/png-in-many-parts.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { createBulkProductsRouter } from './bulk-products.routes.js';
import { CatalogueRepository } from './catalogue.repository.js';
import { CatalogueService } from './catalogue.service.js';
import { ProductPhotosService } from './product-photos.service.js';

/**
 * The admin's bulk upload through the real app, migrations, storage and image
 * code: a sheet of details, and photos named by product code.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const PRODUCT = { name: 'UltraTech OPC 53 Cement', category: 'cement', brand: 'ultratech', unit: 'bag', gstRateBp: 2800 };

async function withServer(
  run: (context: {
    call: (path: string, init?: RequestInit, as?: string) => Promise<Response>;
    catalogue: CatalogueService;
    audited: string[];
  }) => Promise<void>,
) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into catalogue.brands (slug, name) values ('ultratech', 'UltraTech') on conflict do nothing`);
  const repository = new CatalogueRepository(db as never);
  const catalogue = new CatalogueService(repository);
  for (const skuCode of ['cem-1', 'cem-2', 'cem-3']) await catalogue.saveProduct({ ...PRODUCT, skuCode });

  const folder = await mkdtemp(join(tmpdir(), 'product-photos-'));
  const audited: string[] = [];
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      if (token === undefined) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      if (token !== 'admin') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: 'admin-1' };
    },
  };
  const router = createBulkProductsRouter(
    catalogue,
    new ProductPhotosService(repository, new StorageService(folder)),
    identity as never,
    { record: async (entry: { action: string }) => void audited.push(entry.action) } as never,
  );
  // Where main.ts mounts it: with the orders router, at /v1.
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, router).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  try {
    await run({
      audited,
      catalogue,
      call: (path, init = {}, as = 'admin') =>
        fetch(`http://127.0.0.1:${address.port}${path}`, {
          ...init,
          headers: { ...(init.headers as Record<string, string>), cookie: `${SESSION_COOKIE}=${as}` },
        }),
    });
  } finally {
    server.close();
    await once(server, 'close');
    await rm(folder, { recursive: true, force: true });
  }
}

const jpeg = (width = 2000) =>
  sharp({ create: { width, height: 1000, channels: 3, background: '#c33' } }).jpeg().toBuffer();

const send = (items: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ items }),
});

const photo = async (): Promise<RequestInit> => ({
  method: 'POST',
  headers: { 'content-type': 'image/jpeg' },
  body: new Uint8Array(await jpeg()),
});

async function details(call: (path: string) => Promise<Response>) {
  const body = (await (await call('/v1/admin/products/details')).json()) as { items: Record<string, unknown>[] };
  return new Map(body.items.map((item) => [item.skuCode, item]));
}

test('one photo goes on every product named, and is served to anyone, smaller for cards', async () => {
  await withServer(async ({ call, audited }) => {
    const response = await call('/v1/admin/products/photos?codes=CEM-1,cem-2', await photo());
    const saved = (await response.json()) as { url: string; skuCodes: string[] };

    assert.equal(response.status, 200, JSON.stringify(saved));
    assert.deepEqual(saved.skuCodes.sort(), ['cem-1', 'cem-2']);
    const after = await details(call);
    assert.deepEqual(['cem-1', 'cem-2', 'cem-3'].map((code) => after.get(code)?.photoCount), [1, 1, 0]);
    assert.deepEqual(audited, ['catalogue.product_photo_set']);

    for (const [address, width] of [[saved.url, 1600], [`${saved.url}?w=480`, 480]] as const) {
      const picture = await call(address, {}, 'nobody');
      assert.equal(picture.status, 200);
      assert.equal(picture.headers.get('content-type'), 'image/webp');
      assert.equal((await sharp(Buffer.from(await picture.arrayBuffer())).metadata()).width, width);
    }
    assert.equal((await call('/v1/catalogue/photos/not-a-photo')).status, 404);
    assert.equal((await call('/v1/catalogue/photos/11111111-1111-4111-8111-111111111111')).status, 404);
  });
});

test('photo 2 joins the gallery, and the same photo number again replaces it', async () => {
  await withServer(async ({ call, catalogue }) => {
    const add = async (position: number) =>
      ((await (await call(`/v1/admin/products/photos?codes=cem-1&position=${position}`, await photo())).json()) as { url: string }).url;
    const stored = async () => (await catalogue.products({ q: 'cem-1' })).items[0];

    const main = await add(1);
    const second = await add(2);
    const third = await add(3);
    assert.deepEqual([(await stored())?.imageUrl, (await stored())?.images], [main, [second, third]]);

    const replaced = await add(2);
    assert.deepEqual((await stored())?.images, [replaced, third]);
  });
});

test('a photo for a code nobody has, or a file that is not a photo, changes nothing', async () => {
  await withServer(async ({ call }) => {
    const unknown = await call('/v1/admin/products/photos?codes=cem-1,cem-9', await photo());
    assert.equal(unknown.status, 400);
    assert.match(JSON.stringify(await unknown.json()), /cem-9/);

    const fake = { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: 'not a picture' };
    assert.equal((await call('/v1/admin/products/photos?codes=cem-1', fake)).status, 400);
    assert.equal((await details(call)).get('cem-1')?.photoCount, 0);
  });
});

test('a product photo has the same limit on parts as a listing photo', async () => {
  await withServer(async ({ call }) => {
    const response = await call('/v1/admin/products/photos?codes=cem-1', {
      method: 'POST',
      headers: { 'content-type': 'image/png' },
      body: new Uint8Array(await pngInManyParts()),
    });

    assert.equal(response.status, 400);
    assert.match(await response.text(), /IMAGE_UNREADABLE/);
    assert.equal((await details(call)).get('cem-1')?.photoCount, 0);
  });
});

test('a product photo is read as what it is, whatever type its name gave it', async () => {
  await withServer(async ({ call }) => {
    const send = (body: Buffer, type: string) =>
      call('/v1/admin/products/photos?codes=cem-1', {
        method: 'POST',
        headers: { 'content-type': type },
        body: new Uint8Array(body),
      });
    const picture = sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } });

    assert.equal((await send(await picture.clone().webp().toBuffer(), 'image/jpeg')).status, 200);
    assert.equal((await send(await picture.clone().png().toBuffer(), 'image/jpeg')).status, 200);
    assert.equal((await send(await picture.clone().jpeg().toBuffer(), 'image/png')).status, 200);
    // The limits are those of the real type.
    const manyParts = await send(await pngInManyParts(), 'image/jpeg');
    assert.equal(manyParts.status, 400);
    assert.match(await manyParts.text(), /IMAGE_UNREADABLE/);
  });
});

test('the sheet fills what it holds and keeps what it leaves out', async () => {
  await withServer(async ({ call, audited }) => {
    const first = await call(
      '/v1/admin/products/details',
      send([
        { skuCode: 'cem-1', description: 'For beams and slabs.', hsnCode: '2523', specs: [{ label: 'Grade', value: 'OPC 53' }] },
        { skuCode: 'cem-2', features: ['Sets quickly', '"Quoted", with commas'] },
      ]),
    );
    assert.deepEqual(await first.json(), { updated: 2 });
    await call('/v1/admin/products/details', send([{ skuCode: 'cem-1', features: ['High strength'] }]));

    const after = await details(call);
    assert.equal(after.get('cem-1')?.description, 'For beams and slabs.');
    assert.equal(after.get('cem-1')?.hsnCode, '2523');
    assert.deepEqual(after.get('cem-1')?.features, ['High strength']);
    assert.deepEqual(after.get('cem-1')?.specs, [{ label: 'Grade', value: 'OPC 53' }]);
    assert.deepEqual(after.get('cem-2')?.features, ['Sets quickly', '"Quoted", with commas']);
    assert.equal(after.get('cem-3')?.description, '');
    assert.deepEqual(audited, ['catalogue.product_details_bulk_set', 'catalogue.product_details_bulk_set']);
  });
});

test('one bad row saves nothing and says which product it is', async () => {
  await withServer(async ({ call }) => {
    const good = { skuCode: 'cem-1', description: 'Fine.' };
    for (const [bad, says] of [
      [{ skuCode: 'cem-2', hsnCode: 'abc' }, /cem-2/],
      [{ skuCode: 'cem-9', description: 'Nobody' }, /cem-9/],
      [{ skuCode: 'cem-1', description: 'Again' }, /twice/],
    ] as const) {
      const response = await call('/v1/admin/products/details', send([good, bad]));
      assert.equal(response.status, 400);
      assert.match(JSON.stringify(await response.json()), says);
    }
    assert.equal((await details(call)).get('cem-1')?.description, '');
  });
});

test('a hundred long rows fit in one request', async () => {
  await withServer(async ({ call, catalogue }) => {
    const codes = Array.from({ length: 100 }, (_, index) => `many-${index}`);
    for (const skuCode of codes) await catalogue.saveProduct({ ...PRODUCT, skuCode });
    const response = await call(
      '/v1/admin/products/details',
      send(codes.map((skuCode) => ({ skuCode, description: 'x'.repeat(2000) }))),
    );
    assert.deepEqual(await response.json(), { updated: 100 });
  });
});

test('only the catalogue team may read the sheet or change a product', async () => {
  await withServer(async ({ call }) => {
    assert.equal((await call('/v1/admin/products/details', {}, 'buyer')).status, 403);
    assert.equal((await call('/v1/admin/products/details', send([{ skuCode: 'cem-1' }]), 'buyer')).status, 403);
    assert.equal((await call('/v1/admin/products/photos?codes=cem-1', await photo(), 'buyer')).status, 403);
  });
});

test('an edit in the product form keeps an uploaded photo, and no other path is accepted', async () => {
  await withServer(async ({ call, catalogue }) => {
    const { url } = (await (await call('/v1/admin/products/photos?codes=cem-1', await photo())).json()) as { url: string };
    const form = { ...PRODUCT, skuCode: 'cem-4', imageUrl: url, images: [url] };
    assert.equal((await catalogue.saveProduct(form)).imageUrl, url);
    await assert.rejects(catalogue.saveProduct({ ...form, skuCode: 'cem-5', images: ['/v1/admin/overview'] }), /https/);
    await assert.rejects(catalogue.saveProduct({ ...form, skuCode: 'cem-5', imageUrl: '/cement.jpg' }), /https/);
  });
});

const elbow = (skuCode: string, size: string, more: Record<string, unknown> = {}) => ({
  skuCode,
  name: `Astral CPVC Elbow ${size}`,
  brandName: 'Astral Test',
  category: 'plumbing',
  subcategory: 'pipes_fittings',
  productType: 'elbows',
  unit: 'piece',
  gstRateBp: 1800,
  description: 'Turns a water line.',
  specs: [{ label: 'Size', value: size }],
  group: { name: 'Astral CPVC Elbow', options: [{ name: 'Size', value: size }] },
  ...more,
});

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

test('a sheet adds products, with their brand and one product for all the sizes, across requests', async () => {
  await withServer(async ({ call, catalogue, audited }) => {
    const first = await call('/v1/admin/products/import', post({ items: [elbow('el-1', '1 inch'), elbow('el-2', '2 inch')] }));
    const body = await first.json();
    assert.equal(first.status, 200, JSON.stringify(body));
    assert.deepEqual(body, { added: 2, skipped: [], newBrands: ['Astral Test'] });

    // The next fifty rows of the sheet, then the whole sheet again after a failure.
    const second = await call('/v1/admin/products/import', post({ items: [elbow('el-3', '3 inch', { brandName: 'ASTRAL TEST' })] }));
    assert.deepEqual(await second.json(), { added: 1, skipped: [], newBrands: [] });
    const again = await call('/v1/admin/products/import', post({ items: [elbow('el-1', '1 inch', { name: 'Changed' }), elbow('el-9', '3 inch')] }));
    assert.deepEqual(await again.json(), { added: 0, skipped: ['el-1', 'el-9'], newBrands: [] });

    const groups = (await catalogue.productGroups({ q: 'Astral CPVC Elbow' })).items;
    assert.equal(groups.length, 1);
    assert.deepEqual(groups[0]?.options.map((option) => option.values.Size), ['1 inch', '2 inch', '3 inch']);
    const saved = (await catalogue.products({ q: 'el-1' })).items[0];
    assert.equal(saved?.name, 'Astral CPVC Elbow 1 inch');
    assert.equal(saved?.isActive, true);
    assert.equal(saved?.productType, 'elbows');
    assert.equal(audited.filter((action) => action === 'catalogue.products_imported').length, 3);
  });
});

test('one bad row adds nothing, not even its brand, and says which product it is', async () => {
  await withServer(async ({ call, catalogue }) => {
    for (const [bad, says] of [
      [elbow('el-2', '2 inch', { category: 'nowhere' }), /el-2.*nowhere/],
      [elbow('el-2', '2 inch', { subcategory: 'opc' }), /el-2/],
      [elbow('el-2', '2 inch', { gstRateBp: 18.5 }), /el-2.*GST/],
      [elbow('el-1', '2 inch'), /twice/],
      [elbow('el-2', '2 inch', { group: { name: 'Astral CPVC Elbow', options: [{ name: 'Colour', value: 'Grey' }] } }), /el-2.*Size/],
    ] as const) {
      const response = await call('/v1/admin/products/import', post({ items: [elbow('el-1', '1 inch'), bad] }));
      assert.equal(response.status, 400);
      assert.match(JSON.stringify(await response.json()), says);
    }
    assert.equal((await catalogue.products({ q: 'el-1' })).items.length, 0);
    assert.equal((await catalogue.brands()).some((brand) => brand.name === 'Astral Test'), false);
  });
});

test('a whole brand is hidden and shown again, and nothing else is touched', async () => {
  await withServer(async ({ call }) => {
    await call('/v1/admin/products/import', post({ items: [elbow('el-1', '1 inch'), elbow('el-2', '2 inch')] }));
    const hide = await call('/v1/admin/products/visibility', post({ brand: 'astral_test', isActive: false }));
    assert.deepEqual(await hide.json(), { updated: 2 });
    assert.deepEqual([...(await details(call)).keys()].filter((code) => /^(el|cem)-/.test(String(code))).sort(), ['cem-1', 'cem-2', 'cem-3']);
    const show = await call('/v1/admin/products/visibility', post({ brand: 'astral_test', isActive: true }));
    assert.deepEqual(await show.json(), { updated: 2 });

    assert.equal((await call('/v1/admin/products/visibility', post({ isActive: false }))).status, 400);
    assert.equal((await call('/v1/admin/products/visibility', post({ brand: 'nobody', isActive: false }))).status, 400);
    assert.equal((await call('/v1/admin/products/visibility', post({ brand: 'astral_test', isActive: false }), 'buyer')).status, 403);
    assert.equal((await call('/v1/admin/products/import', post({ items: [elbow('el-7', '7 inch')] }), 'buyer')).status, 403);
  });
});
