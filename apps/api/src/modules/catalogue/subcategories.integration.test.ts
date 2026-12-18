import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { OrdersRepository } from '../orders/orders.repository.js';
import { OrdersService } from '../orders/orders.service.js';
import { CatalogueRepository } from './catalogue.repository.js';
import { CatalogueService } from './catalogue.service.js';

/**
 * Sub-categories through the real migrations: made inside a category, a
 * product put in one of its own category's only, kept or cleared when the
 * product changes, and the shelf filtered and counted by them.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.exec(`insert into catalogue.brands (slug, name) values ('ultratech', 'UltraTech') on conflict do nothing`);
  const catalogue = new CatalogueService(new CatalogueRepository(db as never));
  const orders = new OrdersService(new OrdersRepository(db as never));
  const product = (skuCode: string, extra: Record<string, unknown> = {}) =>
    catalogue.saveProduct({ skuCode, name: `Cement ${skuCode}`, category: 'cement', brand: 'ultratech', unit: 'bag', gstRateBp: 2800, ...extra });
  return { pg, catalogue, orders, product };
}

test('a sub-category belongs to one category for good', async () => {
  const { catalogue } = await setup();

  const opc = await catalogue.saveSubcategory({ slug: 'opc', categorySlug: 'cement', name: 'Ordinary Portland Cement (OPC)' });
  assert.equal(opc.categorySlug, 'cement');
  // Renamed in place.
  assert.equal((await catalogue.saveSubcategory({ slug: 'opc', categorySlug: 'cement', name: 'OPC' })).name, 'OPC');

  await assert.rejects(catalogue.saveSubcategory({ slug: 'opc', categorySlug: 'steel', name: 'OPC' }), {
    code: 'SUBCATEGORY_IN_OTHER_CATEGORY',
  });
  await assert.rejects(catalogue.saveSubcategory({ slug: 'x', categorySlug: 'cement', name: 'X' }), { code: 'INVALID_SLUG' });
  await assert.rejects(catalogue.saveSubcategory({ slug: 'nope', categorySlug: 'nowhere', name: 'Nope' }), {
    code: 'CATEGORY_NOT_FOUND',
  });
});

test('a product goes only in a sub-category of its own category, and leaves it when it changes category', async () => {
  const { catalogue, product } = await setup();
  await catalogue.saveSubcategory({ slug: 'opc', categorySlug: 'cement', name: 'OPC' });
  await catalogue.saveSubcategory({ slug: 'tmt', categorySlug: 'steel', name: 'TMT bars' });

  const saved = await product('cem-1', { subcategory: 'opc' });
  assert.equal(saved.subcategory, 'opc');

  await assert.rejects(product('cem-2', { subcategory: 'tmt' }), { code: 'SUBCATEGORY_NOT_IN_CATEGORY' });
  await assert.rejects(product('cem-3', { subcategory: 'ghost' }), { code: 'SUBCATEGORY_NOT_FOUND' });

  // Left out on an edit: kept.
  const renamed = await catalogue.saveProduct({ id: saved.id, skuCode: 'cem-1', name: 'Renamed', category: 'cement', brand: 'ultratech', unit: 'bag', gstRateBp: 2800 });
  assert.equal(renamed.subcategory, 'opc');
  // Moved to steel without saying: OPC no longer fits, so it goes.
  const moved = await catalogue.saveProduct({ id: saved.id, skuCode: 'cem-1', name: 'Renamed', category: 'steel', brand: 'ultratech', unit: 'kg', gstRateBp: 1800 });
  assert.equal(moved.subcategory, null);
  // Null takes it out.
  const back = await catalogue.saveProduct({ id: saved.id, skuCode: 'cem-1', name: 'Renamed', category: 'steel', brand: 'ultratech', unit: 'kg', gstRateBp: 1800, subcategory: 'tmt' });
  assert.equal(back.subcategory, 'tmt');
  const out = await catalogue.saveProduct({ id: saved.id, skuCode: 'cem-1', name: 'Renamed', category: 'steel', brand: 'ultratech', unit: 'kg', gstRateBp: 1800, subcategory: null });
  assert.equal(out.subcategory, null);
});

test('the shelf filters by sub-category and counts each under its category', async () => {
  const { catalogue, orders, product } = await setup();
  await catalogue.saveSubcategory({ slug: 'opc', categorySlug: 'cement', name: 'OPC' });
  await catalogue.saveSubcategory({ slug: 'ppc', categorySlug: 'cement', name: 'PPC', sortOrder: 1 });
  await product('cem-1', { subcategory: 'opc' });
  await product('cem-2', { subcategory: 'opc' });
  await product('cem-3', { subcategory: 'ppc' });
  await product('cem-4');

  const { items, cardTotal } = await orders.catalogue({ category: 'cement', subcategory: 'opc' });
  assert.deepEqual(items.map((item) => item.skuCode).sort(), ['cem-1', 'cem-2']);
  assert.equal(cardTotal, 2);
  assert.equal(items[0]?.subcategoryName, 'OPC');

  // Ticking OPC still counts PPC, so it can be added.
  const facets = await orders.catalogueFacets({ category: 'cement', subcategory: 'opc' });
  const cement = facets.categories.find((category) => category.slug === 'cement');
  assert.equal(cement?.count, 4);
  // Every sub-category is listed, the empty one at 0, as GoBuildMart lists them.
  assert.deepEqual(cement?.subcategories, [
    { slug: 'opc', name: 'OPC', count: 2 },
    { slug: 'ppc', name: 'PPC', count: 1 },
    { slug: 'white_cement', name: 'White Cement', count: 0 },
  ]);
  // So is every live category, though nothing is in it yet.
  assert.equal(facets.categories.length, 22);
  assert.deepEqual(facets.categories.find((category) => category.slug === 'roofing')?.count, 0);
  assert.equal(facets.categories.find((category) => category.slug === 'plywood')?.subcategories?.length, 5);
  await assert.rejects(orders.catalogue({ subcategory: 'Not A Slug' }), { code: 'INVALID_FILTER' });
});

test("GoBuildMart's sixteen categories come first, ours after, with their child categories as sub-categories", async () => {
  const { pg, catalogue } = await setup();

  const categories = await catalogue.categories();
  assert.deepEqual(
    categories.slice(0, 3).map((category) => category.name),
    ['Accessories & Equipment', 'Aggregates', 'Cement'],
  );
  assert.equal(categories[15]?.name, 'Wooden Materials');
  assert.equal(categories[15]?.slug, 'plywood');
  // Ours with no match stay, after the sixteen.
  assert.deepEqual(
    categories.slice(16).map((category) => category.slug),
    ['kitchen_bath', 'hardware', 'laminates_decor', 'fans_appliances', 'cctv_networking', 'safety'],
  );

  const subs = await catalogue.subcategories();
  assert.equal(subs.length, 61);
  assert.deepEqual(
    subs.filter((sub) => sub.categorySlug === 'cement').map((sub) => sub.name),
    ['Ordinary Portland Cement (OPC)', 'Portland Pozzolana Cement (PPC)', 'White Cement'],
  );
  assert.equal((await pg.query('select 1 from catalogue.subcategories where category_slug = $1', ['plywood'])).rows.length, 5);
});

test('the script suggests sub-categories from names; approving places the product, dismissing never asks again', async () => {
  const { pg, catalogue, product } = await setup();
  const admin = (await pg.query<{ id: string }>(`insert into identity.users (phone, role) values ('+919800000009', 'admin') returning id`))
    .rows[0]!.id;
  await pg.exec(`insert into catalogue.brands (slug, name) values ('jaquar', 'Jaquar') on conflict do nothing`);
  const ppc = await product('cem-ppc', { name: 'Ambuja PPC Cement 50kg' });
  const vague = await product('cem-vague', { name: 'ACC Suraksha Power Cement' });
  const shower = await catalogue.saveProduct({ skuCode: 'kb-shower', name: 'Jaquar Overhead Shower', category: 'kitchen_bath', brand: 'jaquar', unit: 'piece', gstRateBp: 1800 });

  const looked = await catalogue.findSubcategorySuggestions({ commit: false });
  assert.equal(looked.added, 0);
  assert.deepEqual(
    looked.suggestions.map((each) => [each.skuId, each.category, each.subcategory]).sort(),
    [
      [ppc.id, 'cement', 'ppc'],
      [shower.id, 'plumbing', 'shower_bath_fittings'],
    ].sort(),
  );
  assert.equal(looked.suggestions.some((each) => each.skuId === vague.id), false);

  assert.equal((await catalogue.findSubcategorySuggestions({ commit: true })).added, 2);
  // Both are waiting now, so a second run finds nothing new.
  assert.equal((await catalogue.findSubcategorySuggestions({ commit: true })).added, 0);

  const { items, total } = await catalogue.subcategorySuggestions({});
  assert.equal(total, 2);
  const forShower = items.find((item) => item.skuCode === 'kb-shower')!;
  assert.equal(forShower.currentCategoryName, 'Kitchen & Bath');
  assert.equal(forShower.categoryName, 'Sanitary & Plumbing');
  assert.equal(forShower.subcategoryName, 'Shower & Bath Fittings');
  assert.equal((await catalogue.subcategorySuggestions({ category: 'cement' })).total, 1);

  // Approving the shower moves it; dismissing PPC leaves cement alone, for good.
  assert.deepEqual(await catalogue.decideSubcategorySuggestions({ ids: [forShower.id], decision: 'approve' }, admin), { decided: 1 });
  const forPpc = items.find((item) => item.skuCode === 'cem-ppc')!;
  assert.deepEqual(await catalogue.decideSubcategorySuggestions({ ids: [forPpc.id], decision: 'dismiss' }, admin), { decided: 1 });
  // Twice is a no-op.
  assert.deepEqual(await catalogue.decideSubcategorySuggestions({ ids: [forShower.id], decision: 'approve' }, admin), { decided: 0 });

  const placed = await pg.query<{ sku_code: string; category: string; subcategory: string | null }>(
    `select sku_code, category, subcategory from catalogue.skus where sku_code in ('kb-shower', 'cem-ppc') order by sku_code`,
  );
  assert.deepEqual(placed.rows, [
    { sku_code: 'cem-ppc', category: 'cement', subcategory: null },
    { sku_code: 'kb-shower', category: 'plumbing', subcategory: 'shower_bath_fittings' },
  ]);
  assert.equal((await catalogue.findSubcategorySuggestions({ commit: true })).added, 0);

  await assert.rejects(catalogue.decideSubcategorySuggestions({ ids: ['nope'], decision: 'approve' }, admin), { code: 'INVALID_IDS' });
  await assert.rejects(catalogue.decideSubcategorySuggestions({ ids: [forPpc.id], decision: 'maybe' }, admin), { code: 'INVALID_DECISION' });
});
