import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openProjectOnSite, projectSitePath } from './projectLink.ts';

test('a project opens its page on the website', () => {
  const opened: string[] = [];
  openProjectOnSite('PRJ-1', (path) => opened.push(path));
  assert.deepEqual(opened, ['/properties/projects/PRJ-1']);
});

test('a project code is escaped in the path', () => {
  assert.equal(projectSitePath('a/b c'), '/properties/projects/a%2Fb%20c');
});
