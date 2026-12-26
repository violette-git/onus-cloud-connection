#!/usr/bin/env bash
# Checks supabase/migrations/20261226220000_onus_bring_people_in.sql (founding badge, player for other sites, review
# swaps) and its undo on a throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/bring-people-in-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-people-pg.XXXXXX)"
PORT="${PG_PORT:-55461}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIG=20261226220000_onus_bring_people_in.sql
cp "$ROOT/supabase/migrations/$MIG" "$ROOT"/supabase/tests/bring_people_in_{stub,test,undo}.sql "$DIR/"
sed -n '/create or replace function public.admin_mod_data/,/^\$\$;/p' "$ROOT/supabase/migrations/20261221200000_onus_admin_console.sql" > "$DIR/mod.sql"
sed -n '/create or replace function public.admin_mod_resolve/,/^\(end \)\{0,1\}\$\$;/p' "$ROOT/supabase/migrations/20261221200000_onus_admin_console.sql" >> "$DIR/mod.sql"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/bring_people_in_stub.sql"
"${PSQL[@]}" -f "$DIR/mod.sql"
SNAP="select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef('public.admin_mod_data(text)'::regprocedure) x union all select pg_get_functiondef('public.admin_mod_resolve(text,uuid,text,text)'::regprocedure) union all select pg_get_viewdef('public.profile_badges'::regclass)
  union all select relname from pg_class where relnamespace = 'public'::regnamespace union all select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$DIR/$MIG" 2>&1 | grep -v 'does not exist, skipping' || true
"${PSQL[@]}" -1 -f "$DIR/$MIG" 2>&1 | grep -v -e 'already exists, skipping' -e 'does not exist' || true
"${PSQL[@]}" -o /dev/null -f "$DIR/bring_people_in_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -f "$DIR/bring_people_in_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'bring people in: database checks passed'
