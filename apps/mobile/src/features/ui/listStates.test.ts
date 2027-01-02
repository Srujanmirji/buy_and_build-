import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the builders row under its heading says it is loading, empty or failed', () => {
  const row = read('../projects/BrowseBuilders.tsx');
  assert.match(row, /<LoadingSkeleton/);
  assert.match(row, /No builders listed/);
  assert.match(row, /Couldn’t load builders/);
  assert.match(row, /builders\.refetch\(\)/);
});

test('the answers to a requirement load behind a skeleton, and say when none show', () => {
  const answers = read('../requirements/RequirementResponses.tsx');
  assert.match(answers, /<LoadingSkeleton/);
  assert.match(answers, /No responses to show/);
});
