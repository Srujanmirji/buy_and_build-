import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// jsdom has no layout, so the size each control asks for is read from the source.
it('gives the property filter rows 44px to tap', () => {
  const css = readFileSync('src/features/properties/properties.css', 'utf8');
  const rule = css.split('}').find((block) => /\.property-filter-option \{/.test(block));
  expect(rule).toContain('min-height: 44px');
});

it('gives "Reveal contact number" and the footer "Cookie settings" 44px to tap', () => {
  const card = readFileSync('src/shared/components/RevealContactCard.tsx', 'utf8');
  expect(card).toContain("'mt-3 min-h-11 ");
  const footer = readFileSync('src/app/layouts/Footer.tsx', 'utf8');
  expect(footer).toContain('-my-3 min-h-11 ');
});
