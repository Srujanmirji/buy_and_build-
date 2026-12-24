import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutTitle, chipCategory, homeRows, orderCategories, searchChips } from './categoryList.ts';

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
  assert.deepEqual(names(homeRows(listed)), ['Tiles', 'Paint']);
});

test('the chips start with cement, steel and tiles', () => {
  assert.deepEqual(names(searchChips(listed)), ['Cement', 'Steel', 'Tiles', 'Tools', 'Paint', 'Laminates & Decor']);
  assert.equal(chipCategory({ slug: 'new_one', name: 'New one' }).name, 'New one');
});

test('the facts title names the material only where that reads as words', () => {
  assert.equal(aboutTitle('cement'), 'About this cement');
  assert.equal(aboutTitle('doors_windows'), 'About this product');
});
