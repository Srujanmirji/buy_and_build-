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
  ['UsersManager', /className=\{`[^`]*px-3 py-1\.5 rounded-full[^`]*/g],
  ['SupportQueueView', /className=\{`[^`]*px-3 py-1\.5 rounded-full[^`]*/g],
  ['SupportQueueView', /className="[^"]*disabled:opacity-60[^"]*"/g],
  ['UsersManager', /aria-label="Search accounts"\s*className="[^"]*"/g],
  ['ProductsView', /className="[^"]*rounded-xl border border-outline-variant px-3 py-2 [^"]*"/g],
  // In the edit forms, tall on phones and tablets and compact from lg up.
  ['ProductsView', /className="[^"]*rounded-lg border border-outline px-2 py-1[^"]*"/g],
  ['AdForm', /'mt-1 block [^']*'/g],
  ['BulkProductsView', /className="[^"]*(?:block [^"]*w-full|w-48)[^"]*"/g],
  ['AddProductsSheet', /className="[^"]*block [^"]*w-full[^"]*"/g],
])('%s gives its controls a 44 px height', (name, controls) => {
  const found = read(name).match(controls) ?? [];
  expect(found.length).toBeGreaterThan(0);
  for (const control of found) expect(control).toContain('min-h-11');
});

// The section's `space-y-4` sets both margins of its children, and wins over a plain margin class.
test.each([
  ['BulkProductsView', 2],
  ['AddProductsSheet', 1],
])('%s keeps the space around its taller file pickers', (name, count) => {
  const pickers = read(name).match(/className="[^"]*block [^"]*w-full py-2\.5[^"]*"/g) ?? [];
  expect(pickers).toHaveLength(count);
  for (const picker of pickers) expect(picker).toContain('!mt-1.5 !-mb-2.5');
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
