import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MODAL_ROUTES, isOverModal, isUnderModal } from './overModal.ts';

const layout = readFileSync(new URL('../../app/_layout.tsx', import.meta.url), 'utf8');
const stack = [
  { key: 'a', name: '(properties)' },
  { key: 'b', name: 'properties/[code]' },
  { key: 'c', name: 'auth' },
  { key: 'd', name: 'about' },
  { key: 'e', name: 'support/new' },
];

test('a page opened over a full-screen page covers the screen too', () => {
  assert.equal(isOverModal(stack, 'd'), true);
  assert.equal(isOverModal(stack, 'e'), true);
});

test('a page with no full-screen page under it keeps its own way of opening', () => {
  assert.equal(isOverModal(stack, 'a'), false);
  assert.equal(isOverModal(stack, 'b'), false);
  assert.equal(isOverModal(stack, 'c'), false);
  assert.equal(isOverModal(stack, 'not there'), false);
});

test('a sheet drawn by the root waits while a full-screen page is open, even with a page over it', () => {
  assert.equal(isUnderModal(stack.slice(0, 3)), true);
  assert.equal(isUnderModal(stack), true);
  assert.equal(isUnderModal([{ name: '(properties)' }, { name: 'sell/property' }]), true);
  assert.equal(isUnderModal(stack.slice(0, 2)), false);
  assert.equal(isUnderModal([]), false);
});

test('the list names every full-screen page in the root layout, and no other', () => {
  const screens = [...layout.matchAll(/<Stack\.Screen\s+name="([^"]+)"([\s\S]*?)\/>\n/g)];
  const modals = screens.filter(([, , rest]) => /presentation:|\bmodal\b/.test(rest ?? '')).map(([, name]) => name);
  assert.ok(screens.length > 20);
  assert.deepEqual(modals.sort(), [...MODAL_ROUTES].sort());
});

test('the root layout asks', () => {
  assert.match(layout, /isOverModal\(navigation\.getState\(\)\.routes, route\.key\)/);
});

test('no page asks for the phone’s own title bar: each draws its own, and the two would stack', () => {
  assert.doesNotMatch(layout, /headerShown:\s*true/);
});
