import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const APP = join(SRC, 'app');

/** What a screen imports or re-exports from our own code: a route may hand its page to a feature file. */
function handedTo(file: string, source: string): string[] {
  return [...source.matchAll(/from '(@\/features\/[^']+|\.[^']+)'/g)]
    .map(([, name]) => (name?.startsWith('@/') ? join(SRC, name.slice(2)) : normalize(join(file, '..', name ?? ''))))
    .map((path) => `${path}.tsx`)
    .filter((path) => existsSync(path));
}

/** Files that scroll, from a tab's screen down to the ones it only hands over to. */
function scrollers(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const own = /contentContainerStyle/.test(source) ? [file] : [];
  // One step down: `saved` draws its lists in SavedHomes and SavedSearches.
  const below = handedTo(file, source).filter((path) => /contentContainerStyle=/.test(readFileSync(path, 'utf8')) && /contentInsetAdjustmentBehavior=|useTabBarSpace\(/.test(readFileSync(path, 'utf8')));
  return [...own, ...below];
}

const tabScreens = readdirSync(APP, { recursive: true, encoding: 'utf8' })
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => /^\((properties|materials|services)[^/]*\)\/.*\.tsx$/.test(name) && !name.endsWith('_layout.tsx'))
  .map((name) => join(APP, name));

test('every tab screen leaves room for the floating bar under its last line', () => {
  assert.ok(tabScreens.length > 15, `only ${tabScreens.length} tab screens found`);
  for (const screen of tabScreens) {
    const files = scrollers(screen);
    assert.ok(files.length > 0, `${screen} has no scroll view this test can see`);
    for (const file of files) assert.match(readFileSync(file, 'utf8'), /useTabBarSpace\(\)/, `${file} ends under the tab bar`);
  }
});

test('on iPhone every tab scroll view takes its own insets, which the bar’s room leaves out', () => {
  for (const file of new Set(tabScreens.flatMap(scrollers))) {
    const source = readFileSync(file, 'utf8');
    const vertical = [...source.matchAll(/<(ScrollView|FlatList|SectionList)\s/g)]
      .map((match) => source.slice(match.index, match.index + 1400))
      .filter((tag) => !/^<\w+\s[^>]*?\bhorizontal\b/s.test(tag));
    for (const tag of vertical) assert.match(tag, /contentInsetAdjustmentBehavior="automatic"|\{\.\.\.page\}/, `${file}: ${tag.slice(0, 80)}`);
  }
});
