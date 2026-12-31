import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ground, variables, words } from '../../theme-colors.js';

const [light = {}, dark = {}, onOrange = {}, field = {}] = Object.values(variables);
const name = (reference = '') => /--[\w-]+/.exec(reference)?.[0] ?? '';

/** WCAG contrast of two colours written as "r g b". */
function luminance(channels = '') {
  const [r = 0, g = 0, b = 0] = channels.split(' ').map((channel) => {
    const part = Number(channel) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(one?: string, other?: string) {
  const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

describe('theme colours', () => {
  it('keeps everyday words readable on every dark ground', () => {
    const night: Record<string, string> = { ...light, ...dark };
    const grounds = [ground.surface?.DEFAULT, ground.slate?.['50'], ground.slate?.['100']];
    const inks = [
      ...['500', '600', '700', '800', '900', '950'].map((shade) => words.slate?.[shade]),
      ...[words.primary, words.error, words['on-surface'], words.brand].map(
        (family) => family?.DEFAULT ?? family?.ink,
      ),
    ];
    const pairs = grounds.flatMap((on) => inks.map((ink) => [night[name(on)], night[name(ink)]]));
    expect(pairs.filter(([on, ink]) => contrast(on, ink) < 4.5)).toEqual([]);
  });

  it('keeps the small grey words of the materials pages readable in both themes', () => {
    const grounds = [
      String(ground.white),
      ground.surface?.DEFAULT,
      ground.slate?.['50'],
      ground.slate?.['100'],
    ];
    for (const theme of [light, { ...light, ...dark }] as Record<string, string>[]) {
      for (const on of grounds) {
        for (const ink of [words.slate?.['600'], words['on-surface']?.variant]) {
          expect(contrast(theme[name(on)], theme[name(ink)])).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('keeps words on orange grounds dark in both themes', () => {
    expect(dark).not.toHaveProperty(name(words['on-primary']?.container));
    expect(onOrange).toHaveProperty(name(words.brand?.ink), '9 38 52');
  });

  it('draws the edge of a field clearly on dark grounds', () => {
    const edges = Object.values(field);
    expect(edges.length).toBeGreaterThan(0);
    for (const on of [String(ground.white), ground.surface?.DEFAULT]) {
      for (const edge of edges) expect(contrast(edge, dark[name(on)])).toBeGreaterThanOrEqual(3);
    }
  });
});

it('leaves the colour of example text in boxes to the one readable style', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  expect(css).toMatch(/input::placeholder,\s+textarea::placeholder \{\s+color: var\(--color-text-secondary\)/);

  const files = ['src', '../../packages/ui/src'].flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
      .map((file) => `${folder}/${file}`),
  );
  const paler = files.filter((file) =>
    /placeholder:text-slate-[1-5]00/.test(readFileSync(file, 'utf8')),
  );
  expect(paler).toEqual([]);
});
