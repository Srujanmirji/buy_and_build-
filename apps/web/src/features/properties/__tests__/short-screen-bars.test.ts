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
