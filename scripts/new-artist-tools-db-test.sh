#!/usr/bin/env bash
# Checks supabase/migrations/20261227020000_onus_artist_tools.sql (albums, press kit, two versions, an artist's numbers)
# and its undo on a throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/new-artist-tools-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-tools-pg.XXXXXX)"
PORT="${PG_PORT:-55463}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
FIRST=20261226221000_onus_bring_people_in.sql
SECOND=20261226230000_onus_listener_extras.sql
MIG=20261227020000_onus_artist_tools.sql
cp "$ROOT/supabase/migrations/$FIRST" "$ROOT/supabase/migrations/$SECOND" "$ROOT/supabase/migrations/$MIG" "$ROOT/supabase/tests/bring_people_in_stub.sql" "$ROOT/supabase/tests/listener_extras_stub.sql" "$ROOT"/supabase/tests/artist_tools_{stub,test,undo}.sql "$DIR/"
sed -n '/create or replace function public.admin_mod_data/,/^\$\$;/p' "$ROOT/supabase/migrations/20261221200000_onus_admin_console.sql" > "$DIR/mod.sql"
sed -n '/create or replace function public.admin_mod_resolve/,/^\(end \)\{0,1\}\$\$;/p' "$ROOT/supabase/migrations/20261221200000_onus_admin_console.sql" >> "$DIR/mod.sql"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/bring_people_in_stub.sql"
"${PSQL[@]}" -f "$DIR/mod.sql"
"${PSQL[@]}" -1 -f "$DIR/$FIRST" 2>&1 | grep -v 'does not exist, skipping' || true
"${PSQL[@]}" -f "$DIR/listener_extras_stub.sql"
"${PSQL[@]}" -1 -f "$DIR/$SECOND" 2>&1 | grep -v "does not exist, skipping" || true
"${PSQL[@]}" -f "$DIR/artist_tools_stub.sql"
SNAP="select md5(string_agg(x, '|' order by x)) from (select relname::text x from pg_class where relnamespace = 'public'::regnamespace union all select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace
  union all select attname::text from pg_attribute where attrelid = 'public.playlists'::regclass and not attisdropped union all select conname::text from pg_constraint where conrelid = 'public.playlists'::regclass) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for i in 1 2; do "${PSQL[@]}" -1 -f "$DIR/$MIG" 2>&1 | grep -v 'skipping' || true; done
"${PSQL[@]}" -o /dev/null -f "$DIR/artist_tools_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -f "$DIR/artist_tools_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'artist tools: database checks passed'
