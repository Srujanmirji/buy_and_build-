import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { designScale, scaleType, wholePixels } from './designWidth.ts';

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

/** What Android does with a text's bottom padding: C++ floats, then floor. */
const androidPadding = (size: number, ratio: number) =>
  Math.floor(Math.fround(Math.fround(size) * Math.fround(ratio)));

test('the room under a heading is whole pixels on any screen, or Android draws no tails on g and y', () => {
  assert.equal(androidPadding(5, 2.75), 13, 'a Redmi: 13.75 pixels of height, 13 of padding');
  for (const ratio of [1, 1.5, 2, 2.55, 2.625, 2.75, 2.8125, 3, 3.5, 3.75, 4]) {
    for (const size of [3, 4, 5, 6, 8]) {
      const pixels = Math.ceil(size * ratio - 0.001);
      const room = wholePixels(size, ratio);
      assert.equal(androidPadding(room, ratio), pixels, `${size} at ${ratio}`);
      // Yoga rounds the height up unless it is within 0.0001 of a whole pixel.
      assert.ok(Math.abs(room * ratio - pixels) < 0.0001, `${size} at ${ratio}`);
    }
  }
});

test('a heading takes back exactly the room it was given', () => {
  const type = { title: { fontSize: 34, lineHeight: 38, paddingBottom: 5, marginBottom: -5 } };
  const { title } = scaleType(type, 0.939, 2.75);
  assert.equal(title.paddingBottom, wholePixels(5, 2.75));
  assert.equal(title.marginBottom, -title.paddingBottom);
});

test('the Android build does not hide the last word of a label', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
  assert.ok(expo.plugins.includes('./plugins/whole-words.js'));
  const { wholeWords } = createRequire(import.meta.url)('../../plugins/whole-words.js');
  const made = wholeWords(wholeWords({ resources: { style: [{ $: { name: 'AppTheme', parent: 'Theme' }, item: [] }] } }));
  const items = Object.fromEntries(
    made.resources.style.map((style: { $: { name: string }; item: { $: { name: string }; _: string }[] }) => [
      style.$.name,
      style.item.map((item) => `${item.$.name}=${item._}`),
    ]),
  );
  assert.deepEqual(items, {
    AppTheme: ['android:textViewStyle=@style/AppTextView'],
    AppTextView: ['android:useBoundsForWidth=false'],
  });
});
