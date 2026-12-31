#!/usr/bin/env bash
# Checks "Seen" and its undo on a throwaway local PostgreSQL 16
# cluster, never the live database.
#   bash scripts/seen-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-seen-pg.XXXXXX)"
PORT="${PG_PORT:-55484}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIGS=(20261227220000_onus_feed_and_reposts.sql 20261227230000_onus_shared_playlists.sql 20261228000000_onus_group_messages.sql 20261228010000_onus_phone_alerts.sql 20261228220000_onus_whats_waiting.sql)
CHAT=(20261221090000_onus_chat_bridge.sql 20261225040000_onus_chat_live.sql)
ACTIONS=20261230230000_onus_message_actions.sql
MINE=20261231060000_onus_seen.sql
TOGETHER="$ROOT/supabase/migrations/20261227080000_onus_together.sql"
for m in 20261227210000_onus_send_songs_and_tags.sql "${MIGS[@]}" "${CHAT[@]}" "$ACTIONS" "$MINE"; do cp "$ROOT/supabase/migrations/$m" "$DIR/"; done
cp "$ROOT"/supabase/tests/{send_songs_and_tags_stub,social_more_stub,message_actions_stub,seen_test,seen_undo}.sql "$DIR/"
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
for m in "${MIGS[@]}"; do "${PSQL[@]}" -1 -f "$DIR/$m" 2>&1 -o /dev/null | grep -v skipping || true; done
"${PSQL[@]}" -f "$DIR/message_actions_stub.sql"
for m in "${CHAT[@]}"; do "${PSQL[@]}" -1 -f "$DIR/$m" 2>&1 -o /dev/null | grep -v skipping || true; done
# As the admin console file adds them.
"${PSQL[@]}" -c "alter table public.chat_reports add column status text not null default 'open', add column reviewed_by uuid, add column reviewed_at timestamptz, add column resolution text"
# The party messages and their functions, word for word from the listening party file.
{ echo 'set check_function_bodies = off;'; sed -n '/^create table if not exists public.party_messages/,/^);/p' "$TOGETHER"
  for f in together_words party_say party_hush party_look together_report; do sed -n "/^create or replace function public.$f(/,/^end \$\$;\|^\$\$;/p" "$TOGETHER"; done; } | "${PSQL[@]}" -f -
# As it is live.
"${PSQL[@]}" -c "create or replace function public.mark_read(p_other uuid) returns void language sql security definer set search_path = 'public' as \$function\$
  update messages set read_at = now() where recipient_id = auth.uid() and sender_id = p_other and read_at is null;
\$function\$"
"${PSQL[@]}" -1 -o /dev/null -f "$DIR/$ACTIONS"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -o /dev/null -f "$DIR/$MINE"; done
"${PSQL[@]}" -o /dev/null -f "$DIR/seen_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/seen_undo.sql" 2>&1 -o /dev/null | grep -v skipping || true; done
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back, and can run twice' || { echo 'the undo left something'; "${PSQL[@]}" -Atc "$LIST" | sort > /tmp/seen-after.txt; exit 1; }
echo 'seen: database checks passed'
