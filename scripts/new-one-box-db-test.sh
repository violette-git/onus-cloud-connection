#!/usr/bin/env bash
# Checks supabase/migrations/20261227160000_onus_one_box.sql and its undo on a throwaway local PostgreSQL cluster,
# never the live database.
#   bash scripts/new-one-box-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-box-pg.XXXXXX)"
PORT="${PG_PORT:-55468}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIG="$ROOT/supabase/migrations/20261227160000_onus_one_box.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/one_box_stub.sql"
SNAP="select md5(string_agg(x, '|' order by x)) from (
  select oid::regprocedure::text || pg_get_functiondef(oid) || coalesce(proacl::text, '') x from pg_proc where pronamespace in ('public'::regnamespace, 'game_private'::regnamespace) and prokind = 'f' and prolang <> (select oid from pg_language where lanname = 'c') and proname !~ '^(regexp|split_part|strpos|translate|replace)'
  union all select tgrelid::regclass::text || tgname from pg_trigger where not tgisinternal
  union all select conrelid::regclass::text || conname || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace
  union all select table_name || column_name || data_type from information_schema.columns where table_schema = 'public'
  union all select indexdef from pg_indexes where schemaname = 'public'
  union all select description from pg_description where objoid = 'public.songs'::regclass) q"
# Everything that decides what plays, and the files themselves.
PLAYS="select md5(string_agg(x, '|' order by x)) from (
  select c.id || p.track_id x from public.radio_channels c, public.radio_channel_pool(c.id) p
  union all select 'pool ' || track_id from game_private.pool()
  union all select 'ready ' || s.id || coalesce(public.radio_ready_track(s.id)::text, '-') || public.song_radio_ready(s.id) || coalesce(public.embed_song(s.id)::text, '-') || coalesce(public.version_file(s.id)::text, '-') || coalesce(public.radio_song_json(s.id)::text, '-') from public.songs s
  union all select 'car ' || z || public.car_songs(z, a, 200)::text from (values ('new', null), ('search', 'demo'), ('creator', 'demo_1')) v(z, a)
  union all select 'track ' || (to_jsonb(t) - 'held_reason')::text from public.radio_tracks t
  union all select 'song ' || to_jsonb(s)::text from public.songs s) q"
COUNT="select count(*) from public.radio_channel_pool('onus')"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"; PLAYED="$("${PSQL[@]}" -Atc "$PLAYS")"; N="$("${PSQL[@]}" -Atc "$COUNT")"
[ "$N" -gt 10 ] || { echo "the demo pool is too small to prove anything ($N)"; exit 1; }
for _ in 1 2; do "${PSQL[@]}" -1 -f "$MIG" 2>&1 | grep -v skipping || true; done
[ "$PLAYED" = "$("${PSQL[@]}" -Atc "$PLAYS")" ] && [ "$("${PSQL[@]}" -Atc "select count(*) from public.radio_tracks where held_reason is not null")" = 0 ] \
  && echo "  ok: songs, files and every list of what plays are the same before and after ($N on the main channel)" || { echo 'the migration changed what plays'; exit 1; }
"${PSQL[@]}" -o /dev/null -f "$ROOT/supabase/tests/one_box_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
[ "${PIPESTATUS[0]}" = 0 ]
"${PSQL[@]}" -f "$ROOT/supabase/tests/one_box_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts every function, table and rule back' || { echo 'the undo left something'; exit 1; }
LEFT="$("${PSQL[@]}" -Atc "select (select count(*) from public.songs where cover_url like 'https://onus.social/%') || ' ' || (select cover_url from public.songs where title = 'Undo cover') || ' ' || (select status from public.radio_tracks t join public.songs s on s.id = t.song_id where s.title = 'Undo hold')
  || ' ' || (select count(*) from public.account_deleted_files where r2_key = 'pics/' || lpad('f1', 32, '0') || '.jpg') || ' ' || (select count(*) from public.radio_channel_pool('onus') p join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id where s.title = 'Undo hold')")"
[ "$LEFT" = '0 https://cdn2.suno.ai/undo.jpeg hidden 1 0' ] && echo '  ok: after the undo the old cover is back and a file that waited still does not play' || { echo "the undo left: $LEFT"; exit 1; }
echo 'one box: database checks passed'
