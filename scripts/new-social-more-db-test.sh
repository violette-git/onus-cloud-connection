#!/usr/bin/env bash
# Checks the four social files of Dec 27 2026 (feed and reposts, shared playlists, group messages, phone alerts) and their undos on a throwaway local PostgreSQL 16
# cluster, never the live database.
#   bash scripts/new-social-more-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-social-more-pg.XXXXXX)"
PORT="${PG_PORT:-55472}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIGS=(20261227220000_onus_feed_and_reposts.sql 20261227230000_onus_shared_playlists.sql 20261228000000_onus_group_messages.sql 20261228010000_onus_phone_alerts.sql)
for m in 20261227210000_onus_send_songs_and_tags.sql "${MIGS[@]}"; do cp "$ROOT/supabase/migrations/$m" "$DIR/"; done
cp "$ROOT"/supabase/tests/{send_songs_and_tags_stub,social_more_stub,social_more_test,phone_alerts_undo,group_messages_undo,shared_playlists_undo,feed_and_reposts_undo}.sql "$DIR/"
chmod a+r "$DIR"/*.sql
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname !~ '^(citext|regexp|split|strpos|translate|replace|texticlike|texticregex|texticnlike|texticnregex)'
  union all select table_name || column_name || data_type from information_schema.columns where table_schema = 'public'
  union all select conrelid::regclass::text || conname || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace
  union all select tablename || policyname || coalesce(qual, '') from pg_policies union all select indexdef from pg_indexes where schemaname = 'public'
  union all select tgname from pg_trigger where not tgisinternal) q"
LIST="$(printf '%s' "$SNAP" | sed "s/md5(string_agg(x, '|' order by x))/x/")"
"${PSQL[@]}" -f "$DIR/send_songs_and_tags_stub.sql"
"${PSQL[@]}" -1 -f "$DIR/20261227210000_onus_send_songs_and_tags.sql"
"${PSQL[@]}" -f "$DIR/social_more_stub.sql"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do for m in "${MIGS[@]}"; do "${PSQL[@]}" -1 -f "$DIR/$m" 2>&1 -o /dev/null | grep -v skipping || true; done; done
"${PSQL[@]}" -o /dev/null -f "$DIR/social_more_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
for _ in 1 2; do for u in phone_alerts group_messages shared_playlists feed_and_reposts; do "${PSQL[@]}" -1 -f "$DIR/${u}_undo.sql" 2>&1 -o /dev/null | grep -v skipping || true; done; done
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undos put everything back, and can run twice' || { echo 'the undos left something'; "${PSQL[@]}" -Atc "$LIST" | sort > /tmp/social-more-after.txt; exit 1; }
echo 'feed, reposts, shared playlists, group messages and phone alerts: database checks passed'
