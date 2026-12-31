import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

// jsdom has no layout, so this checks the classes that give each control its height.
const read = (name: string) =>
  readFileSync(resolve(__dirname, '../components', `${name}.tsx`), 'utf8');

test.each([
  ['BrandsView', /className="[^"]*text-xs font-bold underline[^"]*"/g],
  ['DeliveryAreasView', /className="[^"]*hover:text-rose-700[^"]*"/g],
  ['ProductGroupsView', /Remove \$\{option\.skuCode\}`\}\s*className="[^"]*"/g],
  ['ProductsView', /className="[^"]*"\s*>\s*Edit\s*</g],
  [
    'UsersManager',
    /className=(?:"|\{`)[^"`]*(?:cursor-pointer bg-transparent|rounded-lg text-\[11px\])[^"`]*/g,
  ],
])('%s gives its table buttons a 44 px height', (name, controls) => {
  const found = read(name).match(controls) ?? [];
  expect(found.length).toBeGreaterThan(0);
  for (const control of found) expect(control).toContain('min-h-11');
});

test.each([
  'DeliveryAreasView',
  'PremiumSettingsView',
  'ProductsView',
  'RevenueSheetsView',
  'SellersView',
])('%s gives every button and link a 44 px height', (name) => {
  const found = read(name).match(/<(button|a)\b[\s\S]*?<\/\1>/g) ?? [];
  expect(found.length).toBeGreaterThan(0);
  for (const control of found) expect(control).toContain('min-h-11');
});
