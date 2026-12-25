import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProjectCard } from '@buybuild/contracts/types';
import {
  countTitle,
  mergeProjectPages,
  withWords,
  projectFilters,
  projectListParams,
  projectQuery,
} from './projectSearch.ts';

const base = { city: '', q: '', stage: '', bedrooms: '', builder: '' } as const;

test('the address says what is searched, and the chosen city fills an unsaid one', () => {
  assert.deepEqual(projectFilters({}, 'Hubballi'), { ...base, city: 'Hubballi' });
  assert.deepEqual(
    projectFilters({ city: 'all', q: ' villa ', stage: 'ready', bhk: '4' }, 'Hubballi'),
    {
      ...base,
      q: 'villa',
      stage: 'ready',
      bedrooms: '4',
    },
  );
  // A builder's projects are wherever they are.
  assert.deepEqual(projectFilters({ builder: 'sample-developers' }, 'Hubballi'), {
    ...base,
    builder: 'sample-developers',
  });
  assert.deepEqual(projectFilters({ builder: 'x', city: 'Dharwad' }, 'Hubballi'), {
    ...base,
    builder: 'x',
    city: 'Dharwad',
  });
});

test('a value the page does not offer is dropped, since an address can be typed', () => {
  assert.deepEqual(projectFilters({ stage: 'sold', bhk: '9', city: ['Dharwad', 'x'] }, ''), {
    ...base,
    city: 'Dharwad',
  });
});

test('the request carries only what was chosen', () => {
  assert.equal(projectQuery({ ...base }, 0), 'limit=24&offset=0');
  assert.equal(
    projectQuery(
      { city: 'Navi Mumbai', q: 'a&b', stage: 'upcoming', bedrooms: '0', builder: 'sd' },
      24,
    ),
    'limit=24&offset=24&city=Navi%20Mumbai&q=a%26b&construction=upcoming&bedrooms=0&builder=sd',
  );
});

test('a link to the list keeps the city, or says every city', () => {
  assert.deepEqual(projectListParams('Hubballi'), { city: 'Hubballi' });
  assert.deepEqual(projectListParams(''), { city: 'all' });
});

const card = (projectCode: string) => ({ projectCode }) as ProjectCard;

test('pages join without listing a project twice, and stop at the total', () => {
  const first = { items: [card('a'), card('b')], total: 4 };
  assert.equal(mergeProjectPages([first]).nextOffset, 2);
  const both = mergeProjectPages([first, { items: [card('b'), card('c')], total: 4 }]);
  assert.deepEqual(
    both.items.map((p) => p.projectCode),
    ['a', 'b', 'c'],
  );
  assert.equal(both.nextOffset, null);
  // An entry this app could not read still counts towards where the next page starts.
  assert.equal(mergeProjectPages([{ items: [card('a')], total: 5, received: 2 }]).nextOffset, 2);
  assert.equal(mergeProjectPages([first, { items: [], total: 4 }]).nextOffset, null);
});

test('the count says where, or whose', () => {
  assert.equal(countTitle(3, { ...base, city: 'Hubballi' }), '3 projects in Hubballi');
  assert.equal(countTitle(1, { ...base }), '1 project');
  assert.equal(
    countTitle(2, { ...base, builder: 'sd' }, 'Sample Developers'),
    '2 projects by Sample Developers',
  );
});

test('words typed but not yet searched go along with a filter', () => {
  assert.deepEqual(withWords(' Prestige ', { stage: 'ready' }), { q: 'Prestige', stage: 'ready' });
  assert.deepEqual(withWords('  ', { city: undefined }), { q: undefined, city: undefined });
});
