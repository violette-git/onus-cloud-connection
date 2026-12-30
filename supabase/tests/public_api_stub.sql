-- Just enough of ONUS for scripts/new-public-api-db-test.sh: the tables the public API reads, shaped like the live ones,
-- with the same read rules. Every name and address is made up.
create role anon; create role authenticated; create role service_role;
create schema auth; create schema extensions;
create extension citext schema extensions; create extension pgcrypto schema extensions;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, public, extensions to anon, authenticated;
create table auth.users (id uuid primary key, email text, banned_until timestamptz);

create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, handle extensions.citext unique not null, display_name text not null default '', bio text not null default '',
  avatar_url text, suno_handle text, genres text[] not null default '{}', skills text[] not null default '{}', open_to_requests boolean not null default true, open_to_collabs boolean not null default true,
  created_at timestamptz not null default now(), location text, links text[] not null default '{}', instruments text[] not null default '{}', ai_tools text[] not null default '{}', voice_type text, last_active_at timestamptz);
create table public.songs (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade, suno_url text, suno_song_id text, title text not null, description text,
  genres text[] not null default '{}', created_at timestamptz not null default now(), cover_url text, style text, made_with text not null default 'suno', made_plan text, model_version text, ai_level text, source_url text,
  eleven_enterprise_license boolean not null default false, radio_ok boolean not null default true, provenance_status text, hidden_at timestamptz, hidden_by uuid, hidden_reason text, credits text);
create index songs_created_idx on public.songs (created_at desc);
create index songs_owner_idx on public.songs (owner_id, created_at desc);
create table public.song_likes (song_id uuid not null references public.songs(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (song_id, user_id));
create table public.song_dislikes (like public.song_likes including all);
create table public.heat_votes (user_id uuid primary key, song_id uuid not null, given_at timestamptz not null default now());
create table public.comments (id uuid primary key default gen_random_uuid(), author_id uuid, song_id uuid, post_id uuid, body text, hidden_at timestamptz);
create table public.comment_votes (comment_id uuid not null, user_id uuid not null, value smallint not null, created_at timestamptz not null default now(), primary key (comment_id, user_id));
create table public.posts (id uuid primary key default gen_random_uuid(), author_id uuid, body text, hidden_at timestamptz);
create table public.post_likes (post_id uuid not null, user_id uuid not null, created_at timestamptz not null default now(), primary key (post_id, user_id));
create table public.reactions (target_type text not null, target_id uuid not null, user_id uuid not null, emoji text not null, created_at timestamptz not null default now(), primary key (target_type, target_id, user_id, emoji));
create table public.accidents (id uuid primary key default gen_random_uuid(), song_id uuid, marked_by uuid, note text);
create table public.accident_votes (accident_id uuid not null, user_id uuid not null, created_at timestamptz not null default now(), primary key (accident_id, user_id));
create table public.genre_follows (user_id uuid not null, genre text not null, created_at timestamptz not null default now(), primary key (user_id, genre));
create table public.follows (follower_id uuid not null references public.profiles(id) on delete cascade, followee_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (follower_id, followee_id));
create index follows_followee_idx on public.follows (followee_id);
create table public.feature_flags (key text primary key, enabled boolean not null, label text, description text, updated_at timestamptz not null default now(), updated_by uuid);
create table public.playlists (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade, title text not null, description text, created_at timestamptz not null default now(), kind text not null default 'playlist');
create table public.playlist_songs (playlist_id uuid not null references public.playlists(id) on delete cascade, song_id uuid not null references public.songs(id) on delete cascade, position integer not null default 0, added_at timestamptz not null default now(), primary key (playlist_id, song_id));
create table public.artist_permissions (user_id uuid primary key references public.profiles(id) on delete cascade, site_player boolean not null default false, site_player_at timestamptz);
create table public.user_bans (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade, reason text, banned_by uuid, banned_at timestamptz not null default now(), until timestamptz, lifted_at timestamptz, lifted_by uuid);
create type public.radio_track_status as enum ('active', 'hidden', 'removed');
create type public.radio_item_kind as enum ('host', 'song');
create table public.radio_tracks (id uuid primary key default gen_random_uuid(), song_id uuid not null references public.songs(id) on delete cascade, uploader_id uuid not null, r2_key text not null, content_type text not null default 'audio/mpeg',
  byte_size int not null default 1, duration_ms int not null default 180000, rights_confirmed_at timestamptz not null default now(), is_first_upload boolean not null default false, status public.radio_track_status not null default 'active',
  report_count int not null default 0, status_changed_at timestamptz, created_at timestamptz not null default now(), on_radio boolean not null default true, explicit boolean not null default false, car_r2_key text, car_byte_size int,
  suno_plan text, paid_download_confirmed_at timestamptz default now(), radio_grace_until timestamptz, stream_license_at timestamptz default now(), pro_group text, stream_license_grace_until timestamptz, standing_rights_id uuid, import_batch text);
create table public.radio_channels (id text primary key, name text not null, tagline text, genres text[], live boolean not null default false, enabled boolean not null default true, sort int not null default 0, min_songs int not null default 1, show_closed boolean not null default false);
create table public.radio_plays (id bigint generated always as identity primary key, kind public.radio_item_kind not null, track_id uuid references public.radio_tracks(id) on delete cascade, starts_at timestamptz not null, ends_at timestamptz not null, host_line text, channel_id text not null);

create function public.radio_track_cleared(p_track public.radio_tracks) returns boolean language sql stable set search_path to '' as $$
  select (p_track.paid_download_confirmed_at is not null or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now()))
     and (p_track.stream_license_at is not null or (p_track.stream_license_grace_until is not null and p_track.stream_license_grace_until > now())) $$;
-- Live counts the channel's songs; here a channel is open when it is the live one or says so in its tagline.
create function public.radio_channel_open(p_channel text) returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((select c.live or c.tagline = 'open' from public.radio_channels c where c.id = p_channel and c.enabled), false) $$;

create view public.song_stats with (security_invoker = true) as select s.id as song_id, (select count(*) from public.song_likes l where l.song_id = s.id)::int as like_count, (select count(*) from public.comments c where c.song_id = s.id)::int as comment_count from public.songs s;
create view public.song_conversation_stats with (security_invoker = true) as select s.id as song_id, (select count(*) from public.song_likes l where l.song_id = s.id)::int as like_count,
  (select count(*) from public.song_dislikes d where d.song_id = s.id)::int as dislike_count, (select count(*) from public.comments c where c.song_id = s.id)::int as comment_count,
  (select count(*) from public.reactions r where r.target_type = 'song' and r.target_id = s.id)::int as reaction_count, (select count(*) from public.heat_votes h where h.song_id = s.id)::int as heat_count from public.songs s;
create view public.comment_scores with (security_invoker = true) as select c.id as comment_id, coalesce(sum(case when v.value = 1 then 1 else 0 end), 0)::int as ups, coalesce(sum(case when v.value = -1 then 1 else 0 end), 0)::int as downs
  from public.comments c left join public.comment_votes v on v.comment_id = c.id group by c.id;
create view public.post_stats with (security_invoker = true) as select p.id as post_id, (select count(*) from public.post_likes l where l.post_id = p.id)::int as like_count, (select count(*) from public.comments c where c.post_id = p.id)::int as comment_count from public.posts p;
create view public.reaction_counts with (security_invoker = true) as select target_type, target_id, emoji, count(*)::int as n from public.reactions group by target_type, target_id, emoji;
create view public.accident_vault with (security_invoker = true) as select a.id, a.song_id, a.note, (select count(*) from public.accident_votes v where v.accident_id = a.id)::int as metoo_count from public.accidents a join public.songs s on s.id = a.song_id;
create function public.trending_songs(p_days int default 7, p_limit int default 12) returns table (song_id uuid, recent_likes int) language sql stable set search_path to '' as $$
  select l.song_id, count(*)::int from public.song_likes l where l.created_at > now() - make_interval(days => least(greatest(p_days, 1), 90)) group by l.song_id order by count(*) desc, max(l.created_at) desc limit least(greatest(p_limit, 1), 50) $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'songs', 'song_likes', 'song_dislikes', 'heat_votes', 'comments', 'comment_votes', 'posts', 'post_likes', 'reactions', 'accidents', 'accident_votes', 'genre_follows', 'follows', 'feature_flags', 'playlists', 'playlist_songs',
    'artist_permissions', 'user_bans', 'radio_tracks', 'radio_channels', 'radio_plays'] loop
    execute format('alter table public.%I enable row level security', t);
    if t not in ('artist_permissions', 'user_bans', 'radio_tracks', 'radio_channels', 'radio_plays') then execute format('create policy "%s read" on public.%I for select using (true)', t, t); end if;
  end loop;
end $$;
create policy "songs hidden anon" on public.songs as restrictive for select to anon using (hidden_at is null);
create policy "songs hidden signed in" on public.songs as restrictive for select to authenticated using (hidden_at is null or owner_id = (select auth.uid()));
create policy "artist_permissions read own" on public.artist_permissions for select to authenticated using (user_id = (select auth.uid()));
create policy "radio_tracks read" on public.radio_tracks for select using (status = 'active' or uploader_id = (select auth.uid()));
create policy "genre_follows own" on public.genre_follows for insert to authenticated with check (user_id = (select auth.uid()));
create policy "genre_follows own delete" on public.genre_follows for delete to authenticated using (user_id = (select auth.uid()));
create policy "song_likes own" on public.song_likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "song_likes own delete" on public.song_likes for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.user_bans, public.radio_plays from anon, authenticated;

-- Admin rights as the console has them: person 9 is the owner, person 8 a moderator.
create table public.admin_audit (id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid, actor_handle text, action text not null, target_type text, target_id text, detail jsonb not null default '{}');
revoke all on public.admin_audit from anon, authenticated;
create table public.admin_roles (user_id uuid primary key references auth.users(id) on delete cascade, role text not null);
create table public.radio_admins (user_id uuid primary key references auth.users(id) on delete cascade);
