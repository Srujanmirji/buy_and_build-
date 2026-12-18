import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../../app.js';
import { createEstateRouter } from './listings.routes.js';

/** How the search URL becomes filters. A shared link must never break the page. */
async function searchedWith(query: string) {
  let received: unknown;
  const estate = {
    search: async (filters: unknown) => {
      received = filters;
      return { items: [], total: 0 };
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    undefined,
    createEstateRouter(estate as never, {} as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/listings/search?${query}`);
    assert.equal(response.status, 200);
    return received as Record<string, unknown>;
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('the new filters are read from the URL', async () => {
  const filters = await searchedWith(
    'bedrooms=2,4&furnishing=semi_furnished,fully_furnished&possession=ready&listedBy=owner&verified=true&availableBy=2026-11-30',
  );

  assert.deepEqual(filters.bedrooms, [2, 4]);
  assert.deepEqual(filters.furnishing, ['semi_furnished', 'fully_furnished']);
  assert.equal(filters.possession, 'ready');
  assert.equal(filters.listedBy, 'owner');
  assert.equal(filters.verified, true);
  assert.equal(filters.availableBy, '2026-11-30');
});

test('stale or junk values in a shared link are dropped, not refused', async () => {
  const filters = await searchedWith(
    'bedrooms=2,9,two&furnishing=palace&possession=soon&listedBy=agent&verified=yes&availableBy=2026-02-30',
  );

  assert.deepEqual(filters.bedrooms, [2]);
  assert.equal(filters.furnishing, undefined);
  assert.equal(filters.possession, undefined);
  assert.equal(filters.listedBy, undefined);
  assert.equal(filters.verified, undefined);
  assert.equal(filters.availableBy, undefined, 'there is no 30th of February');
});

test('1 RK and parking are read from the URL; an unknown vehicle is dropped', async () => {
  assert.deepEqual((await searchedWith('bedrooms=0,2')).bedrooms, [0, 2]);
  assert.equal((await searchedWith('parking=four_wheeler')).parking, 'four_wheeler');
  assert.equal((await searchedWith('parking=both')).parking, undefined);
});

test('property types are a list; unknown ones are dropped', async () => {
  assert.deepEqual((await searchedWith('propertyType=commercial_shop,castle,warehouse')).propertyType, [
    'commercial_shop',
    'warehouse',
  ]);
  assert.equal((await searchedWith('propertyType=castle')).propertyType, undefined);
});

test('a repeated bedroom count is counted once', async () => {
  const filters = await searchedWith('bedrooms=3,3,3');

  assert.deepEqual(filters.bedrooms, [3]);
});

test('a page offset is a whole number; junk is dropped', async () => {
  assert.equal((await searchedWith('offset=48')).offset, 48);
  assert.equal((await searchedWith('offset=-24')).offset, undefined);
  assert.equal((await searchedWith('offset=two')).offset, undefined);
});

test('area bounds are whole sq ft and "with photos" is only ever true; junk is dropped', async () => {
  const filters = await searchedWith('minAreaSqft=800&maxAreaSqft=1500&hasPhotos=true');
  assert.equal(filters.minAreaSqft, 800);
  assert.equal(filters.maxAreaSqft, 1500);
  assert.equal(filters.hasPhotos, true);

  const junk = await searchedWith('minAreaSqft=-5&maxAreaSqft=1e3x&hasPhotos=yes');
  assert.equal(junk.minAreaSqft, undefined);
  assert.equal(junk.maxAreaSqft, undefined);
  assert.equal(junk.hasPhotos, undefined);
});

test('a repeated or bracketed key is dropped, not a 500', async () => {
  const repeated = await searchedWith('city=a&city=b&q=x&q=y&propertyType=plot&propertyType=villa&amenities=gym&amenities=pool');
  assert.equal(repeated.city, undefined);
  assert.equal(repeated.q, undefined);
  assert.equal(repeated.propertyType, undefined);
  assert.equal(repeated.amenities, undefined);

  assert.equal((await searchedWith('city[x]=a&bedrooms[]=2')).city, undefined);
});
