import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

test('the Android activity stays through a change of text size', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
  assert.ok(expo.plugins.includes('./plugins/text-size.js'));
  const { textSize } = createRequire(import.meta.url)('../../plugins/text-size.js');
  const main = {
    $: { 'android:name': '.MainActivity', 'android:configChanges': 'orientation|uiMode' },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      },
    ],
  };
  const made = textSize(
    textSize({ application: [{ $: { 'android:name': '.MainApplication' }, activity: [main] }] }),
  );
  assert.equal(
    made.application[0].activity[0].$['android:configChanges'],
    'orientation|uiMode|fontScale',
  );
});
