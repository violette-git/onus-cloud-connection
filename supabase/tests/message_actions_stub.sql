-- For scripts/new-message-actions-db-test.sh, after the group, alerts and waiting files: what chat rooms and parties lean on.
drop table public.chat_messages, public.chat_reports;
create schema extensions; create extension pgcrypto schema extensions;
create schema radio_private; create table radio_private.settings (key text primary key, value text);
insert into radio_private.settings values ('upload_secret', 'demo-secret-demo-secret-demo-secret-0123');
create table public.radio_admins (user_id uuid primary key);
create function public.radio_is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.radio_admins where user_id = (select auth.uid())) $$;
create publication supabase_realtime;
create schema realtime; create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ select $$;
create table public.parties (id uuid primary key default gen_random_uuid(), host_id uuid not null references public.profiles(id) on delete cascade, title text not null, starts_at timestamptz not null, ends_at timestamptz not null);
create table public.party_people (party_id uuid not null references public.parties(id) on delete cascade, user_id uuid not null, seen_at timestamptz not null default now(), primary key (party_id, user_id));
create table public.party_songs (party_id uuid, song_id uuid, position int, at_ms int, duration_ms int);
create function public.party_json(p public.parties) returns jsonb language sql stable as $$ select jsonb_build_object('id', p.id, 'title', p.title) $$;
create function public.radio_song_json(p uuid) returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create function public.radio_ready_track(p uuid) returns uuid language sql stable as $$ select null::uuid $$;
alter table public.radio_tracks add column if not exists r2_key text;
create table public.crews (id uuid primary key); create table public.mentor_offers (profile_id uuid primary key);
select public.report_kinds_add('{party,party_message}');
