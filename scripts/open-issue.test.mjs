import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';

const SCRIPT = fileURLToPath(new URL('./open-issue.sh', import.meta.url));

/** Runs the script against a stand-in `gh` that notes each call; `open` is the issue already open. */
function raise(t, { open = '', canAssign = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'open-issue-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const calls = join(dir, 'calls');
  writeFileSync(
    join(dir, 'gh'),
    `#!/bin/sh
echo "$*" >> "${calls}"
case "$2" in
  list) echo "${open}" ;;
  create) echo "https://github.com/o/r/issues/77" ;;
  edit) exit ${canAssign ? 0 : 1} ;;
esac
`,
  );
  chmodSync(join(dir, 'gh'), 0o755);
  const result = spawnSync(SCRIPT, ['The site is down', 'See the run.'], {
    encoding: 'utf8',
    env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r', ALERT_USER: 'someone' },
  });
  return { ...result, calls: readFileSync(calls, 'utf8').trim().split('\n') };
}

test('a new alarm opens an issue and assigns it, so a person is emailed', (t) => {
  const { status, calls } = raise(t);

  assert.equal(status, 0);
  assert.deepEqual(calls.slice(1), [
    'issue create --repo o/r --title The site is down --body See the run.',
    'issue edit 77 --repo o/r --add-assignee someone',
  ]);
});

test('a repeated alarm adds to the open issue and assigns that one', (t) => {
  const { status, calls } = raise(t, { open: '12' });

  assert.equal(status, 0);
  assert.deepEqual(calls.slice(1), [
    'issue comment 12 --repo o/r --body See the run.',
    'issue edit 12 --repo o/r --add-assignee someone',
  ]);
});

test('an alarm nobody can be assigned to is still raised, with a warning', (t) => {
  const { status, stdout, calls } = raise(t, { canAssign: false });

  assert.equal(status, 0);
  assert.ok(calls.some((call) => call.startsWith('issue create')));
  assert.match(stdout, /::warning::Could not assign issue 77/);
});

test('every workflow raises its alarm through the script, having checked it out', () => {
  const folder = new URL('../.github/workflows/', import.meta.url);
  const alarms = readdirSync(folder)
    .map((name) => ({ name, text: readFileSync(new URL(name, folder), 'utf8') }))
    .filter(({ text }) => text.includes('issues: write'));

  assert.equal(alarms.length, 5);
  for (const { name, text } of alarms) {
    assert.doesNotMatch(text, /gh issue create/, name);
    for (const { steps } of Object.values(load(text).jobs)) {
      const alarm = steps.findIndex((step) => step.run?.includes('scripts/open-issue.sh'));
      assert.ok(alarm > 0, name);
      assert.ok(steps[alarm].env.ALERT_USER, name);
      assert.ok(
        steps.slice(0, alarm).some((step) => step.uses?.startsWith('actions/checkout@')),
        name,
      );
    }
  }
});
