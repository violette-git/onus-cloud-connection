#!/usr/bin/env bash
# Checks the account deletion migration on a throwaway local PostgreSQL 16 cluster (never the live database):
# applies supabase/tests/account_delete_stub.sql and the migration (twice, it must be safe to rerun), then runs
# scripts/account-delete-rollback-test.sql, the same file the live rolled-back test uses.
#   bash scripts/account-delete-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-acctdel-pg.XXXXXX)"
PORT="${PG_PORT:-55441}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
cp "$ROOT/supabase/tests/account_delete_stub.sql" "$ROOT/supabase/migrations/20261222052000_onus_account_delete.sql" "$ROOT/scripts/account-delete-rollback-test.sql" "$DIR/"
chmod a+r "$DIR"/*.sql
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$DIR/account_delete_stub.sql" >/dev/null
"${PSQL[@]}" -f "$DIR/20261222052000_onus_account_delete.sql" >/dev/null 2>&1
"${PSQL[@]}" -f "$DIR/20261222052000_onus_account_delete.sql" >/dev/null 2>&1
OUT="$("${PSQL[@]}" -c "begin;" -f "$DIR/account-delete-rollback-test.sql" 2>&1 || true)"
RESULT="$(printf '%s\n' "$OUT" | grep -o 'RESULT:.*' | head -1 || true)"
echo "$RESULT"
[ -n "$RESULT" ] || { echo "no RESULT line:"; echo "$OUT"; exit 1; }
fail=0
case "$RESULT" in *FAIL*) fail=1 ;; esac
for want in 'profiles made=2' 'ok wrong handle' 'ok leftovers hidden' 'keys=3 all3=t' 'purged=3' 'auth user A left=0' 'rows left for A=0 ;' \
  'reactions on A song left=0' 'B comment on A song left=0' 'takes in A room left=0' 'leftover file rows=0' 'B songs=1' 'B profile=1' 'ok owner refused' 'ok signed out'; do
  case "$RESULT" in *"$want"*) ;; *) echo "missing: $want"; fail=1 ;; esac
done
# Nothing from the test was kept.
LEFT="$("${PSQL[@]}" -tAc "select count(*) from auth.users")"
[ "$LEFT" = "0" ] || { echo "test users were kept: $LEFT"; fail=1; }
[ "$fail" = 0 ] && echo "account delete db test: ok" || { echo "account delete db test: FAILED"; exit 1; }
