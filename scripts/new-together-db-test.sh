#!/usr/bin/env bash
# Checks supabase/migrations/20261227080000_onus_together.sql and its undo on a throwaway local PostgreSQL 16 cluster,
# never the live database. Builds the radio the way radio-hosts-db-test.sh does.
#   bash scripts/new-together-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
eval "$(sed -n '/^BIN=/,/^chmod a+r/p' "$ROOT/scripts/radio-rush-db-test.sh" | sed 's/55449/55466/')"
HOSTS="$M/20261226050000_onus_host_voices.sql"; HOURS="$M/20261227040000_onus_radio_hours.sql"
MINE="$M/20261227080000_onus_together.sql"; FOUND="$M/20261227110000_onus_city_founders.sql"
cp "$HOSTS" "$HOURS" "$MINE" "$FOUND" "$T"/together_{test,undo}.sql "$DIR/"; chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/before.sql" >/dev/null 2>"$DIR/err" || { cat "$DIR/err"; exit 1; }
"${PSQL[@]}" -c "create table if not exists public.feature_flags (key text primary key, description text); alter table public.songs add column if not exists share_lyrics boolean not null default true, add column if not exists hosts_may_use_lyrics boolean not null default false" >/dev/null
"${PSQL[@]}" -f "$DIR/radio_genre_rebuild_seed.sql" >/dev/null
"${PSQL[@]}" -1 -f "$DIR/$(basename "$MIG")" >/dev/null
"${PSQL[@]}" -c "insert into public.songs (id, owner_id, title, genres) select x.id::uuid, '00000000-0000-4000-8000-000000000001', x.t, x.g::text[] from (values
  ('273e8c1d-a977-4e6d-8570-ec5b401acb87', 'zoom zoom', '{Electronic,Experimental}'), ('0965681e-d473-4d51-8a36-68d483b8455e', 'zoom zoom?', '{Electronic}'),
  ('91b4fc36-d798-446d-ac6f-b3069646ce7f', 'general booty', '{Comedy}'), ('dacab3cd-a2ac-4ef7-ad35-bd70160f9971', 'spaghett', '{Electronic,Gospel,Lo-fi,Experimental}')) x(id, t, g)"
"${PSQL[@]}" -1 -f "$DIR/$(basename "$RUSH")" >/dev/null
"${PSQL[@]}" -1 -f "$DIR/$(basename "$HOSTS")" >/dev/null 2>&1
# What this one reads that the radio check leaves out.
"${PSQL[@]}" -c "set client_min_messages = warning;
  alter table public.profiles add column if not exists display_name text, add column if not exists avatar_url text;
  alter table public.songs add column if not exists made_with text, add column if not exists model_version text;
  create table if not exists public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, actor_id uuid, kind text not null, song_id uuid, created_at timestamptz not null default now());
  alter table public.notifications drop constraint if exists notifications_kind_check;
  alter table public.notifications add constraint notifications_kind_check check (kind = any ('{comment,follow,song_like,swap_review}'::text[]));
  create table if not exists public.radio_admins (user_id uuid primary key);
  create function public.radio_is_admin() returns boolean language sql stable security definer as \$\$ select exists (select 1 from public.radio_admins where user_id = auth.uid()) \$\$;
  create table if not exists public.blocks (blocker_id uuid, blocked_id uuid);
  create or replace function public.collab_blocked(a uuid, b uuid) returns boolean language sql stable security definer as \$\$ select exists (select 1 from public.blocks x where (x.blocker_id = a and x.blocked_id = b) or (x.blocker_id = b and x.blocked_id = a)) \$\$;
  alter table public.profiles add column if not exists created_at timestamptz not null default now();
  create table if not exists public.founding_artists (number smallint primary key, profile_id uuid unique);
  create table if not exists public.reports (id uuid primary key default gen_random_uuid(), reporter_id uuid, target_type text, target_id uuid, reason text, status text not null default 'open', created_at timestamptz not null default now());
  alter table public.reports drop constraint if exists reports_target_type_check;
  alter table public.reports add constraint reports_target_type_check check (target_type = any ('{collab,comment,song,swap_review}'::text[]));
  create schema if not exists trending_private;
  create table if not exists trending_private.chart (rank int primary key, song_id uuid not null, score numeric not null, play_count int not null, finish_count int not null);"
SNAP="select md5(string_agg(x, '|' order by x)) from (select row_to_json(l)::text x from public.radio_host_lines l
  union all select oid::regprocedure::text || pg_get_functiondef(oid) from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
  union all select tgname from pg_trigger where not tgisinternal
  union all select table_name || column_name from information_schema.columns where table_schema = 'public') q"
"${PSQL[@]}" -1 -f "$DIR/$(basename "$HOURS")" >/dev/null 2>&1
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/$(basename "$MINE")" -f "$DIR/$(basename "$FOUND")" 2>&1 | grep -v skipping || true; done
"${PSQL[@]}" -o /dev/null -f "$DIR/together_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -1 -f "$DIR/together_undo.sql" 2>&1 | grep -v skipping || true
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'together: database checks passed'
