#!/usr/bin/env bash
# Checks supabase/migrations/20261227210000_onus_send_songs_and_tags.sql and its undo on a throwaway local PostgreSQL 16
# cluster, never the live database.
#   bash scripts/new-send-songs-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-send-songs-pg.XXXXXX)"
PORT="${PG_PORT:-55471}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIG=20261227210000_onus_send_songs_and_tags.sql
cp "$ROOT/supabase/migrations/$MIG" "$ROOT"/supabase/tests/send_songs_and_tags_{stub,test,undo}.sql "$DIR/"
chmod a+r "$DIR"/*.sql
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname !~ '^(citext|regexp|split|strpos|translate|replace|texticlike|texticregex|texticnlike|texticnregex)'
  union all select table_name || column_name || data_type from information_schema.columns where table_schema = 'public'
  union all select conrelid::regclass::text || conname || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace
  union all select tablename || policyname || coalesce(qual, '') from pg_policies union all select indexdef from pg_indexes where schemaname = 'public'
  union all select tgname from pg_trigger where not tgisinternal) q"
"${PSQL[@]}" -f "$DIR/send_songs_and_tags_stub.sql"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/$MIG" 2>&1 | grep -v skipping || true; done
"${PSQL[@]}" -o /dev/null -f "$DIR/send_songs_and_tags_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/send_songs_and_tags_undo.sql" 2>&1 | grep -v skipping || true; done
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back, and can run twice' || { echo 'the undo left something'; exit 1; }
echo 'send songs and tags: database checks passed'
