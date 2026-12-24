#!/usr/bin/env bash
# Checks the radio genre rebuild migration on a throwaway local PostgreSQL 16 cluster (never the live database).
# Builds the radio as it is live: the radio, replan, song files and channels migrations in full, then the radio
# parts of the later migrations (cut out by their own markers), then the rebuild, its checks and its undo.
#   bash scripts/radio-rebuild-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-radio-rebuild-pg.XXXXXX)"
PORT="${PG_PORT:-55447}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
M="$ROOT/supabase/migrations"
T="$ROOT/supabase/tests"
MIG="$M/20261224020000_onus_radio_genre_rebuild.sql"
UNDO="$T/radio_genre_rebuild_undo.sql"

# cut <file> <first line contains> <stop before the line that contains>
cut_sql() {
  awk -v a="$2" -v b="$3" '!on && index($0, a) { on = 1 } on && index($0, b) { done = 1; exit } on { print } END { if (!on || !done) exit 3 }' "$1" \
    || { echo "marker not found in $(basename "$1"): $2 / $3" >&2; exit 1; }
}

{
  cat "$T/radio_stub.sql" "$T/song_files_stub.sql" "$M/20261217210000_onus_radio.sql" "$M/20261217221500_onus_radio_replan.sql" \
      "$M/20261218120000_onus_song_files.sql" "$M/20261218121000_onus_song_files_allowance_invoker.sql"
  echo "alter table public.songs add column if not exists cover_url text, add column if not exists genres text[] not null default '{}',
    add column if not exists style text, add column if not exists ai_level text, add column if not exists hidden_at timestamptz,
    add column if not exists radio_ok boolean not null default true, add column if not exists picked boolean not null default false;"
  cat "$M/20261221013000_onus_radio_channels.sql"
  cut_sql "$M/20261221030000_onus_terms_fixes.sql" '2. paid plan radio' "-- The car app's lists only take cleared files"
  cut_sql "$M/20261221060000_onus_multitool_core.sql" '-- 5. The radio pool also reads' '-- 6. Confirming a file'
  echo "create function public.curator_pick_song(p_song uuid) returns boolean language sql stable security definer set search_path = '' as
    \$\$ select picked from public.songs where id = p_song \$\$;
    create function public.song_radio_ready(p_song uuid) returns boolean language sql stable security definer set search_path = '' as
    \$\$ select exists (select 1 from public.radio_tracks t join public.songs s on s.id = t.song_id where s.id = p_song and s.radio_ok) \$\$;"
  cut_sql "$M/20261221063000_onus_challenges_curators_videos.sql" 'alter table public.radio_channels add column if not exists pool' '-- Songs that belong on Curator Picks'
  cut_sql "$M/20261221063000_onus_challenges_curators_videos.sql" '-- Same rule as before for every' '-- 4. Badges and the home feature'
  cut_sql "$M/20261221200000_onus_admin_console.sql" '-- The radio pool and the "on the radio" check skip hidden songs' 'create table if not exists public.user_bans'
  cut_sql "$M/20261221200000_onus_admin_console.sql" 'create or replace function public.admin_health()' 'create or replace function public.admin_roles_list()'
  cut_sql "$M/20261222140000_onus_guess_game.sql" '-- Radio: a Made by People show' '-- Grants'
  cut_sql "$M/20261222190000_onus_guess_four_labels.sql" "-- The Made by People show's line" 'revoke all on function game_private.rank_of'
} > "$DIR/before.sql"
{ echo 'begin;'; cat "$MIG"; echo 'commit;'; } > "$DIR/rebuild.sql"
cp "$T/radio_genre_rebuild_test.sql" "$T/radio_genre_rebuild_seed.sql" "$UNDO" "$DIR/"
chmod a+r "$DIR"/*.sql

SNAP="select md5(coalesce(string_agg(x, '|' order by x), '')) from (
  select row_to_json(c)::text x from public.radio_channels c
  union all select row_to_json(b)::text from public.radio_blocks b
  union all select id::text || coalesce(genres::text, '-') || coalesce(style, '-') from public.songs
  union all select oid::regprocedure::text || pg_get_functiondef(oid) || coalesce(proacl::text, '') from pg_proc
    where pronamespace = 'public'::regnamespace and prokind = 'f' and (proname like 'radio%' or proname = 'admin_health')
  union all select conname || pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.radio_channels'::regclass) q"

"${PSQL[@]}" -f "$DIR/before.sql" >/dev/null 2>"$DIR/err" || { cat "$DIR/err"; exit 1; }
"${PSQL[@]}" -f "$DIR/radio_genre_rebuild_seed.sql" >/dev/null
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
KEYS_BEFORE="$("${PSQL[@]}" -Atc "select string_agg(k, ',' order by k) from (select distinct 'top.' || jsonb_object_keys(public.radio_lineup()) k union select distinct 'ch.' || jsonb_object_keys(c) from jsonb_array_elements(public.radio_lineup()->'channels') c) q")"

echo '1. the migration runs once; a second run stops and changes nothing'
"${PSQL[@]}" -f "$DIR/rebuild.sql" >/dev/null
AFTER="$("${PSQL[@]}" -Atc "$SNAP")"
if "${PSQL[@]}" -f "$DIR/rebuild.sql" >/dev/null 2>&1; then echo 'a second run went through'; exit 1; fi
[ "$AFTER" = "$("${PSQL[@]}" -Atc "$SNAP")" ] || { echo 'the failed second run changed something'; exit 1; }
KEYS_AFTER="$("${PSQL[@]}" -Atc "select string_agg(k, ',' order by k) from (select distinct 'top.' || jsonb_object_keys(public.radio_lineup()) k union select distinct 'ch.' || jsonb_object_keys(c) from jsonb_array_elements(public.radio_lineup()->'channels') c) q")"
[ "$KEYS_BEFORE" = "$KEYS_AFTER" ] || { echo "lineup keys changed: $KEYS_BEFORE / $KEYS_AFTER"; exit 1; }

"${PSQL[@]}" -f "$DIR/radio_genre_rebuild_test.sql"

echo '9. callers at the same moment agree on every channel'
for round in 1 2 3; do
  "${PSQL[@]}" -c 'delete from public.radio_plays'
  for ch in onus experimental heavy; do
    for n in 1 2 3 4; do
      "${PSQL[@]}" -Atc "set role anon; select jsonb_path_query_array(public.radio_channel_now('$ch')->'items', '\$[*].id')" > "$DIR/$ch.$n.out" &
    done
  done
  wait
  for ch in onus experimental heavy; do
    for n in 2 3 4; do cmp -s "$DIR/$ch.1.out" "$DIR/$ch.$n.out" || { echo "round $round, $ch: caller $n disagrees"; exit 1; }; done
    [ "$(cat "$DIR/$ch.1.out")" != '[]' ] || { echo "$ch: empty plan"; exit 1; }
  done
done

echo '10. the undo puts everything back, and the old radio still plays'
"${PSQL[@]}" -c "update public.songs set genres = '{Polka}', style = 'changed after' where title like 'Metal%'" >/dev/null
"${PSQL[@]}" -f "$DIR/radio_genre_rebuild_undo.sql" >/dev/null
UNDONE="$("${PSQL[@]}" -Atc "$SNAP")"
[ "$BEFORE" = "$UNDONE" ] || { echo 'the undo left something different'; exit 1; }
"${PSQL[@]}" -Atc "do \$\$ declare r jsonb; begin
  assert not exists (select 1 from public.radio_plays where channel_id in ('experimental','indie','country','human')), 'plays of a removed channel are left';
  r := public.radio_channel_now('heavy'); assert (r->>'on_air')::boolean and r->'channel'->>'id' = 'heavy', 'heavy is quiet after the undo';
  r := public.radio_channel_now('human'); assert r->'channel'->>'id' = 'onus', 'human after the undo';
  assert to_regclass('radio_private.backup_20261224_songs') is null and to_regclass('radio_private.backup_20261224_song_genres') is not null; end \$\$"
echo 'radio rebuild checks passed'
