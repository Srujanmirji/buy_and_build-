import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../', import.meta.url));

/** A pager we move ourselves jumps when the phone asks for less motion. */
test('no scroll to an index animates with Reduce Motion on', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.tsx'),
  );
  const always = files.filter((file) =>
    /scrollToIndex\([^)]*animated: true/.test(readFileSync(join(SRC, file), 'utf8')),
  );
  assert.ok(files.length > 100);
  assert.deepEqual(always, []);
});
