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

/** Text on the backgrounds it is set on: 4.5:1 or better (WCAG 1.4.3). */
const TEXT_PAIRS: readonly [keyof Palette, keyof Palette][] = [
  ['ink', 'page'],
  ['ink', 'surface'],
  ['ink', 'raised'],
  ['ink', 'overPhoto'],
  ['muted', 'page'],
  ['muted', 'surface'],
  ['muted', 'propertiesPale'],
  ['muted', 'materialsPale'],
  ['muted', 'servicesPale'],
  ['ink', 'properties'],
  ['ink', 'materials'],
  ['ink', 'services'],
  ['ink', 'propertiesStep1'],
  ['ink', 'propertiesStep2'],
  ['onInk', 'ink'],
  ['onAction', 'action'],
  ['danger', 'page'],
  ['danger', 'surface'],
  ['danger', 'dangerPale'],
];

test('every text colour reads at 4.5:1 on its background', () => {
  for (const [fg, bg] of TEXT_PAIRS) {
    const ratio = contrast(colors[fg], colors[bg]);
    assert.ok(ratio >= 4.5, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
  }
});

test('control and error outlines read at 3:1 (WCAG 1.4.11)', () => {
  for (const line of ['controlLine', 'danger'] as const) {
    for (const bg of ['page', 'surface', 'propertiesPale'] as const) {
      const ratio = contrast(colors[line], colors[bg]);
      assert.ok(ratio >= 3, `${line} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test('page 2 uses the owner\'s six brand colours', () => {
  assert.equal(colors.action, '#FF5A00');
  assert.equal(colors.ink, '#0B2533');
  assert.equal(colors.page, '#FFFFFF');
  assert.equal(colors.surface, '#F5F6F8');
  assert.equal(colors.muted, '#667085');
  assert.equal(colors.line, '#E5E7EB');
});

test('the orange fill carries navy words, never white, and no other token shares it', () => {
  assert.ok(contrast('#FFFFFF', colors.action) < 4.5);
  assert.equal(colors.onAction, colors.ink);
  const orange = Object.entries(colors).filter(([, value]) => value === colors.action);
  assert.deepEqual(orange.map(([name]) => name), ['action']);
});

test('the drawn headlines: 40 on the guest pages, 76 for the one big number on Sell', () => {
  const { headline, bigNumber } = textStyles;
  assert.deepEqual([headline.fontSize, headline.lineHeight], [40, 44]);
  assert.deepEqual([bigNumber.fontSize, bigNumber.lineHeight], [76, 84]);
  assert.equal(bigNumber.letterSpacing.toFixed(2), '-4.18');
});

test('type uses the twelve sizes of the design', () => {
  const sizes = new Set(Object.values(textStyles).map((style) => style.fontSize));
  assert.deepEqual([...sizes].sort((a, b) => a - b), [13, 14, 15, 16, 19, 21, 24, 28, 34, 40, 46, 76]);
});
