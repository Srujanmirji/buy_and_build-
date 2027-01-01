import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { slideIndex, slideLeft, swipeBackLimit, tabBarBottom, tabBarSpace } from './barMetrics.ts';
import { spokenTab, visibleTabs } from './tabs.ts';

const APP = fileURLToPath(new URL('../../app', import.meta.url));
const labels = (...args: Parameters<typeof visibleTabs>) => visibleTabs(...args).map((tab) => tab.label);

test('each bar is in the drawn order, with You last', () => {
  assert.deepEqual(labels('properties', { isOrdering: false }), ['Home', 'Search', 'Sell', 'Saved', 'You']);
  assert.deepEqual(labels('materials', { isOrdering: false }), ['Shop', 'Groups', 'Search', 'List', 'You']);
  assert.deepEqual(labels('services', { isOrdering: false }), ['Services', 'Search', 'Interests', 'You']);
});

test('with ordering on, Materials has Basket and Orders and no sixth button', () => {
  assert.deepEqual(labels('materials', { isOrdering: true }), ['Shop', 'Groups', 'Basket', 'Orders', 'You']);
});

test('every tab points at a screen that exists', () => {
  for (const section of ['properties', 'materials', 'services'] as const) {
    for (const isOrdering of [false, true]) {
      for (const { href } of visibleTabs(section, { isOrdering })) {
        // Account is one screen for all three sections, in a folder named for all of them.
        const path = href.replace(/^\/\(\w+\)\/\(account\)/, '/(properties,materials,services)/(account)');
        assert.ok(existsSync(`${APP}${path}.tsx`) || existsSync(`${APP}${path}/index.tsx`), href);
      }
    }
  }
});

test('the bar sits clear of the home indicator and of Android’s buttons', () => {
  assert.equal(tabBarBottom(0, 'ios'), 16);
  assert.equal(tabBarBottom(34, 'ios'), 34);
  assert.equal(tabBarBottom(48, 'android'), 56);
  assert.equal(tabBarBottom(0, 'android'), 16);
});

test('scroll content clears the bar; iPhone scroll views already add the home indicator', () => {
  assert.equal(tabBarSpace(48, 'android'), 56 + 66 + 16);
  assert.equal(tabBarSpace(34, 'ios'), 66 + 16);
  assert.equal(tabBarSpace(0, 'ios'), 16 + 66 + 16);
});

test('a finger sliding along the bar picks the place under it, and the end place past the end', () => {
  const [cell, count] = [60, 4];
  assert.deepEqual(
    [10, 59, 61, 150, 239].map((x) => slideIndex(x, cell, count)),
    [0, 0, 1, 2, 3],
  );
  assert.deepEqual(
    [-80, 400].map((x) => slideIndex(x, cell, count)),
    [0, 3],
  );
});

test('the pill stays centred under the finger and inside the bar', () => {
  assert.equal(slideLeft(100, 60, 4), 70);
  assert.equal(slideLeft(5, 60, 4), 0);
  assert.equal(slideLeft(400, 60, 4), 180);
});

test('a swipe that starts on the bar never goes back', () => {
  const [height, inset] = [874, 34];
  assert.ok(swipeBackLimit(height, inset) < height - tabBarBottom(inset, 'ios') - 66);
});

test('a badge is spoken as a number of items', () => {
  const list = visibleTabs('materials', { isOrdering: false }).find((tab) => tab.name === '(list)');
  assert.ok(list);
  assert.equal(spokenTab(list, 0), 'Your list');
  assert.equal(spokenTab(list, 3), 'Your list, 3 items');
  assert.equal(spokenTab({ label: 'Basket' }, 1), 'Basket, 1 item');
});
