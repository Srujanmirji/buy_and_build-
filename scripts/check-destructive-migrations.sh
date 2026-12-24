#!/usr/bin/env bash
# Fails when a migration added since BASE could hurt the version already running
# without saying so. Railway applies migrations before the new code takes
# traffic, while the old code is still serving, and a rollback keeps the new
# schema (docs/engineering/migrations.md). So a migration that drops, renames,
# retypes, tightens, rewrites or deletes carries both of these lines:
#   -- destructive-ok: <backup run URL or file, or that it deletes and rewrites nothing>
#   -- rollback-ok: <what the previous version does with the new rows>
set -euo pipefail

BASE="${1:?usage: check-destructive-migrations.sh <base-ref>}"
PATTERN='drop[[:space:]]+(table|column|schema|type|constraint|index|default|trigger)|rename[[:space:]]+(to|column)|alter[[:space:]]+column[^;]*[[:space:]]type[[:space:]]|set[[:space:]]+not[[:space:]]+null|truncate|delete[[:space:]]+from'
# UPDATE only where a statement can start, so ON UPDATE, DO UPDATE and BEFORE
# UPDATE are left alone.
PATTERN="$PATTERN"'|(^|;|\))[[:space:]]*update[[:space:]]'

# A new rule on a table that is already there: the old code's next write may break
# it. The word is looked for after the constraint's name, never in it.
RULE='add[[:space:]]+(constraint[[:space:]]+("[^"]+"|[^[:space:]]+)[[:space:]]+)?(check|unique|exclude|primary)[[:space:](]'
RULE="$RULE"'|create[[:space:]]+unique[[:space:]]+index'

# Lines on stdin that touch no table which migration $1 creates: nothing already
# running writes to a new table.
not_on_new_tables() {
  local created
  created=$(sed -nE 's/^[[:space:]]*create[[:space:]]+table[[:space:]]+(if[[:space:]]+not[[:space:]]+exists[[:space:]]+)?([^[:space:](]+).*/ON \2 \
TABLE \2 /Ip' "$1")
  if [ -n "$created" ]; then grep -viF -e "$created" || true; else cat; fi
}

# A migration line that says `-- <name>: <something>`.
has_note() { grep -qiE "^--[[:space:]]*$1:[[:space:]]*[^[:space:]]" "$2"; }

# On its own line, so that a git that fails stops the check instead of passing it.
files=$(git diff --name-only --diff-filter=A "$BASE"...HEAD -- 'apps/api/db/migrations/*.sql')

failed=0
while IFS= read -r file; do
  [ -n "$file" ] || continue
  hits=$({
    grep -inE "$PATTERN" "$file" || true
    grep -inE "$RULE" "$file" | not_on_new_tables "$file" || true
    # A NOT NULL column without a default breaks the old code's inserts.
    grep -inE 'add[[:space:]]+column.*not[[:space:]]+null' "$file" | grep -viE '[[:space:]](default|generated)[[:space:]]' || true
  } | sort -nu | grep -v '^[0-9]*:[[:space:]]*--' || true)
  [ -n "$hits" ] || continue
  if ! has_note destructive-ok "$file" || ! has_note rollback-ok "$file"; then
    echo "::error file=$file::Unsafe migration without both '-- destructive-ok: <backup>' and '-- rollback-ok: <reason>' lines"
    echo "$hits"
    failed=1
  fi
done <<< "$files"

exit "$failed"
