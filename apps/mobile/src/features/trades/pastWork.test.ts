import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PortfolioItem } from '@buybuild/contracts/types';
import {
  jobCount,
  jobsValue,
  jobPlace,
  jobSaid,
  jobWords,
  sortWork,
  workRows,
} from './pastWork.ts';

const job = (over: Partial<PortfolioItem>): PortfolioItem => ({
  id: over.title ?? 'id',
  providerId: 'p',
  title: 'Wall',
  description: '',
  imageUrl: '/v1/services/portfolio/x/image/y.jpg',
  category: 'Masonry',
  year: 2024,
  city: 'Hubballi',
  ...over,
});

test('jobs with a photo come first, then the newest, and the order never wavers', () => {
  const sorted = sortWork([
    job({ title: 'No photo', imageUrl: '', year: 2026 }),
    job({ title: 'Old', year: 2023 }),
    job({ title: 'B', year: 2025 }),
    job({ title: 'A', year: 2025 }),
  ]);
  assert.deepEqual(
    sorted.map((each) => each.title),
    ['A', 'B', 'Old', 'No photo'],
  );
});

test('a job’s lines name only what was typed', () => {
  assert.equal(jobPlace(job({})), 'Hubballi, 2024');
  assert.equal(jobPlace(job({ city: '  ' })), '2024');
  assert.equal(jobWords(job({ category: 'Roofing' })), 'Roofing, Hubballi');
  assert.equal(jobWords(job({ category: '', city: '' })), '');
  assert.equal(jobSaid(job({})), 'Wall, Hubballi, 2024');
});

test('the count reads as words', () => {
  assert.equal(jobCount(1), '1 job');
  assert.equal(jobCount(4), '4 jobs');
});

test('the row on your own page says Add only when it knows there are none', () => {
  assert.equal(jobsValue(undefined), undefined);
  assert.equal(jobsValue(0), 'Add');
  assert.equal(jobsValue(4), '4 jobs');
});

test('the rest of the jobs stand in twos, each keeping its place in the whole list', () => {
  assert.deepEqual(workRows(['a', 'b', 'c', 'd', 'e']), [
    [
      { item: 'b', index: 1 },
      { item: 'c', index: 2 },
    ],
    [
      { item: 'd', index: 3 },
      { item: 'e', index: 4 },
    ],
  ]);
  assert.deepEqual(workRows(['a', 'b']), [[{ item: 'b', index: 1 }]]);
  assert.deepEqual(workRows(['a']), []);
});
