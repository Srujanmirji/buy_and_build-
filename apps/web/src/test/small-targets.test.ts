import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// jsdom has no layout, so the size each control asks for is read from the source.
it('gives the property filter rows 44px to tap', () => {
  const css = readFileSync('src/features/properties/properties.css', 'utf8');
  const rule = css.split('}').find((block) => /\.property-filter-option \{/.test(block));
  expect(rule).toContain('min-height: 44px');
});

it('gives the quantity box and Remove at checkout 44px to tap', () => {
  const page = readFileSync('src/features/materials/routes/CheckoutPage.tsx', 'utf8');
  expect(page).toContain('className="min-h-11 w-20 ');
  expect(page).toContain('className="min-h-11 min-w-11 text-xs font-bold text-error ');
});

it('gives "Reveal contact number" and the footer "Cookie settings" 44px to tap', () => {
  const card = readFileSync('src/shared/components/RevealContactCard.tsx', 'utf8');
  expect(card).toContain("'mt-3 min-h-11 ");
  const footer = readFileSync('src/app/layouts/Footer.tsx', 'utf8');
  expect(footer).toContain('-my-3 min-h-11 ');
});

it('gives the boxes of the contact form 44px to tap', () => {
  const page = readFileSync('src/features/legal/routes/ContactPage.tsx', 'utf8');
  expect(page).toMatch(/const inputClass =\s*'min-h-11 /);
});

// A flex item is as wide as its words unless told it may be narrower: a long place
// name then pushed the menu button past a 320px screen.
it('lets a long place name give way in the phone header, never below 44px', () => {
  const css = readFileSync('src/styles/marketplace.css', 'utf8');
  const rule = css.split('}').find((block) => /\.marketplace-mobile-header \.marketplace-location-button \{/.test(block));
  expect(rule).toContain('min-width: 2.75rem');
});
