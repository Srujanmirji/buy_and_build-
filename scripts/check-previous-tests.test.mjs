import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { brokenTests, problems, runTests } from './check-previous-tests.mjs';

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

/** The failures of a throwaway test file, run by the real test runner. */
function failuresOf(source) {
  const root = mkdtempSync(join(tmpdir(), 'previous-tests-'));
  roots.push(root);
  writeFileSync(join(root, 'x.test.mjs'), `import test from 'node:test';\n${source}`);
  // Node refuses to run tests inside a test run it is told about.
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  return runTests(process.execPath, ['--test'], ['x.test.mjs'], {
    cwd: root,
    env,
    stdio: 'ignore',
  });
}

test('a note names one test, read from a comment line of its own', () => {
  assert.deepEqual(
    brokenTests('-- previous-test-breaks: a (b) c  \nSELECT 1;\n-- previous-test-breaks: second\n'),
    ['a (b) c', 'second'],
  );
  assert.deepEqual(
    brokenTests('-- previous-test-breaks:   \nSELECT 1; -- previous-test-breaks: x'),
    [],
  );
});

test('every failing test is reported by its own name, and its parents are not', () => {
  const failed = failuresOf(`
    const fail = () => { throw new Error('no'); };
    test('a (b) c', fail);
    test('passes', () => {});
    test('parent', async (t) => { await t.test('child', fail); });
  `);
  assert.deepEqual(failed, ['a (b) c', 'child']);
});

test('a test file that dies is a failure', () => {
  assert.deepEqual(failuresOf(`test('passes', () => {}); throw new Error('load');`), [
    'x.test.mjs',
  ]);
});

test('a run that never got as far as its tests is an error, not a pass', () => {
  assert.throws(
    () => runTests(process.execPath, ['-e', 'process.exit(1)', '--'], [], { stdio: 'ignore' }),
    /did not finish/,
  );
});

test('a run cut off part way is an error, even when all it reported was a failure', () => {
  const cutOff = `
    const list = process.argv.findLast((arg) => arg.startsWith('--test-reporter-destination='));
    require('node:fs').writeFileSync(list.split('=')[1], '{"failed":"known"}\\n');
    process.kill(process.pid, 'SIGKILL');`;
  assert.throws(
    () => runTests(process.execPath, ['-e', cutOff, '--'], [], { stdio: 'ignore' }),
    /did not finish/,
  );
});

test('exactly the named tests may fail', () => {
  assert.deepEqual(problems(['a (b) c'], ['a (b) c']), []);
  assert.deepEqual(problems([], []), []);
});

test('a short note excuses nothing but a test of exactly that name', () => {
  assert.deepEqual(problems(['a request is refused'], ['a']), [
    'Failed on the new schema: a request is refused',
    'Named by a migration, but no failing test has this name: a',
  ]);
});

test('one note excuses one test, not two of the same name', () => {
  assert.deepEqual(problems(['same', 'same'], ['same']), ['Failed on the new schema: same']);
});

test('a note for a test that passes is refused', () => {
  assert.deepEqual(problems([], ['fine']), [
    'Named by a migration, but no failing test has this name: fine',
  ]);
});
