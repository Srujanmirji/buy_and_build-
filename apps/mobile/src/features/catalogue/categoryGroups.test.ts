import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryGroups, type CategoryBlock } from './categoryGroups.ts';

const listed = (...slugs: string[]) => slugs.map((slug) => ({ slug, name: slug }));
const slugsOf = (block: CategoryBlock) =>
  block.kind === 'columns' ? block.columns.map((column) => column.map((cell) => cell.slug)) : block.kind === 'row' ? [[block.slug]] : [block.slugs];

test('the drawn groups hold only what the API lists', () => {
  const groups = categoryGroups(listed('cement', 'walling', 'paints', 'waterproofing'));
  assert.deepEqual(
    groups.map((group) => [group.title, group.blocks.map(slugsOf)]),
    [
      ['Building work', [[['cement'], ['walling']]]],
      ['Finishes', [[['paints']]]],
      ['Protection', [[['waterproofing']]]],
    ],
  );
});

test('a category staff add later comes last, as a row', () => {
  const groups = categoryGroups(listed('cement', 'laminates_decor'));
  assert.deepEqual(groups.at(-1), { title: 'More materials', blocks: [{ kind: 'row', slug: 'laminates_decor' }] });
});

test('nothing listed is no groups', () => {
  assert.deepEqual(categoryGroups([]), []);
});
