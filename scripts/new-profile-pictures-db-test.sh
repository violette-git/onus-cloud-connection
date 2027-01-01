#!/usr/bin/env bash
# Checks supabase/migrations/20261227021500_onus_profile_pictures.sql and its undo on a throwaway local PostgreSQL
# cluster, never the live database.
#   bash scripts/new-profile-pictures-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-pics-pg.XXXXXX)"
PORT="${PG_PORT:-55463}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIG=20261227021500_onus_profile_pictures.sql
"${PSQL[@]}" -f "$ROOT/supabase/tests/profile_pictures_stub.sql"
"${PSQL[@]}" -f "$ROOT/supabase/migrations/20261222052000_onus_account_delete.sql"
SNAP="select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(oid) x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname !~ 'citext|regexp|^split|^strpos|^translate|^replace|^text|^max|^min'
  union all select relname::text from pg_class where relnamespace = 'public'::regnamespace) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$ROOT/supabase/migrations/$MIG" 2>&1 | grep -v 'does not exist, skipping' || true
"${PSQL[@]}" -1 -f "$ROOT/supabase/migrations/$MIG" 2>&1 | grep -v 'already exists, skipping' || true
"${PSQL[@]}" -o /dev/null -f "$ROOT/supabase/tests/profile_pictures_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -f "$ROOT/supabase/tests/profile_pictures_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && [ "$("${PSQL[@]}" -Atc "select count(*) from public.profiles where avatar_url is not null or banner_url is not null")" = 0 ] \
  && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'profile pictures: database checks passed'
