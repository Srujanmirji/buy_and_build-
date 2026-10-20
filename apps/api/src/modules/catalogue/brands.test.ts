import assert from 'node:assert/strict';
import test from 'node:test';

import { CatalogueService } from './catalogue.service.js';

/**
 * The brand list and the merge, over a repository that remembers.
 *
 * The merge is the operation this whole feature exists for, so the fake tracks
 * what actually moved rather than only that a call happened.
 */
function buildService(brands = [{ slug: 'jsw', name: 'JSW' }, { slug: 'jsw_steel', name: 'JSW Steel' }]) {
  let merged: { from: string; into: string } | undefined;
  let saved: Record<string, unknown> | undefined;
  const live = [...brands];

  const repository = {
    async listBrands() {
      return live;
    },
    async findBrand(slug: string) {
      return live.find((b) => b.slug === slug) ?? null;
    },
    async saveBrand(input: Record<string, unknown>) {
      saved = input;
      return input;
    },
    async mergeBrands(from: string, into: string) {
      merged = { from, into };
      const index = live.findIndex((b) => b.slug === from);
      if (index >= 0) live.splice(index, 1);
      return { moved: 16 };
    },
  };

  return {
    service: new CatalogueService(repository as never),
    merged: () => merged,
    saved: () => saved,
    brands: () => live,
  };
}

test('merging moves the products and takes the duplicate off the list', async () => {
  // The failure this guards: an import put JSW under six spellings, so
  // twenty-nine products sat on six pages and a buyer browsing by brand found
  // a sixth of the range each time.
  const { service, merged, brands } = buildService();

  const result = await service.mergeBrands({ from: 'jsw_steel', into: 'jsw' });

  assert.deepEqual(merged(), { from: 'jsw_steel', into: 'jsw' });
  assert.equal(result.moved, 16);
  assert.deepEqual(
    brands().map((b) => b.slug),
    ['jsw'],
  );
});

test('a brand cannot be merged into itself', async () => {
  // It would delete the brand it had just moved everything to, taking six
  // hundred products off sale with it.
  const { service } = buildService();

  await assert.rejects(() => service.mergeBrands({ from: 'jsw', into: 'jsw' }), /into itself/i);
});

test('merging into a brand that does not exist is refused, not invented', async () => {
  const { service, merged } = buildService();

  await assert.rejects(
    () => service.mergeBrands({ from: 'jsw', into: 'not_a_brand' }),
    /No brand/i,
  );
  assert.equal(merged(), undefined);
});

test('merging from a brand that does not exist is refused', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.mergeBrands({ from: 'nope', into: 'jsw' }), /No brand/i);
});

test('naming only one brand is refused rather than half-done', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.mergeBrands({ from: 'jsw' }), /Name both/i);
});

test('renaming a brand leaves its key alone', async () => {
  // Products reference the slug and so does a bookmarked URL. The display name
  // is the part that was wrong.
  const { service, saved } = buildService();

  await service.saveBrand({ slug: 'jsw', name: 'JSW Group', sortOrder: 10 });

  assert.equal(saved()?.slug, 'jsw');
  assert.equal(saved()?.name, 'JSW Group');
});

test('a key with spaces or capitals is refused — it goes in a URL', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.saveBrand({ slug: 'JSW Steel', name: 'JSW' }), /brand key/i);
});

test('an empty brand name is refused', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.saveBrand({ slug: 'jsw', name: '   ' }), /brand name/i);
});
