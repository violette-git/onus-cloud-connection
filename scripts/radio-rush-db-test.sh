#!/usr/bin/env bash
# Checks the ONUS Rush migration and its undo on a throwaway local PostgreSQL 16 cluster (never the live database).
# Builds the radio as it is live: the radio, replan, song files and channels migrations in full, then the radio
# parts of the later migrations (cut out by their own markers), then the rebuild, ONUS Rush, its checks and its undo.
#   bash scripts/radio-rush-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-radio-rush-pg.XXXXXX)"
PORT="${PG_PORT:-55449}"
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
RUSH="$M/20261225190000_onus_rush.sql"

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
  cut_sql "$M/20261224010000_onus_admin_song_genres.sql" 'create or replace function public.admin_genres_clean' 'create or replace function public.admin_song_labels('
} > "$DIR/before.sql"
cp "$T/radio_genre_rebuild_seed.sql" "$T/onus_rush_test.sql" "$T/onus_rush_undo.sql" "$MIG" "$RUSH" "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/before.sql" >/dev/null 2>"$DIR/err" || { cat "$DIR/err"; exit 1; }
"${PSQL[@]}" -f "$DIR/radio_genre_rebuild_seed.sql" >/dev/null
"${PSQL[@]}" -1 -f "$DIR/$(basename "$MIG")" >/dev/null
"${PSQL[@]}" -c "insert into public.songs (id, owner_id, title, genres) select x.id::uuid, '00000000-0000-4000-8000-000000000001', x.t, x.g::text[] from (values
  ('273e8c1d-a977-4e6d-8570-ec5b401acb87', 'zoom zoom', '{Electronic,Experimental}'), ('0965681e-d473-4d51-8a36-68d483b8455e', 'zoom zoom?', '{Electronic}'),
  ('91b4fc36-d798-446d-ac6f-b3069646ce7f', 'general booty', '{Comedy}'), ('dacab3cd-a2ac-4ef7-ad35-bd70160f9971', 'spaghett', '{Electronic,Gospel,Lo-fi,Experimental}')) x(id, t, g)"
SNAP="select md5(string_agg(x, '|' order by x)) from (
  select row_to_json(c)::text x from public.radio_channels c union all select id::text || genres::text from public.songs where title !~ '^(Fast|Link)'
  union all select oid::regprocedure::text || pg_get_functiondef(oid) || coalesce(proacl::text, '') from pg_proc
    where pronamespace = 'public'::regnamespace and prokind = 'f' and (proname like 'radio%' or proname = 'admin_genres_clean')) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
CH="select md5((public.radio_lineup()->'channels')::text)"
echo '1. runs once; a second run stops and changes nothing; the stations on the dial read the same'
A="$("${PSQL[@]}" -Atc "$CH")"
"${PSQL[@]}" -1 -f "$DIR/$(basename "$RUSH")" >/dev/null
[ "$A" = "$("${PSQL[@]}" -Atc "$CH")" ] || { echo 'the open stations changed'; exit 1; }
if "${PSQL[@]}" -1 -f "$DIR/$(basename "$RUSH")" >/dev/null 2>&1; then echo 'a second run went through'; exit 1; fi
echo '2. tags, closed, opening at the fifth song, closing again'
"${PSQL[@]}" -f "$DIR/onus_rush_test.sql" >/dev/null
echo '3. the undo puts everything back'
"${PSQL[@]}" -f "$DIR/onus_rush_undo.sql" >/dev/null
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] || { echo 'the undo left something different'; exit 1; }
[ "$("${PSQL[@]}" -Atc "select public.radio_channel_now('rush')->'channel'->>'id'")" = onus ]
echo 'ONUS Rush database checks passed'
