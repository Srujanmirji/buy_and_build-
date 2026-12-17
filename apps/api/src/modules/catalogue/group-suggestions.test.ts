import assert from 'node:assert/strict';
import test from 'node:test';

import { type CatalogueProduct, suggestGroups } from './group-suggestions.js';

let next = 0;
const product = (name: string, extra: Partial<CatalogueProduct> = {}): CatalogueProduct => {
  next += 1;
  return {
    id: `id-${next}`,
    skuCode: `sku-${next}`,
    name,
    brand: 'jindal-panther',
    brandName: 'Jindal Panther',
    category: 'steel',
    unit: 'mt',
    specification: '',
    ...extra,
  };
};

test('sizes in the name make one product with a Diameter for steel, smallest first', () => {
  const [group, ...rest] = suggestGroups([product('Panther 16mm'), product('Panther 10mm'), product('Panther 12mm')]);

  assert.equal(rest.length, 0);
  assert.equal(group?.name, 'Panther');
  assert.deepEqual(group?.optionNames, ['Diameter']);
  assert.deepEqual(
    group?.options.map((option) => option.values.Diameter),
    ['10 mm', '12 mm', '16 mm'],
  );
});

test('a bare number at the end is read with the unit its specification gives, 1.25 before 1.5', () => {
  const pipe = (name: string, spec: string) =>
    product(name, { brand: 'ashirvad', brandName: 'Ashirvad', category: 'plumbing', unit: 'piece', specification: spec });

  const [group] = suggestGroups([pipe('CPVC 1.5', '1.5in'), pipe('CPVC 1.25', '1.25in'), pipe('CPVC 0.75', '0.75in')]);

  // The brand goes in front when the name does not say it.
  assert.equal(group?.name, 'Ashirvad CPVC');
  assert.deepEqual(
    group?.options.map((option) => option.values.Size),
    ['0.75 inch', '1.25 inch', '1.5 inch'],
  );
});

test('only what differs becomes an option; what is the same stays in the name', () => {
  const visa = { brand: 'visa-steel', brandName: 'Visa Steel' };
  const [group] = suggestGroups([product('Visa TMT Fe-500 Grade 8mm', visa), product('Visa TMT Fe-500 Grade 10mm', visa)]);

  assert.equal(group?.name, 'Visa TMT Fe-500 Grade');
  assert.deepEqual(group?.optionNames, ['Diameter']);
});

test('two things that differ make two options', () => {
  const [group] = suggestGroups([
    product('Beekay TMT Fe-500 8mm'),
    product('Beekay TMT Fe-550 8mm'),
    product('Beekay TMT Fe-500 10mm'),
  ]);

  assert.deepEqual(group?.optionNames, ['Grade', 'Diameter']);
  assert.equal(group?.options.length, 3);
});

test('stays out of anything unclear', () => {
  assert.deepEqual(
    suggestGroups([
      // A number with no unit anywhere: a model number, maybe.
      product('JSW NeoSteel 1'),
      product('JSW NeoSteel 2'),
      // One alone is not a product with options.
      product('Kamdhenu 12mm'),
      // Different brands never group.
      product('Tiscon 8mm', { brand: 'tata-tiscon' }),
      product('Tiscon 10mm', { brand: 'other' }),
      // The same size twice is two products, not two options.
      product('Shyam 12mm'),
      product('Shyam 12 mm'),
      // "18G" on binding wire is a gauge, not grams.
      product('Binding Wire 18G'),
      product('Binding Wire 20G'),
    ]),
    [],
  );
});
