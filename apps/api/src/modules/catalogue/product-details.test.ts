import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDescription, parseFeatures, parseHsnCode, parseImages, parseSpecs } from './product-details.js';

test('specifications keep their order, tidy spacing, and drop a completely blank row', () => {
  assert.deepEqual(
    parseSpecs([
      { label: ' Grade ', value: 'OPC  53' },
      { label: '', value: '' },
      { label: 'Weight', value: '50 kg' },
    ]),
    [
      { label: 'Grade', value: 'OPC 53' },
      { label: 'Weight', value: '50 kg' },
    ],
  );
});

test('a half-filled specification is refused, naming the label', () => {
  assert.throws(() => parseSpecs([{ label: 'Grade', value: ' ' }]), { code: 'INCOMPLETE_SPEC', message: /"Grade" has no value/ });
  assert.throws(() => parseSpecs([{ label: '', value: '50 kg' }]), { code: 'INCOMPLETE_SPEC' });
});

test('specifications have limits: a list, 30 rows, unique labels, short text', () => {
  assert.throws(() => parseSpecs('Grade: OPC 53'), { code: 'INVALID_SPECS' });
  assert.throws(
    () => parseSpecs(Array.from({ length: 31 }, (_, i) => ({ label: `L${i}`, value: 'v' }))),
    { code: 'TOO_MANY_SPECS' },
  );
  assert.throws(
    () => parseSpecs([{ label: 'Grade', value: 'a' }, { label: 'grade', value: 'b' }]),
    { code: 'DUPLICATE_SPEC' },
  );
  assert.throws(() => parseSpecs([{ label: 'x'.repeat(61), value: 'v' }]), { code: 'SPEC_TOO_LONG' });
  assert.throws(() => parseSpecs([{ label: 'Grade', value: 'v'.repeat(201) }]), { code: 'SPEC_TOO_LONG' });
});

test('a description keeps its paragraphs and has a limit', () => {
  assert.equal(parseDescription('  First line.  \r\n\r\nSecond.  '), 'First line.\n\nSecond.');
  assert.throws(() => parseDescription(`Long gap${' '.repeat(100_000)}.`), { code: 'DESCRIPTION_TOO_LONG' });
  assert.equal(parseDescription(''), '');
  assert.throws(() => parseDescription('x'.repeat(2001)), { code: 'DESCRIPTION_TOO_LONG' });
  assert.throws(() => parseDescription(42), { code: 'INVALID_DESCRIPTION' });
});

test('an HSN code is 4 to 8 digits; empty or null clears it', () => {
  assert.equal(parseHsnCode('2523'), '2523');
  assert.equal(parseHsnCode('7214 2090'), '72142090');
  assert.equal(parseHsnCode(''), null);
  assert.equal(parseHsnCode(null), null);
  assert.throws(() => parseHsnCode('252'), { code: 'INVALID_HSN_CODE' });
  assert.throws(() => parseHsnCode('HSN2523'), { code: 'INVALID_HSN_CODE' });
});

test('key features keep their order, drop blank lines, and have limits', () => {
  assert.deepEqual(parseFeatures([' Quick  setting ', '', 'Low heat of hydration']), [
    'Quick setting',
    'Low heat of hydration',
  ]);
  assert.throws(() => parseFeatures('Quick setting'), { code: 'INVALID_FEATURES' });
  assert.throws(() => parseFeatures(['x'.repeat(121)]), { code: 'FEATURE_TOO_LONG' });
  assert.throws(() => parseFeatures(Array.from({ length: 11 }, (_, i) => `Feature ${i}`)), {
    code: 'TOO_MANY_FEATURES',
  });
  assert.throws(() => parseFeatures(['Quick setting', 'quick setting']), { code: 'DUPLICATE_FEATURE' });
});

test('more photos are https addresses, once each, up to eight', () => {
  assert.deepEqual(parseImages([' https://cdn.example.com/a.jpg ', '', 'https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg']), [
    'https://cdn.example.com/a.jpg',
    'https://cdn.example.com/b.jpg',
  ]);
  assert.throws(() => parseImages(['http://cdn.example.com/a.jpg']), { code: 'INVALID_IMAGE_URL' });
  assert.throws(() => parseImages(['/a.jpg']), { code: 'INVALID_IMAGE_URL' });
  assert.throws(() => parseImages('https://cdn.example.com/a.jpg'), { code: 'INVALID_IMAGES' });
  assert.throws(() => parseImages(Array.from({ length: 9 }, (_, i) => `https://cdn.example.com/${i}.jpg`)), {
    code: 'TOO_MANY_IMAGES',
  });
});
