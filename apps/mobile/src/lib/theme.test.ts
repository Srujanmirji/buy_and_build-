import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { palettes, textStyles, type Palette, type ThemeName } from './theme.ts';

/** WCAG 2.2 relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Words on the backgrounds they are set on: 4.5:1 or better (WCAG 1.4.3). */
const TEXT_PAIRS: readonly [keyof Palette, keyof Palette][] = [
  ['ink', 'page'],
  ['ink', 'surface'],
  ['ink', 'raised'],
  ['ink', 'tint'],
  ['ink', 'tintStrong'],
  ['ink', 'overPhoto'],
  ['muted', 'page'],
  ['muted', 'surface'],
  ['muted', 'raised'],
  ['muted', 'tint'],
  ['accent', 'page'],
  ['onInk', 'ink'],
  ['onBoard', 'board'],
  ['onBoardMuted', 'board'],
  ['onAction', 'action'],
  ['onHeader', 'header'],
  ['onHeader', 'headerTab'],
  ['danger', 'page'],
  ['danger', 'surface'],
  ['danger', 'dangerPale'],
  ['good', 'page'],
  ['good', 'goodPale'],
  ['page', 'danger'],
  ['ink', 'waitPale'],
];

/** What marks a control or a choice, on what it sits on: 3:1 (WCAG 1.4.11). */
const MARK_PAIRS: readonly [keyof Palette, keyof Palette][] = [
  ['controlLine', 'page'],
  ['controlLine', 'surface'],
  ['danger', 'page'],
  ['accent', 'page'],
  ['accent', 'tint'],
  ['accent', 'surface'],
  // A bar or slider filled so far, on what is still to come; a tick on its disc.
  ['accent', 'raised'],
  ['accent', 'tintStrong'],
  ['onInk', 'accent'],
];

const LIGHT = Object.entries(palettes.light) as [ThemeName, Palette][];
const THEMES = (['light', 'dark'] as const).flatMap((scheme) =>
  Object.entries(palettes[scheme]).map(([name, colors]) => [`${scheme} ${name}`, colors] as const),
);

for (const [name, colors] of THEMES) {
  test(`${name}: every text colour reads on its background`, () => {
    for (const [fg, bg] of TEXT_PAIRS) {
      const ratio = contrast(colors[fg], colors[bg]);
      assert.ok(ratio >= 4.5, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });

  test(`${name}: outlines and marks stand out`, () => {
    for (const [fg, bg] of MARK_PAIRS) {
      const ratio = contrast(colors[fg], colors[bg]);
      assert.ok(ratio >= 3, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });
}

test("each section has page 4's colour, and the screens outside them the orange", () => {
  const actions = LIGHT.map(([name, { action }]) => [name, action]);
  assert.deepEqual(Object.fromEntries(actions), {
    neutral: '#FF5A00',
    properties: '#0F5F94',
    materials: '#FF5A00',
    services: '#0B6B4F',
  });
});

test("type uses page 4's sizes", () => {
  const sizes = new Set(Object.values(textStyles).map((style) => style.fontSize));
  assert.deepEqual(
    [...sizes].sort((a, b) => a - b),
    [12, 14, 15, 16, 17, 18, 19, 21, 24, 28],
  );
});

test("Android's own window behind the app is the dark ground in dark", () => {
  const plugin = readFileSync(new URL('../../plugins/dark-window.js', import.meta.url), 'utf8');
  assert.ok(plugin.includes(`'${palettes.dark.neutral.surface}'`));
});
