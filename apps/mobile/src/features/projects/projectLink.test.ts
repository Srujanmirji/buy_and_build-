import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectPath } from './projectLink.ts';

test('a project opens its page in the app, at the website’s path', () => {
  assert.equal(projectPath('PRJ-2026-000001'), '/properties/projects/PRJ-2026-000001');
});

test('a project code is escaped in the path', () => {
  assert.equal(projectPath('a/b c'), '/properties/projects/a%2Fb%20c');
});
