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
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { StorageService } from '../../platform/storage/storage.service.js';
import { pngInManyParts } from '../../test-support/png-in-many-parts.js';
import { AdsRepository } from './ads.repository.js';
import { createAdsRouter } from './ads.routes.js';
import { AdsService, safeTargetUrl } from './ads.service.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const NOW = new Date('2026-12-04T10:00:00Z');
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

/** Real migrations, real routes, a disk store; only the session is faked. */
async function setup(t: test.TestContext) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const adminId = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000001') returning id`,
    )
  ).rows[0]!.id;

  const root = await mkdtemp(join(tmpdir(), 'ads-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audit: string[] = [];
  const service = new AdsService(
    new AdsRepository(db as never),
    new StorageService(root),
    { record: async (entry) => void audit.push(entry.action) },
    () => NOW,
  );
  // "admin" is the staff session; any other token is a signed-in customer.
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      if (!token) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in.');
      if (token !== 'admin') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only.');
      return { id: adminId } as never;
    },
  };

  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined, // blocks
    createAdsRouter(service, identity),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/ads`;

  const call = (path: string, init: RequestInit & { as?: string } = {}) =>
    fetch(base + path, {
      ...init,
      redirect: 'manual',
      headers: {
        ...(init.as ? { authorization: `Bearer ${init.as}` } : {}),
        ...(typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });

  const png = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#336699' } })
    .png()
    .toBuffer();

  /** Creates an ad through the API, with an image unless told otherwise. */
  const createAd = async (fields: Record<string, unknown> = {}, withImage = true) => {
    const response = await call('/admin', {
      method: 'POST',
      as: 'admin',
      body: JSON.stringify({
        placement: 'property_detail_sidebar',
        advertiserName: 'Acme Homes',
        headline: 'Homes near you',
        ctaLabel: 'See homes',
        targetUrl: 'https://acme.example/homes',
        startsAt: at(-1),
        endsAt: at(10),
        ...fields,
      }),
    });
    assert.equal(response.status, 201, await response.clone().text());
    const ad = (await response.json()) as { id: string };
    if (withImage) {
      const image = await call(`/admin/${ad.id}/image`, {
        method: 'PUT',
        as: 'admin',
        body: png,
        headers: { 'content-type': 'image/png' },
      });
      assert.equal(image.status, 200, await image.clone().text());
    }
    return ad.id;
  };

  const live = async (placement: string, city?: string) => {
    const query = new URLSearchParams({ placement, ...(city ? { city } : {}) });
    const response = await call(`/?${query}`);
    assert.equal(response.status, 200);
    return (
      (await response.json()) as { ad: { id: string; clickUrl: string; imageUrl: string } | null }
    ).ad;
  };

  return { pg, call, createAd, live, audit, png };
}

test('the public read returns only an active ad with an image inside its date window', async (t) => {
  const { call, createAd, live } = await setup(t);
  const placement = 'property_search_inline';

  assert.equal(await live(placement), null, 'nothing yet: the slot collapses');

  await createAd({ placement, headline: 'Future', startsAt: at(2), endsAt: at(5) });
  await createAd({ placement, headline: 'Ended', startsAt: at(-5), endsAt: at(-1) });
  await createAd({ placement, headline: 'No picture' }, false);
  const paused = await createAd({ placement, headline: 'Paused' });
  const pause = await call(`/admin/${paused}`, {
    method: 'PATCH',
    as: 'admin',
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(pause.status, 200);
  assert.equal(((await pause.json()) as { status: string }).status, 'paused');
  await createAd({ placement: 'properties_landing', headline: 'Other slot' });

  assert.equal(await live(placement), null);

  const good = await createAd({ placement, headline: 'Live' });
  const ad = await live(placement);
  assert.equal(ad?.id, good);
  assert.equal(ad?.clickUrl, `/v1/ads/${good}/click`);
  assert.equal(
    Object.hasOwn(ad ?? {}, 'targetUrl'),
    false,
    'the destination stays behind the redirect',
  );

  // Resuming brings the paused one back; the newer start (both -1 day) is either, so only check it is live.
  await call(`/admin/${paused}`, {
    method: 'PATCH',
    as: 'admin',
    body: JSON.stringify({ isActive: true }),
  });
  assert.ok([good, paused].includes((await live(placement))!.id));

  const image = await call(ad!.imageUrl.replace('/v1/ads', ''));
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/webp');
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
});

test('a city-targeted ad beats an untargeted one, and never shows in another city', async (t) => {
  const { createAd, live } = await setup(t);
  const placement = 'property_search_sidebar';
  const everywhere = await createAd({ placement, city: null });
  const pune = await createAd({ placement, city: 'Pune', startsAt: at(-3) });

  assert.equal((await live(placement, 'pune'))?.id, pune);
  assert.equal((await live(placement, 'Hubballi'))?.id, everywhere);
  assert.equal((await live(placement))?.id, everywhere);
});

test('an ad aimed at a district or an old name reaches the towns now shown by their everyday name', async (t) => {
  const { createAd, live } = await setup(t);
  const placement = 'property_search_sidebar';
  const dharwad = await createAd({ placement, city: 'Dharwad' });
  const bengaluru = await createAd({ placement, city: 'Bengaluru Urban' });
  const noida = await createAd({ placement, city: 'Gautam Buddha Nagar' });
  const vijayapura = await createAd({ placement, city: 'Vijayapura' });

  assert.equal((await live(placement, 'Hubballi'))?.id, dharwad);
  assert.equal((await live(placement, 'Bengaluru'))?.id, bengaluru);
  assert.equal((await live(placement, 'Noida'))?.id, noida);
  assert.equal((await live(placement, 'Vijayapura'))?.id, vijayapura);
  assert.equal(await live(placement, 'Bijapur'), null, 'a district of Chhattisgarh');
  assert.equal(await live(placement, 'Mysuru'), null);

  // The town's own ad comes before its district's, even when it started earlier.
  const hubballi = await createAd({ placement, city: 'Hubballi', startsAt: at(-3) });
  assert.equal((await live(placement, 'Hubballi'))?.id, hubballi);
  assert.equal((await live(placement, 'Dharwad'))?.id, dharwad);
});

test('every staff route needs an admin session', async (t) => {
  const { call, createAd } = await setup(t);
  const id = await createAd();
  const routes: Array<[string, string]> = [
    ['GET', '/admin'],
    ['POST', '/admin'],
    ['PATCH', `/admin/${id}`],
    ['DELETE', `/admin/${id}`],
    ['PUT', `/admin/${id}/image`],
  ];
  for (const [method, path] of routes) {
    assert.equal((await call(path, { method })).status, 401, `${method} ${path} signed out`);
    assert.equal(
      (await call(path, { method, as: 'customer' })).status,
      403,
      `${method} ${path} as a customer`,
    );
  }

  const list = await call('/admin', { as: 'admin' });
  assert.equal(list.status, 200);
  assert.equal(((await list.json()) as unknown[]).length, 1, 'the customer calls changed nothing');
});

test('only https links are accepted, at the API and in the database', async (t) => {
  const { pg, createAd, call } = await setup(t);

  for (const bad of [
    'javascript:alert(1)',
    'http://acme.example',
    'data:text/html,hi',
    'https://user:pass@evil.example',
    '//evil.example',
    'acme.example',
  ]) {
    assert.throws(() => safeTargetUrl(bad), /https|user name/, bad);
  }
  assert.equal(safeTargetUrl(' https://acme.example/a?b=1 '), 'https://acme.example/a?b=1');

  const refused = await call('/admin', {
    method: 'POST',
    as: 'admin',
    body: JSON.stringify({
      placement: 'property_detail_sidebar',
      advertiserName: 'X',
      headline: 'X',
      ctaLabel: 'X',
      targetUrl: 'javascript:alert(1)',
      startsAt: at(0),
      endsAt: at(1),
    }),
  });
  assert.equal(refused.status, 400);

  const id = await createAd();
  const edit = await call(`/admin/${id}`, {
    method: 'PATCH',
    as: 'admin',
    body: JSON.stringify({ targetUrl: 'https://user:pw@evil.example' }),
  });
  assert.equal(edit.status, 400);
  const backwards = await call(`/admin/${id}`, {
    method: 'PATCH',
    as: 'admin',
    body: JSON.stringify({ endsAt: at(-30) }),
  });
  assert.equal(backwards.status, 400, 'an end before the start is refused');

  await assert.rejects(
    pg.query(`update ads.ads set target_url = 'javascript:alert(1)' where id = $1`, [id]),
    /ads_target_url_https/,
  );
});

test('a click counts and redirects to the stored address; nothing in the request can change it', async (t) => {
  const { call, createAd, audit } = await setup(t);
  const id = await createAd();

  const click = await call(`/${id}/click?url=https://evil.example&next=//evil.example`);
  assert.equal(click.status, 302);
  assert.equal(click.headers.get('location'), 'https://acme.example/homes');

  assert.equal((await call(`/${id}/impressions`, { method: 'POST' })).status, 204);
  assert.equal((await call(`/${id}/impressions`, { method: 'POST' })).status, 204);
  assert.equal((await call('/not-a-uuid/impressions', { method: 'POST' })).status, 204);
  assert.equal((await call('/11111111-1111-4111-8111-111111111111/click')).status, 404);

  const [ad] = (await (await call('/admin', { as: 'admin' })).json()) as Array<{
    clicks: number;
    impressions: number;
  }>;
  assert.deepEqual(
    { clicks: ad!.clicks, impressions: ad!.impressions },
    { clicks: 1, impressions: 2 },
  );

  assert.equal((await call(`/admin/${id}`, { method: 'DELETE', as: 'admin' })).status, 204);
  assert.equal((await call(`/${id}/click`)).status, 404);
  assert.deepEqual(audit, ['ad.created', 'ad.image_set', 'ad.deleted']);
});

test('an unknown placement is refused rather than answered with nothing', async (t) => {
  const { call } = await setup(t);
  assert.equal((await call('/?placement=homepage_takeover')).status, 400);
  assert.equal((await call('/')).status, 400);
});

test('an ad image has the same limit on parts as a listing photo', async (t) => {
  const { call, createAd, pg, audit } = await setup(t);
  const id = await createAd({}, false);

  const response = await call(`/admin/${id}/image`, {
    method: 'PUT',
    as: 'admin',
    body: new Uint8Array(await pngInManyParts()),
    headers: { 'content-type': 'image/png' },
  });

  assert.equal(response.status, 400);
  assert.match(await response.text(), /IMAGE_UNREADABLE/);
  assert.deepEqual((await pg.query('select image_key from ads.ads')).rows, [{ image_key: null }]);
  assert.ok(!audit.includes('ad.image_set'));
});

test('an ad image is read as what it is, whatever type its name gave it', async (t) => {
  const { call, createAd } = await setup(t);
  const id = await createAd({}, false);
  const send = (body: Buffer, type: string) =>
    call(`/admin/${id}/image`, {
      method: 'PUT',
      as: 'admin',
      body: new Uint8Array(body),
      headers: { 'content-type': type },
    });
  const picture = sharp({ create: { width: 40, height: 20, channels: 3, background: '#336699' } });

  assert.equal((await send(await picture.clone().webp().toBuffer(), 'image/jpeg')).status, 200);
  assert.equal((await send(await picture.clone().png().toBuffer(), 'image/jpeg')).status, 200);
  assert.equal((await send(await picture.clone().jpeg().toBuffer(), 'image/png')).status, 200);
  // The limits are those of the real type.
  const manyParts = await send(await pngInManyParts(), 'image/jpeg');
  assert.equal(manyParts.status, 400);
  assert.match(await manyParts.text(), /IMAGE_UNREADABLE/);
});
