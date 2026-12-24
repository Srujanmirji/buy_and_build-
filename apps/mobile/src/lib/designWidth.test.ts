import assert from 'node:assert/strict';
import test from 'node:test';
import { designScale, scaleType } from './designWidth.ts';

test('text is as drawn at 412 and wider, smaller on a narrow phone, never under 90%', () => {
  assert.equal(designScale(412), 1);
  assert.equal(designScale(600), 1);
  assert.equal(designScale(392.7).toFixed(3), '0.939');
  assert.equal(designScale(320), 0.9);
});

test('a style shrinks as a whole, and small print stops at 12', () => {
  const type = {
    title: { fontFamily: 'M', fontSize: 28, lineHeight: 34, letterSpacing: -0.7 },
    caption: { fontFamily: 'I', fontSize: 13, lineHeight: 18 },
  };
  const { title, caption } = scaleType(type, 0.9);
  assert.equal(title.fontSize.toFixed(1), '25.2');
  assert.equal(title.lineHeight.toFixed(1), '30.6');
  assert.equal(title.letterSpacing.toFixed(2), '-0.63');
  assert.equal(title.fontFamily, 'M');
  assert.equal(caption.fontSize, 12);
  assert.deepEqual(scaleType(type, 1), type);
});
