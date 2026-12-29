import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('leaves a link on a property page the colour its own class sets', () => {
  const css = readFileSync('src/features/properties/properties.css', 'utf8');

  // Any class outranks this selector; `.property-marketplace a` outranks a class.
  expect(css).toMatch(/^:where\(\.property-marketplace\) a \{/m);
  expect(css).not.toMatch(/^\.property-marketplace a \{/m);
});
