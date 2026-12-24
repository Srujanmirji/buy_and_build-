#!/usr/bin/env bash
# The API tests, run from apps/api. Arguments go to the test runner, such as
# --test-shard=1/3.
#
# Node's V8 sometimes frees a Wasm import wrapper twice when it collects the
# code of a closed PGlite (nodejs/node#66366, fixed in V8; kept as a precaution on 26.15.1).
# The process then dies in a random test file, with "Check failed:
# jit_page.has_value()" here or "end > addr" on a Mac. --no-wasm-code-gc stops V8
# collecting Wasm code, which is that crash's only path; memory and run time are
# unchanged. Should it still happen, run once more, but only when that message
# is why it failed: any other failure fails straight away.
set -euo pipefail

LOG="${RUNNER_TEMP:-/tmp}/backend-tests.log"

run() {
  pnpm exec tsx --no-wasm-code-gc --test "$@" 'src/**/*.test.ts' 2>&1 | tee "$LOG"
}

if ! run "$@"; then
  grep -q 'jit_page.has_value' "$LOG" || exit 1
  echo "::warning title=V8 crash on the runner::Node died with jit_page.has_value; running the tests once more"
  run "$@"
fi
