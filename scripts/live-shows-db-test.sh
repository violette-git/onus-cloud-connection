#!/usr/bin/env bash
# Checks the live shows migration and its undo on a throwaway local PostgreSQL (never the live database).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"; DIR="$(mktemp -d /tmp/onus-live-pg.XXXXXX)"; RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
trap '$RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p 55461 -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
P=(psql -h "$DIR" -p 55461 -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
"${P[@]}" <<'S'
create role anon; create role authenticated; create schema auth; grant usage on schema auth, public to anon, authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table public.profiles (id uuid primary key, handle text); create table public.radio_admins (user_id uuid primary key);
create table public.radio_settings (id int primary key, stream_enabled boolean, updated_at timestamptz, updated_by uuid); insert into public.radio_settings values (1, false);
create table public.audit (a text, t text, i text, d jsonb);
create function public.radio_is_admin() returns boolean language sql stable security definer as $$ select exists (select 1 from public.radio_admins where user_id = auth.uid()) $$;
create function public.admin_log(a text, t text, i text, d jsonb default '{}') returns void language sql security definer as $$ insert into public.audit values (a, t, i, d) $$;
create table public.songs (id int primary key, title text, owner_id uuid, radio_ok boolean, hidden_at timestamptz);
create table public.radio_tracks (id int, song_id int, duration_ms int, r2_key text, status text, on_radio boolean, explicit boolean, cleared boolean);
create function public.radio_track_cleared(p public.radio_tracks) returns boolean language sql stable as $$ select p.cleared $$;
insert into auth.users select ('00000000-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 3) n;
insert into public.profiles values ('00000000-0000-4000-8000-000000000001', 'owner'), ('00000000-0000-4000-8000-000000000002', 'Marrow'), ('00000000-0000-4000-8000-000000000003', 'other');
insert into public.songs values (1, 'Plays', '00000000-0000-4000-8000-000000000003', true, null), (2, 'Hidden', '00000000-0000-4000-8000-000000000003', true, now()), (3, 'Not cleared', '00000000-0000-4000-8000-000000000003', true, null);
insert into public.radio_tracks values (1, 1, 1000, 'radio/a.mp3', 'active', true, false, true), (2, 2, 1000, 'radio/b.mp3', 'active', true, false, true), (3, 3, 1000, 'radio/c.mp3', 'active', true, false, false);
insert into public.radio_admins values ('00000000-0000-4000-8000-000000000001');
S
"${P[@]}" -1 -f - < "$ROOT/supabase/migrations/20261227020000_onus_live_shows.sql"; "${P[@]}" -1 -f - < "$ROOT/supabase/migrations/20261227020000_onus_live_shows.sql" 2>/dev/null
"${P[@]}" -f - < "$ROOT/supabase/tests/live_shows_test.sql"; "${P[@]}" -1 -f - < "$ROOT/supabase/tests/live_shows_undo.sql"
left=$("${P[@]}" -At -c "select count(*) from pg_proc where proname like 'live\_%'"); [ "$left" = 0 ] || { echo "undo left $left functions"; exit 1; }
echo "live shows: all checks pass, undo is clean"
