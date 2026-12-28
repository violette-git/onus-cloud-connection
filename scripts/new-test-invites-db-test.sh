#!/usr/bin/env bash
# Checks the invites to the Android test (who may ask, private emails, the links) and their undo on a throwaway local PostgreSQL 16
# cluster, never the live database.
#   bash scripts/new-test-invites-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-invites-pg.XXXXXX)"
PORT="${PG_PORT:-55483}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIGS=(20261227220000_onus_feed_and_reposts.sql 20261227230000_onus_shared_playlists.sql 20261228000000_onus_group_messages.sql)
MINE=20261228230000_onus_test_invites.sql
for m in 20261227210000_onus_send_songs_and_tags.sql "${MIGS[@]}" "$MINE"; do cp "$ROOT/supabase/migrations/$m" "$DIR/"; done
cp "$ROOT"/supabase/tests/{send_songs_and_tags_stub,social_more_stub,test_invites_test,test_invites_undo}.sql "$DIR/"
chmod a+r "$DIR"/*.sql
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname !~ '^(citext|regexp|split|strpos|translate|replace|texticlike|texticregex|texticnlike|texticnregex)'
  union all select table_name || column_name || data_type from information_schema.columns where table_schema = 'public'
  union all select conrelid::regclass::text || conname || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace and conname <> 'notifications_kind_check'
  union all select tablename || policyname || coalesce(qual, '') from pg_policies union all select indexdef from pg_indexes where schemaname = 'public'
  union all select tgname from pg_trigger where not tgisinternal) q"
LIST="$(printf '%s' "$SNAP" | sed "s/md5(string_agg(x, '|' order by x))/x/")"
"${PSQL[@]}" -f "$DIR/send_songs_and_tags_stub.sql"
"${PSQL[@]}" -1 -f "$DIR/20261227210000_onus_send_songs_and_tags.sql"
"${PSQL[@]}" -f "$DIR/social_more_stub.sql"
for m in "${MIGS[@]}"; do "${PSQL[@]}" -1 -f "$DIR/$m" 2>&1 -o /dev/null | grep -v skipping || true; done
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -o /dev/null -f "$DIR/$MINE"; done
"${PSQL[@]}" -o /dev/null -f "$DIR/test_invites_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/test_invites_undo.sql" 2>&1 -o /dev/null | grep -v skipping || true; done
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back, and can run twice' || { echo 'the undo left something'; "${PSQL[@]}" -Atc "$LIST" | sort > /tmp/invites-after.txt; exit 1; }
echo 'invites to the test: database checks passed'
