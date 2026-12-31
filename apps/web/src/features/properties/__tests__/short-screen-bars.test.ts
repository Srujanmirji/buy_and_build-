import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// jsdom lays nothing out, so this holds the rules a short screen (400% zoom) relies on.
const shortScreenRules = (file: string, height: number) => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', file), 'utf8');
  const start = css.lastIndexOf(`@media (max-height: ${height}px)`);
  return start < 0 ? '' : css.slice(start);
};

test('on a short screen the property bars scroll with the page', () => {
  const rules = shortScreenRules('properties.css', 400);

  expect(rules).toMatch(
    /\.property-header,\s*\.property-sticky-nav,\s*\.property-search-toolbar \{\s*position: relative;/,
  );
  expect(rules).toMatch(/\.property-contact-bar \{\s*position: static;/);
  expect(shortScreenRules('post-property.css', 275)).toMatch(
    /\.property-post-actions \{\s*position: static;/,
  );
});

// Nor does it scroll: this holds the room left for each pinned bar when the keyboard moves.
test('what the keyboard reaches on the property pages stops clear of the pinned bars', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'properties.css'), 'utf8');

  expect(css).toMatch(/:is\(main, \.property-footer\) :is\(a, button[^{]*\{\s*scroll-margin-top: 96px;/);
  expect(css).toMatch(/main \.property-detail-shell :is\(a, button[^{]*\{\s*scroll-margin-top: var\(--property-section-offset\);/);
  // The tabs are a pinned bar themselves: moving along them must not move the page.
  expect(css).toMatch(/main \.property-sticky-nav a \{\s*scroll-margin-top: 0;/);
  expect(css).toMatch(/html:has\(\.property-detail-page\.has-contact-bar\) \{\s*scroll-padding-bottom: 96px;/);
});
