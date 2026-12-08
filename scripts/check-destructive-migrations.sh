#!/usr/bin/env bash
# Fails when a migration added since BASE drops, renames, retypes or deletes
# data without saying so. Railway applies migrations before the new code takes
# traffic, while the old code is still serving (docs/engineering/migrations.md),
# so these break the running version or lose data unless done on purpose.
# A deliberate one carries a line `-- destructive-ok: <backup run URL or file>`.
set -euo pipefail

BASE="${1:?usage: check-destructive-migrations.sh <base-ref>}"
PATTERN='drop[[:space:]]+(table|column|schema|type)|rename[[:space:]]+(to|column)|alter[[:space:]]+column[^;]*[[:space:]]type[[:space:]]|set[[:space:]]+not[[:space:]]+null|truncate|delete[[:space:]]+from'

failed=0
while IFS= read -r file; do
  [ -n "$file" ] || continue
  hits=$(grep -inE "$PATTERN" "$file" | grep -v '^[0-9]*:[[:space:]]*--' || true)
  if [ -n "$hits" ] && ! grep -qiE '^--[[:space:]]*destructive-ok:[[:space:]]*[^[:space:]]' "$file"; then
    echo "::error file=$file::Destructive migration without a '-- destructive-ok: <backup>' line"
    echo "$hits"
    failed=1
  fi
done < <(git diff --name-only --diff-filter=A "$BASE"...HEAD -- 'apps/api/db/migrations/*.sql')

exit "$failed"
