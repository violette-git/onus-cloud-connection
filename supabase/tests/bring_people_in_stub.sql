-- Just enough of ONUS for scripts/bring-people-in-db-test.sh, shaped like the live tables.
create role anon; create role authenticated;
create schema auth; create extension citext;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table public.profiles (id uuid primary key, handle citext unique not null, display_name text not null default '', avatar_url text, created_at timestamptz not null default now());
create table public.songs (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade, title text not null,
  cover_url text, made_with text not null default 'suno', model_version text, ai_level text, suno_url text, suno_song_id text, source_url text, genres text[] not null default '{}',
  radio_ok boolean not null default true, hidden_at timestamptz, created_at timestamptz not null default now());
create type public.radio_track_status as enum ('active', 'hidden', 'removed');
create table public.radio_tracks (id uuid primary key default gen_random_uuid(), song_id uuid not null references public.songs(id) on delete cascade, uploader_id uuid, r2_key text not null,
  car_r2_key text, duration_ms int, status public.radio_track_status not null default 'active', on_radio boolean not null default true, explicit boolean not null default false,
  paid_download_confirmed_at timestamptz, radio_grace_until timestamptz, stream_license_at timestamptz, stream_license_grace_until timestamptz, created_at timestamptz not null default now());
create function public.radio_track_cleared(p_track public.radio_tracks) returns boolean language sql stable set search_path to '' as $$
  select (p_track.paid_download_confirmed_at is not null or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now()))
     and (p_track.stream_license_at is not null or (p_track.stream_license_grace_until is not null and p_track.stream_license_grace_until > now())) $$;
create function public.radio_channel_now(p_channel text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('channel', jsonb_build_object('id', p_channel), 'items', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kind', 'song',
    'track', jsonb_build_object('id', t.id, 'song_id', t.song_id, 'title', s.title, 'audio_key', t.r2_key, 'car_audio_key', t.car_r2_key)) order by s.title)
    from public.radio_tracks t join public.songs s on s.id = t.song_id), '[]'::jsonb)) $$;
create table public.challenges (id uuid primary key, title text, status text, closed_at timestamptz);
create table public.challenge_entries (challenge_id uuid, entrant_id uuid, song_id uuid, winner_rank smallint);
create table public.curators (user_id uuid primary key, created_at timestamptz default now());
create view public.profile_badges with (security_invoker = true) as
  select e.entrant_id as profile_id, 'challenge_winner'::text as kind,
         case e.winner_rank when 1 then 'Challenge winner' when 2 then 'Challenge 2nd place' else 'Challenge 3rd place' end as label,
         c.id as challenge_id, c.title as challenge_title, e.winner_rank::int as rank, e.song_id, c.closed_at as awarded_at
  from public.challenge_entries e join public.challenges c on c.id = e.challenge_id where e.winner_rank is not null and c.status = 'closed'
  union all select u.user_id, 'curator', 'Curator', null, null, null, null, u.created_at from public.curators u;
create table public.blocks (blocker_id uuid not null, blocked_id uuid not null, primary key (blocker_id, blocked_id));
create function public.collab_blocked(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks b where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a)) $$;
-- As live prints them: one list as an array text, the other as ARRAY[...]
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, actor_id uuid, kind text not null, song_id uuid, created_at timestamptz default now(),
  constraint notifications_kind_check check (kind = any ('{accident_marked,case_revealed,collab_match,collab_reply,comment,delivery,follow,forum_reply,lineup_closed,link_confirmed,song_like}'::text[])));
create table public.reports (id uuid primary key default gen_random_uuid(), reporter_id uuid not null, target_type text not null, target_id uuid not null, reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz default now(), status text not null default 'open', reviewed_by uuid, reviewed_at timestamptz, resolution text,
  constraint reports_target_type_check check (target_type in ('profile','request','pitch','delivery','collab','reply','message','song','post','comment','forum_topic','forum_reply')));
create table public.chat_reports (message_id uuid, reason text, created_at timestamptz, status text);
create table public.radio_reports (track_id uuid, reason text, created_at timestamptz, status text);
create table public.comments (id uuid, author_id uuid, body text, hidden_at timestamptz);
create table public.posts (id uuid, author_id uuid, body text, hidden_at timestamptz);
create table public.chat_messages (id uuid, author_id uuid, body text, hidden_by_mod boolean, deleted_at timestamptz);
alter table public.profiles enable row level security; create policy r on public.profiles for select using (true);
alter table public.songs enable row level security; create policy r on public.songs for select using (hidden_at is null);
grant select on all tables in schema public to anon, authenticated;
insert into public.profiles (id, handle) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'artist' || n from generate_series(1, 130) n;
insert into public.profiles (id, handle) values ('6bb0149c-247a-4926-9e4b-d985e4013ca0', 'held');
-- artist2 had a song before artist1; artist3 has only a hidden one
insert into public.songs (id, owner_id, title, created_at, hidden_at) values
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'b first', now() - interval '3 days', null),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'a second', now() - interval '2 days', null),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', 'c hidden', now() - interval '4 days', now());
insert into public.radio_tracks (id, song_id, r2_key, car_r2_key, duration_ms, paid_download_confirmed_at, stream_license_at) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'full1', 'car1', 180000, now(), now()),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'full2', null, 180000, now(), null);
create function public.admin_need(p text) returns void language sql as $$ select $$;
create function public.admin_log(a text, b text, c text, d jsonb) returns void language sql as $$ select $$;
