#!/usr/bin/env bash
# Loads a backup into an empty throwaway database and checks what came back.
# PSQL is the command that reaches that database (see restore-drill.yml).
#
# The repository is public, so its logs are too. Only counts are printed, and a
# failure shows only its SQLSTATE code, never the row that caused it.
set -euo pipefail

FILE="$1"
MIN_TABLES=75 # 81 on 23 Dec 2026; fewer means part of the dump is missing.
read -ra PSQL_CMD <<<"$PSQL"
run() { "${PSQL_CMD[@]}" -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -v SHOW_CONTEXT=never "$@"; }
ask() { run -At -c "$1"; }

TABLES_IN="from information_schema.tables where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema')"

# On its own line, so a database that does not answer stops the script here.
BEFORE=$(ask "select count(*) $TABLES_IN")
if [ "$BEFORE" != 0 ]; then
  echo "This database already has tables. The drill only loads into an empty one." >&2
  exit 1
fi

START=$(date +%s)
gunzip -c "$FILE" | run >/dev/null
SECONDS_TAKEN=$(($(date +%s) - START))

TABLES=$(ask "select count(*) $TABLES_IN")
ROWS=$(ask "select sum((xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint) $TABLES_IN")
echo "Loaded in $SECONDS_TAKEN seconds: $TABLES tables, $ROWS rows."

test "$TABLES" -ge "$MIN_TABLES" || { echo "Expected at least $MIN_TABLES tables." >&2; exit 1; }
for TABLE in identity.users catalogue.skus drizzle.__drizzle_migrations; do
  FOUND=$(ask "select exists (select 1 from $TABLE)")
  test "$FOUND" = t || { echo "$TABLE came back empty." >&2; exit 1; }
done
echo "Accounts, products and migrations are all there."

if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "Add this line to the drill table in docs/engineering/runbooks/restore.md:"
    echo
    echo "| $(date -u +%Y-%m-%d) | ${GITHUB_ACTOR:-} | $(basename "$FILE") | $TABLES tables, $ROWS rows | load took $SECONDS_TAKEN s |"
  } >>"$GITHUB_STEP_SUMMARY"
fi
