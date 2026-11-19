import assert from 'node:assert/strict';
import { test } from 'node:test';
import { palettes, type Palette } from './theme.ts';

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
  ['ink', 'surfaceDim'],
  ['ink', 'actionPale'],
  ['ink', 'indicator'],
  ['muted', 'page'],
  ['muted', 'surface'],
  ['muted', 'surfaceDim'],
  ['placeholder', 'surfaceDim'],
  ['onAction', 'action'],
  ['onAction', 'actionPressed'],
  ['actionText', 'page'],
  ['actionText', 'surfaceDim'],
  ['actionText', 'actionPale'],
  ['error', 'errorPale'],
  ['error', 'page'],
  ['success', 'successPale'],
  ['warning', 'warningPale'],
  ['badgeAgentInk', 'badgeAgentBg'],
  ['badgeBnbInk', 'badgeBnbBg'],
];

for (const [name, palette] of Object.entries(palettes)) {
  test(`${name}: every text colour reads at 4.5:1 on its background`, () => {
    for (const [fg, bg] of TEXT_PAIRS) {
      const ratio = contrast(palette[fg], palette[bg]);
      assert.ok(ratio >= 4.5, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });

  test(`${name}: control outlines read at 3:1 (WCAG 1.4.11)`, () => {
    for (const bg of ['page', 'surface'] as const) {
      const ratio = contrast(palette.control, palette[bg]);
      assert.ok(ratio >= 3, `control on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });
}

test('the orange fill never carries white text', () => {
  // The design's rule: #FF5A00 with #001722, because white on it is 3.1:1.
  assert.ok(contrast(palettes.light.white, palettes.light.action) < 4.5);
  assert.equal(palettes.light.onAction, '#001722');
});
