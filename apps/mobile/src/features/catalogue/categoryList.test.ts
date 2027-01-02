import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutTitle, browseChips, chipCategory, homeTiles, orderCategories, searchChips } from './categoryList.ts';

const listed = [
  { slug: 'tools', name: 'Accessories & Equipment' },
  { slug: 'laminates_decor', name: 'Laminates & Decor' },
  { slug: 'steel', name: 'Steel & Metal' },
  { slug: 'paints', name: 'Paints & Finishes' },
  { slug: 'tiles', name: 'Tiles' },
  { slug: 'cement', name: 'Cement' },
];
const names = (list: { name: string }[]) => list.map((each) => each.name);

test('categories read as designed, and one staff added follows under its own name', () => {
  assert.deepEqual(names(orderCategories(listed)), ['Cement', 'Steel and metal', 'Tiles', 'Tools', 'Paint', 'Laminates & Decor']);
});

test('a category the API does not list is never shown', () => {
  assert.deepEqual(orderCategories([]), []);
  assert.deepEqual(names(homeTiles(listed)), ['Cement', 'Steel and metal', 'Tiles', 'Paint']);
});

test('the chips are cement, steel and tiles, then the chosen category when it is another one', () => {
  assert.deepEqual(names(searchChips(listed, null)), ['Cement', 'Steel', 'Tiles']);
  assert.deepEqual(names(searchChips(listed, 'steel')), ['Cement', 'Steel', 'Tiles']);
  assert.deepEqual(names(searchChips(listed, 'paints')), ['Cement', 'Steel', 'Tiles', 'Paint']);
  assert.deepEqual(names(searchChips(listed, 'not_listed')), ['Cement', 'Steel', 'Tiles']);
  assert.equal(chipCategory({ slug: 'new_one', name: 'New one' }).name, 'New one');
});

test('with words, the chips are the categories that have a match, and the chosen one even with none', () => {
  const found = listed.map((each) => ({ ...each, count: ['paints', 'tools'].includes(each.slug) ? 2 : 0 }));
  assert.deepEqual(names(searchChips(listed, null, found)), ['Tools', 'Paint']);
  assert.deepEqual(names(searchChips(listed, 'steel', found)), ['Steel', 'Tools', 'Paint']);
  assert.deepEqual(searchChips(listed, null, []), []);
});

test('browsing shows four chips under their full names, then the chosen one', () => {
  assert.deepEqual(names(browseChips(listed, 'steel')), ['Cement', 'Steel and metal', 'Tiles', 'Paint']);
  assert.deepEqual(names(browseChips(listed, 'tools')), ['Cement', 'Steel and metal', 'Tiles', 'Paint', 'Tools']);
});

test('the facts title names the material only where that reads as words', () => {
  assert.equal(aboutTitle('cement'), 'About this cement');
  assert.equal(aboutTitle('doors_windows'), 'About this product');
});
