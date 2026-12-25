import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tabBarBottom, tabBarSpace } from './barMetrics.ts';
import { visibleTabs } from './tabs.ts';

const APP = fileURLToPath(new URL('../../app', import.meta.url));
const labels = (...args: Parameters<typeof visibleTabs>) => visibleTabs(...args).map((tab) => tab.label);

test('each bar is in the drawn order, with the navy tile last', () => {
  assert.deepEqual(labels('properties', { isOrdering: false }), ['Home', 'Search', 'Saved', 'Account', 'Sell']);
  assert.deepEqual(labels('materials', { isOrdering: false }), ['Home', 'Categories', 'Account', 'Search']);
  assert.deepEqual(labels('services', { isOrdering: false }), ['Home', 'Search', 'Account', 'Interests']);
  for (const section of ['properties', 'materials', 'services'] as const) {
    const tiles = visibleTabs(section, { isOrdering: false }).map((tab) => tab.isTile === true);
    assert.equal(tiles.indexOf(true), tiles.length - 1, section);
    assert.equal(tiles.filter(Boolean).length, 1, section);
  }
});

test('with ordering on, Materials has Cart and Orders and no sixth button', () => {
  assert.deepEqual(labels('materials', { isOrdering: true }), ['Home', 'Categories', 'Cart', 'Orders', 'Account']);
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
