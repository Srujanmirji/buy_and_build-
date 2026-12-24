import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colors, textStyles, type Palette } from './theme.ts';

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

/**
 * Text on the backgrounds it is set on: 4.5:1 or better (WCAG 1.4.3). The old
 * names stay in the list while screens still use them.
 */
const TEXT_PAIRS: readonly [keyof Palette, keyof Palette][] = [
  ['ink', 'page'],
  ['ink', 'surface'],
  ['ink', 'raised'],
  ['inkSoft', 'page'],
  ['inkSoft', 'surface'],
  ['muted', 'page'],
  ['muted', 'surface'],
  // A disabled button inside a sheet.
  ['muted', 'raised'],
  ['onInk', 'ink'],
  ['onAction', 'action'],
  ['danger', 'page'],
  ['danger', 'surface'],
  ['danger', 'raised'],
  ['ink', 'surfaceDim'],
  ['ink', 'actionPale'],
  ['ink', 'indicator'],
  ['body', 'page'],
  ['body', 'surface'],
  ['muted', 'surfaceDim'],
  ['placeholder', 'surfaceDim'],
  ['onAction', 'actionPressed'],
  ['actionText', 'page'],
  ['actionText', 'surfaceDim'],
  ['actionText', 'actionPale'],
  ['error', 'errorPale'],
  ['error', 'page'],
  ['success', 'successPale'],
  ['warning', 'warningPale'],
];

test('every text colour reads at 4.5:1 on its background', () => {
  for (const [fg, bg] of TEXT_PAIRS) {
    const ratio = contrast(colors[fg], colors[bg]);
    assert.ok(ratio >= 4.5, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
  }
});

test('control and error outlines read at 3:1 (WCAG 1.4.11)', () => {
  for (const line of ['control', 'danger'] as const) {
    for (const bg of ['page', 'surface'] as const) {
      const ratio = contrast(colors[line], colors[bg]);
      assert.ok(ratio >= 3, `${line} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test('ink text on a photo label reads at 4.5:1 even on a white photo', () => {
  const alpha = Number(/([\d.]+)\)$/.exec(colors.overPhoto)?.[1]);
  // A white photo seen through overPhoto, whose own colour is the page's.
  const seen = [1, 3, 5]
    .map((start) => Number.parseInt(colors.page.slice(start, start + 2), 16) * alpha + 255 * (1 - alpha))
    .map((value) => Math.round(value).toString(16).padStart(2, '0'))
    .join('');
  assert.ok(contrast(colors.ink, `#${seen}`) >= 4.5);
});

test('the orange fill never carries white text', () => {
  // The design's rule: #FF5A00 with #001722, because white on it is 3.1:1.
  assert.ok(contrast('#FFFFFF', colors.action) < 4.5);
  assert.equal(colors.onAction, '#001722');
});

test('orange is a fill: no other token shares it but the brand mark and the pressed button', () => {
  const orange = Object.entries(colors).filter(([, value]) => value === colors.action);
  assert.deepEqual(orange.map(([name]) => name).sort(), ['action', 'actionPressed', 'orange']);
});

test('type uses the five sizes of the design', () => {
  const sizes = new Set(Object.values(textStyles).map((style) => style.fontSize));
  assert.deepEqual([...sizes].sort((a, b) => a - b), [13, 16, 20, 28, 48]);
});
