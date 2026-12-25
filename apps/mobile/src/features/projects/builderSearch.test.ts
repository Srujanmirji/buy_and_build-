import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BuilderDirectoryEntry } from '@buybuild/contracts/types';
import {
  builderFilters,
  builderPath,
  builderQuery,
  initials,
  liveLine,
  mergeBuilderPages,
  webAddress,
} from './builderSearch.ts';

const entry = (slug: string): BuilderDirectoryEntry => ({
  id: slug,
  slug,
  name: slug,
  description: '',
  isVerified: false,
  projectCount: 1,
  cities: [],
});

test('the address says the name, the city and whether only verified builders show', () => {
  assert.deepEqual(builderFilters({}), { q: '', city: '', isVerifiedOnly: false });
  assert.deepEqual(builderFilters({ q: ' infra ', city: ['Hubballi'], verified: 'true' }), {
    q: 'infra',
    city: 'Hubballi',
    isVerifiedOnly: true,
  });
  assert.equal(builderFilters({ verified: '1' }).isVerifiedOnly, false);
  assert.equal(builderFilters({ q: 'a'.repeat(150) }).q.length, 100);
});

test('only what was said is sent to the server', () => {
  assert.equal(builderQuery({ q: '', city: '', isVerifiedOnly: false }, 0), 'limit=24&offset=0');
  assert.equal(
    builderQuery({ q: 'a & b', city: 'Hubballi', isVerifiedOnly: true }, 24),
    'limit=24&offset=24&q=a%20%26%20b&city=Hubballi&verified=true',
  );
});

test('a builder repeated across two pages is listed once, and the next page counts what was sent', () => {
  const merged = mergeBuilderPages([
    { items: [entry('a'), entry('b')], total: 5 },
    { items: [entry('b'), entry('c')], total: 5 },
  ]);
  assert.deepEqual(
    merged.items.map((builder) => builder.slug),
    ['a', 'b', 'c'],
  );
  assert.equal(merged.nextOffset, 4);
});

test('the words of a builder', () => {
  assert.equal(liveLine(1, 2016), '1 live project, since 2016');
  assert.equal(liveLine(3, null), '3 live projects');
  assert.equal(initials('sample  developers pvt'), 'SD');
  assert.equal(builderPath('a b'), '/properties/builders/a%20b');
});

test('only a web address is opened', () => {
  assert.equal(webAddress('https://example.com'), 'https://example.com');
  assert.equal(webAddress('tel:+919845012345'), null);
  assert.equal(webAddress('javascript:alert(1)'), null);
  assert.equal(webAddress(null), null);
});
