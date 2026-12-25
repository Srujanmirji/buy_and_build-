import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

/**
 * An object written inside `value={…}` is new on every draw. In the iPhone's screen
 * layout that made each screen setting its own header draw forever and crash.
 */
test('no context provider is given an object made while drawing', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx'));
  const inline = files.filter((file) => /Provider\s+value=\{\s*[{[]/.test(readFileSync(join(SRC, file), 'utf8')));
  assert.ok(files.length > 100);
  assert.deepEqual(inline, []);
});
