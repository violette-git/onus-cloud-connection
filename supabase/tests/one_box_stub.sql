-- ONUS as it is live before 20261227160000_onus_one_box.sql, as far as scripts/new-one-box-db-test.sh needs it: the
-- tables with the columns read here, small stand-ins for a few helpers, and the live functions that decide what plays
-- (radio pool, car lists, embeds, versions, the guess game), copied as they run today.
create role anon; create role authenticated; create role service_role;
create schema auth; create schema extensions; create schema radio_private; create schema game_private;
create extension pgcrypto with schema extensions; create extension citext;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table auth.users (id uuid primary key);
create type public.radio_track_status as enum ('active', 'hidden', 'removed');
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, handle citext unique not null, display_name text not null default '', suno_handle text check (suno_handle is null or suno_handle ~ '^[a-zA-Z0-9_.-]{1,40}$'), created_at timestamptz not null default now());
create table public.songs (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade, suno_url text, suno_song_id text, title text not null, genres text[] not null default '{}', created_at timestamptz not null default now(),
  cover_url text, cover_checked_at timestamptz, cover_from_suno boolean not null default false, share_lyrics boolean not null default true, made_with text not null default 'suno', made_plan text, model_version text, ai_level text, radio_ok boolean not null default true,
  provenance_status text, provenance_source text, provenance_checked_at timestamptz, hidden_at timestamptz, hidden_by uuid, hidden_reason text, hook_start_ms integer, hook_len_ms integer, game_opt_out boolean not null default false, source_url text, unique (owner_id, suno_song_id),
  constraint songs_cover_url_suno_image check (cover_url is null or (char_length(cover_url) <= 400 and cover_url ~ '^https://cdn[0-9]?\.suno\.ai/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$' and cover_url !~ '\.\.')));
comment on column public.songs.cover_url is 'Cover image from the song''s public Suno page (og:image), Suno image host only. Null: use the generated plate.';
create table public.standing_rights (id uuid primary key default gen_random_uuid());
create table public.radio_tracks (id uuid primary key default gen_random_uuid(), song_id uuid not null references public.songs(id) on delete cascade, uploader_id uuid not null references public.profiles(id) on delete cascade, r2_key text not null unique, content_type text not null,
  byte_size integer not null, duration_ms integer not null, rights_confirmed_at timestamptz not null, is_first_upload boolean not null default false, status public.radio_track_status not null default 'active', report_count integer not null default 0, status_changed_at timestamptz,
  created_at timestamptz not null default now(), on_radio boolean not null default true, explicit boolean not null default false, car_r2_key text unique, car_byte_size integer, suno_plan text, paid_download_confirmed_at timestamptz, radio_grace_until timestamptz, stream_license_at timestamptz,
  pro_group text, stream_license_grace_until timestamptz, standing_rights_id uuid references public.standing_rights(id) on delete set null, import_batch text);
create table public.radio_plays (id bigserial primary key, kind text not null, track_id uuid, starts_at timestamptz not null, ends_at timestamptz not null, channel_id text not null);
create table public.radio_channels (id text primary key, pool text not null default 'genres', genres text[] not null default '{}');
insert into public.radio_channels values ('onus', 'genres', '{}'), ('human', 'human_label', '{}'), ('heavy', 'genres', '{Metal}'), ('featured', 'featured', '{}');
create table public.featured_adds (song_id uuid, user_id uuid, removed_at timestamptz);
create table public.artist_permissions (user_id uuid primary key, site_player boolean not null default false);
create table public.song_likes (song_id uuid, user_id uuid, created_at timestamptz not null default now());
create table public.playlists (id uuid primary key default gen_random_uuid(), owner_id uuid, title text, created_at timestamptz not null default now());
create table public.playlist_songs (playlist_id uuid, song_id uuid, position integer, added_at timestamptz not null default now());
create table public.radio_admins (user_id uuid primary key);
create table public.admin_roles (user_id uuid primary key, role text);
create table public.admin_audit (id bigserial primary key, actor uuid, action text, target_type text, target_id text, detail jsonb);
create table public.reports (target_type text, target_id uuid, reason text, status text not null default 'open', reviewed_by uuid, reviewed_at timestamptz, resolution text);
create table public.radio_reports (track_id uuid, reporter_id uuid, reason text, status text not null default 'open', reviewed_by uuid, reviewed_at timestamptz, resolution text);
create table public.chat_reports (message_id uuid, status text, reviewed_by uuid, reviewed_at timestamptz, resolution text);
create table public.chat_messages (id uuid, hidden_by_mod boolean); create table public.comments (id uuid, hidden_at timestamptz, hidden_by uuid, hidden_reason text); create table public.posts (id uuid, hidden_at timestamptz, hidden_by uuid, hidden_reason text);
create table public.swap_reviews (id uuid, hidden_at timestamptz);
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, actor_id uuid, kind text not null, song_id uuid references public.songs(id) on delete cascade, post_id uuid, topic_id uuid, request_id uuid, collab_id uuid,
  recipe_id uuid, lineup_id uuid, case_id uuid, seal_id uuid, relay_id uuid, read_at timestamptz, created_at timestamptz not null default now(), constraint notifications_kind_check check (kind = any ('{comment,follow,shout_on,song_like}'::text[])));
create table public.collab_rooms (id uuid primary key default gen_random_uuid(), owner_id uuid references public.profiles(id) on delete cascade);
create table public.collab_takes (room_id uuid references public.collab_rooms(id) on delete cascade, author_id uuid, r2_key text);
create table public.profile_pictures (r2_key text primary key, owner_id uuid references public.profiles(id) on delete cascade, in_use boolean not null default true, purged_at timestamptz);
create table public.account_deleted_files (r2_key text primary key check (r2_key ~ '^((radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)|pics/[0-9a-f]{32}\.jpg)$'), account_id uuid);
create table radio_private.settings (key text primary key, value text); insert into radio_private.settings values ('upload_secret', repeat('s', 40));
create function public.admin_can(p_cap text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admin_roles where user_id = auth.uid() and (role = 'owner' or p_cap = 'moderate')) $$;
create function public.admin_log(p_action text, p_target_type text, p_target_id text, p_detail jsonb default '{}'::jsonb) returns void language sql security definer set search_path = '' as $$ insert into public.admin_audit (actor, action, target_type, target_id, detail) values (auth.uid(), p_action, p_target_type, p_target_id, p_detail) $$;
create function public.radio_cut(p_track uuid) returns void language sql as $$ delete from public.radio_plays where track_id = p_track and starts_at >= now() $$;
create function public.radio_held(p_song uuid) returns boolean language sql stable as $$ select false $$;
create function public.curator_pick_song(p_song uuid) returns boolean language sql stable as $$ select false $$;
create function public.radio_genres_match(a text[], b text[]) returns boolean language sql immutable as $$ select cardinality(b) = 0 or a && b $$;
create function public.tool_plans(p text) returns text[] language sql immutable as $$ select null::text[] $$;

CREATE OR REPLACE FUNCTION public.radio_track_cleared(p_track radio_tracks)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select (p_track.paid_download_confirmed_at is not null
          or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now()))
     and (p_track.stream_license_at is not null
          or (p_track.stream_license_grace_until is not null and p_track.stream_license_grace_until > now()));
$function$
;

CREATE OR REPLACE FUNCTION public.radio_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.radio_admins where user_id = (select auth.uid()));
$function$
;

CREATE OR REPLACE FUNCTION public.admin_need(p_cap text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null or not public.admin_can(p_cap) then
    raise exception 'Only ONUS admins can see this' using errcode = '42501';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.radio_tracks_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'DELETE' then
    perform public.radio_cut(old.id);
    return old;
  end if;
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  if old.status = 'active' and old.on_radio and (new.status <> 'active' or not new.on_radio) then
    perform public.radio_cut(new.id);
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.radio_tracks_provenance_clear()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'removed' and old.status is distinct from 'removed'
     and not exists (select 1 from public.radio_tracks t where t.song_id = new.song_id and t.status = 'active' and t.id <> new.id) then
    update public.songs set provenance_status = null, provenance_source = null, provenance_checked_at = null
    where id = new.song_id and provenance_status is not null;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.radio_tracks_share_lyrics()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status <> 'removed' and coalesce(new.on_radio, true) then
    update public.songs set share_lyrics = true where id = new.song_id and share_lyrics is not true;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.songs_set_suno_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.suno_song_id := case when new.suno_url is null then null
    else lower(substring(new.suno_url from 'song/([0-9a-fA-F-]{36})')) end;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.songs_cover_reset()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.suno_url is distinct from old.suno_url then
    new.cover_url := null;
    new.cover_checked_at := null;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.song_file_add(p_song uuid, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer, p_car_key text, p_car_bytes integer, p_explicit boolean, p_on_radio boolean, p_rights boolean, p_expires bigint, p_ticket text)
 RETURNS radio_tracks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_secret text; v_expect text; v_used int; v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in to add a song file'; end if;
  if p_rights is not true then raise exception 'Confirm the song is yours to share before adding the file'; end if;
  if p_explicit is null or p_on_radio is null then raise exception 'Say whether the song has explicit lyrics and whether it plays on the radio'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'You can only add files to your own ONUS songs';
  end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Song files are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  v_expect := encode(extensions.hmac(
    format('v2|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, p_content_type, p_bytes, p_duration_ms,
      coalesce(p_car_key, ''), coalesce(p_car_bytes::text, ''),
      case when p_explicit then '1' else '0' end, case when p_on_radio then '1' else '0' end, p_expires),
    v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This upload could not be checked. Try again'; end if;

  perform pg_advisory_xact_lock(hashtextextended('radio_tracks:' || v_uid::text, 0));
  if not public.radio_is_admin() then
    select count(*) into v_used from public.radio_tracks
    where uploader_id = v_uid and created_at > now() - interval '24 hours';
    if v_used >= 20 then raise exception 'You can add 20 song files a day. Try again tomorrow'; end if;
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'hidden') then
    raise exception 'This song''s file is waiting for review after reports';
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'active') then
    raise exception 'This song already has a file. Remove it first to add a new one';
  end if;

  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms,
    rights_confirmed_at, is_first_upload, on_radio, explicit, car_r2_key, car_byte_size)
  values (p_song, v_uid, p_key, p_content_type, p_bytes, p_duration_ms, now(),
    p_on_radio and not exists (select 1 from public.radio_tracks where uploader_id = v_uid and on_radio),
    p_on_radio, p_explicit, p_car_key, p_car_bytes)
  returning * into v_row;
  return v_row;
end $function$
;

CREATE OR REPLACE FUNCTION public.song_file_remove(p_track uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_row from public.radio_tracks where id = p_track;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can remove it'; end if;
  if v_row.status <> 'removed' then
    update public.radio_tracks set status = 'removed' where id = p_track;
  end if;
  return array_remove(array[v_row.r2_key, v_row.car_r2_key], null);
end $function$
;

CREATE OR REPLACE FUNCTION public.song_file_confirm_all(p_plan text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_plan is null or p_plan not in ('pro','premier','platinum') then
    raise exception 'Pick the paid Suno plan you downloaded these files on: Pro, Premier or Platinum';
  end if;
  update public.radio_tracks
  set suno_plan = p_plan, paid_download_confirmed_at = now(), radio_grace_until = null
  where uploader_id = v_uid and status <> 'removed' and paid_download_confirmed_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.song_file_license_all(p_pro text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_pro is null or p_pro not in ('none','bmi','ascap','sesac','gmr','other') then
    raise exception 'Pick your performing rights group, or None';
  end if;
  update public.radio_tracks set stream_license_at = now(), stream_license_grace_until = null, pro_group = p_pro
  where uploader_id = v_uid and status <> 'removed' and stream_license_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.radio_ready_track(p_song uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.id from public.radio_tracks t join public.songs s on s.id = t.song_id
  where t.song_id = p_song and t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null order by t.created_at desc limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.song_radio_ready(p_song uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.radio_tracks t join public.songs s on s.id = t.song_id
    where t.song_id = p_song and t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null);
$function$
;

CREATE OR REPLACE FUNCTION public.radio_channel_pool(p_channel text)
 RETURNS TABLE(track_id uuid, genres text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  where t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null and not public.radio_held(s.id)
    and case c.pool
      when 'curator_picks' then public.curator_pick_song(s.id)
      when 'human_label' then s.ai_level = 'no_ai'
      when 'featured' then exists (select 1 from public.featured_adds f where f.song_id = s.id and f.removed_at is null and f.user_id = s.owner_id)
      else public.radio_genres_match(s.genres, c.genres) end;
$function$
;

CREATE OR REPLACE FUNCTION public.embed_track_ok(p_track uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.radio_tracks t
    join public.songs s on s.id = t.song_id
    join public.artist_permissions a on a.user_id = s.owner_id and a.site_player
    where t.id = p_track and t.status = 'active' and public.radio_track_cleared(t) and s.hidden_at is null);
$function$
;

CREATE OR REPLACE FUNCTION public.embed_song(p_song uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', s.id, 'title', s.title, 'handle', p.handle::text, 'artist', coalesce(nullif(btrim(p.display_name), ''), p.handle::text),
    'made_with', s.made_with, 'model_version', s.model_version, 'ai_level', s.ai_level,
    'explicit', coalesce(t.explicit, false),
    'plays', t.id is not null,
    'key', coalesce(t.car_r2_key, t.r2_key), 'duration_ms', t.duration_ms)
  from public.songs s
  join public.profiles p on p.id = s.owner_id
  left join lateral (
    select x.* from public.radio_tracks x where x.song_id = s.id and x.status = 'active' and public.embed_track_ok(x.id)
    order by x.created_at desc limit 1) t on true
  where s.id = p_song and s.hidden_at is null;
$function$
;

CREATE OR REPLACE FUNCTION public.version_file(p_song uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('key', coalesce(t.car_r2_key, t.r2_key), 'duration_ms', t.duration_ms) from public.radio_tracks t join public.songs s on s.id = t.song_id
  where t.song_id = p_song and t.status = 'active' and public.radio_track_cleared(t) and s.hidden_at is null order by t.created_at desc limit 1;
$function$
;

CREATE OR REPLACE FUNCTION game_private.pool()
 RETURNS TABLE(song_id uuid, owner_id uuid, track_id uuid, duration_ms integer, hook_start_ms integer, hook_len_ms integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select distinct on (s.id) s.id, s.owner_id, t.id, t.duration_ms, s.hook_start_ms, s.hook_len_ms
  from public.songs s
  join public.radio_tracks t on t.song_id = s.id
  where s.ai_level is not null and s.hidden_at is null and not s.game_opt_out
    and t.status = 'active' and public.radio_track_cleared(t)
    and coalesce(t.duration_ms, 0) >= 15000
  order by s.id, t.created_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.car_song_item(p_track radio_tracks, p_title text, p_handle text, p_display text, p_liked boolean)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'song_id', p_track.song_id,
    'track_id', p_track.id,
    'title', p_title,
    'handle', p_handle,
    'display_name', p_display,
    'duration_ms', p_track.duration_ms,
    'explicit', p_track.explicit,
    'audio_path', '/radio/audio/' || substr(p_track.r2_key, 7),
    'car_audio_path', case when p_track.car_r2_key is null then null else '/radio/audio/' || substr(p_track.car_r2_key, 7) end,
    'content_type', p_track.content_type,
    'art_path', '/og/song/' || p_track.song_id || '.png',
    'cover_url', (select s.cover_url from public.songs s where s.id = p_track.song_id),
    'liked', coalesce(p_liked, false));
$function$
;

CREATE OR REPLACE FUNCTION public.car_songs(p_scope text, p_arg text DEFAULT NULL::text, p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_limit int := least(200, greatest(1, coalesce(p_limit, 100)));
  v_arg text := nullif(btrim(left(coalesce(p_arg, ''), 200)), '');
  v_words text[];
  v_out jsonb;
begin
  if p_scope = 'liked' then
    if v_uid is null then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name, true) as item, l.created_at as ord
      from public.song_likes l
      join public.songs s on s.id = l.song_id
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active' and public.radio_track_cleared(t)
      left join public.profiles pr on pr.id = s.owner_id
      where l.user_id = v_uid
      order by l.created_at desc
      limit v_limit) x;

  elsif p_scope = 'playlist' then
    if v_arg is null or v_arg !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return '[]'::jsonb; end if;
    if not exists (select 1 from public.playlists p where p.id = v_arg::uuid) then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.pos, x.added), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             ps.position as pos, ps.added_at as added
      from public.playlist_songs ps
      join public.songs s on s.id = ps.song_id
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active' and public.radio_track_cleared(t)
      left join public.profiles pr on pr.id = s.owner_id
      where ps.playlist_id = v_arg::uuid
      order by ps.position, ps.added_at
      limit v_limit) x;

  elsif p_scope = 'creator' then
    if v_arg is null then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             s.created_at as ord
      from public.profiles pr
      join public.songs s on s.owner_id = pr.id
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active' and public.radio_track_cleared(t)
      where lower(pr.handle::text) = lower(ltrim(v_arg, '@'))
      order by s.created_at desc
      limit v_limit) x;

  elsif p_scope = 'search' then
    if v_arg is null then return '[]'::jsonb; end if;
    -- every word must appear in the title, the handle or the display name (up to 6 words)
    select coalesce(array_agg(replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_')), '{}')
    into v_words
    from (select w from unnest(regexp_split_to_array(lower(ltrim(v_arg, '@')), '\s+')) w where w <> '' limit 6) z;
    if cardinality(v_words) = 0 then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             t.created_at as ord
      from public.radio_tracks t
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = s.owner_id
      where t.status = 'active' and public.radio_track_cleared(t)
        and not exists (
          select 1 from unnest(v_words) w
          where not (lower(s.title) like '%' || w || '%'
                  or lower(coalesce(pr.handle::text, '')) like '%' || w || '%'
                  or lower(coalesce(pr.display_name, '')) like '%' || w || '%'))
      order by t.created_at desc
      limit v_limit) x;

  elsif p_scope = 'new' then
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             t.created_at as ord
      from public.radio_tracks t
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = s.owner_id
      where t.status = 'active' and public.radio_track_cleared(t)
      order by t.created_at desc
      limit v_limit) x;

  else
    raise exception 'Unknown list: use liked, playlist, creator, search or new';
  end if;
  return v_out;
end $function$
;

CREATE OR REPLACE FUNCTION public.car_playlists()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'playable_count', (
      select count(distinct ps.song_id) from public.playlist_songs ps
      join public.radio_tracks t on t.song_id = ps.song_id and t.status = 'active'
      where ps.playlist_id = p.id)) order by p.created_at desc), '[]'::jsonb)
  from public.playlists p
  where p.owner_id = (select auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.radio_song_json(p_song uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', s.id, 'title', s.title, 'cover_url', s.cover_url, 'made_with', s.made_with, 'model_version', s.model_version, 'ai_level', s.ai_level, 'owner_id', s.owner_id,
    'handle', p.handle::text, 'display_name', p.display_name,
    'duration_ms', (select t.duration_ms from public.radio_tracks t where t.song_id = s.id and t.status = 'active' order by t.created_at desc limit 1))
  from public.songs s join public.profiles p on p.id = s.owner_id where s.id = p_song and s.hidden_at is null;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_mod_resolve(p_kind text, p_target uuid, p_action text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), '');
  v_status text; v_n int := 0; v_m int; v_t record;
begin
  perform public.admin_need('moderate');
  if p_kind is null or p_kind not in ('song','comment','post','profile','chat','radio_track','other') then
    raise exception 'That kind of report is not one ONUS knows';
  end if;
  if p_action is null or p_action not in ('dismiss','hide','unhide','remove_file') then
    raise exception 'Pick dismiss, hide, unhide or remove file';
  end if;
  if p_target is null then raise exception 'Pick what to review'; end if;
  if p_action in ('hide','unhide') and p_kind in ('profile','other')
     and not (p_kind = 'other' and p_action = 'hide' and exists (select 1 from public.swap_reviews sr where sr.id = p_target and sr.hidden_at is not null)) then
    raise exception 'This kind of report can only be dismissed. To stop a person, ban them on the Users page';
  end if;
  if p_action = 'remove_file' and p_kind not in ('radio_track','song') then
    raise exception 'Only song files can be removed';
  end if;

  if p_action in ('hide','unhide') then
    if p_kind = 'song' then
      update public.songs set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That song was not found'; end if;
      if p_action = 'hide' then
        for v_t in select id from public.radio_tracks where song_id = p_target and status = 'active' loop
          perform public.radio_cut(v_t.id);
        end loop;
      end if;
    elsif p_kind = 'comment' then
      update public.comments set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That comment was not found'; end if;
    elsif p_kind = 'post' then
      update public.posts set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That post was not found'; end if;
    elsif p_kind = 'chat' then
      update public.chat_messages set hidden_by_mod = (p_action = 'hide') where id = p_target;
      if not found then raise exception 'That message was not found'; end if;
    elsif p_kind = 'radio_track' then
      if p_action = 'hide' then
        update public.radio_tracks set status = 'hidden' where id = p_target and status = 'active';
      else
        update public.radio_tracks set status = 'active' where id = p_target and status = 'hidden';
      end if;
      if not exists (select 1 from public.radio_tracks where id = p_target) then raise exception 'That song file was not found'; end if;
    end if;
  elsif p_action = 'remove_file' then
    if p_kind = 'radio_track' then
      update public.radio_tracks set status = 'removed' where id = p_target and status <> 'removed';
      if not exists (select 1 from public.radio_tracks where id = p_target) then raise exception 'That song file was not found'; end if;
    else
      update public.radio_tracks set status = 'removed' where song_id = p_target and status <> 'removed';
    end if;
  end if;

  v_status := case when p_action in ('dismiss','unhide') then 'dismissed' else 'actioned' end;
  if p_kind = 'chat' then
    update public.chat_reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where message_id = p_target and status = 'open';
    get diagnostics v_n = row_count;
  elsif p_kind = 'radio_track' then
    update public.radio_reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where track_id = p_target and status = 'open';
    get diagnostics v_n = row_count;
  else
    update public.reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where target_id = p_target and status = 'open'
      and case when p_kind = 'other' then target_type not in ('song','comment','post','profile') else target_type = p_kind end;
    get diagnostics v_n = row_count;
    if p_kind = 'song' and p_action = 'remove_file' then
      update public.radio_reports set status = 'actioned', reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
      where status = 'open' and track_id in (select id from public.radio_tracks where song_id = p_target);
      get diagnostics v_m = row_count;
      v_n := v_n + v_m;
    end if;
  end if;
  perform public.admin_log('mod.' || p_action, p_kind, p_target::text, jsonb_build_object('note', v_note, 'reports', v_n));
end $function$
;

CREATE OR REPLACE FUNCTION public.profile_picture_url(p_key text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select 'https://onus.social/api/picture/' || substr(p_key, 6)
$function$
;

CREATE OR REPLACE FUNCTION public.profile_pictures_purged(p_keys text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_n integer;
begin
  if auth.uid() is null then return 0; end if;
  update public.profile_pictures set purged_at = now()
  where r2_key = any(coalesce(p_keys, '{}')) and not in_use and purged_at is null and (owner_id = auth.uid() or public.admin_can('moderate'));
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.delete_my_account(p_handle text)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_handle text;
  v_typed text := lower(btrim(coalesce(p_handle, '')));
  v_keys text[];
begin
  if v_uid is null then
    raise exception 'Sign in to delete your account.';
  end if;
  select p.handle into v_handle from public.profiles p where p.id = v_uid;
  if v_typed like '@%' then v_typed := substr(v_typed, 2); end if;
  if v_handle is null or v_typed <> lower(v_handle) then
    raise exception 'Type your handle exactly as it shows to confirm.';
  end if;
  if exists (select 1 from public.admin_roles r where r.user_id = v_uid and r.role = 'owner')
     or exists (select 1 from public.radio_admins a where a.user_id = v_uid) then
    raise exception 'This is an ONUS owner account, so it can''t be deleted here. Hand the owner role to someone else in the admin console first.';
  end if;

  select coalesce(array_agg(distinct k) filter (where k is not null), '{}') into v_keys
  from (
    select t.r2_key as k from public.radio_tracks t
      where t.uploader_id = v_uid or t.song_id in (select s.id from public.songs s where s.owner_id = v_uid)
    union all
    select t.car_r2_key from public.radio_tracks t
      where t.uploader_id = v_uid or t.song_id in (select s.id from public.songs s where s.owner_id = v_uid)
    union all
    select c.r2_key from public.collab_takes c
      where c.author_id = v_uid or c.room_id in (select r.id from public.collab_rooms r where r.owner_id = v_uid)
    union all
    select pp.r2_key from public.profile_pictures pp where pp.owner_id = v_uid and pp.purged_at is null
  ) keys
  where k ~ '^((radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)|pics/[0-9a-f]{32}\.jpg)$';

  insert into public.account_deleted_files (r2_key, account_id)
  select k, v_uid from unnest(v_keys) k
  on conflict (r2_key) do nothing;

  delete from auth.users u where u.id = v_uid;
  return v_keys;
end $function$
;

CREATE OR REPLACE FUNCTION public.account_files_purged(p_keys text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_n integer;
begin
  if v_uid is null then return 0; end if;
  if exists (select 1 from auth.users u where u.id = v_uid) then return 0; end if;
  delete from public.account_deleted_files f where f.account_id = v_uid and f.r2_key = any(coalesce(p_keys, '{}'));
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify(p_user uuid, p_actor uuid, p_kind text, p_song uuid DEFAULT NULL::uuid, p_post uuid DEFAULT NULL::uuid, p_topic uuid DEFAULT NULL::uuid, p_request uuid DEFAULT NULL::uuid, p_collab uuid DEFAULT NULL::uuid, p_recipe uuid DEFAULT NULL::uuid, p_lineup uuid DEFAULT NULL::uuid, p_case uuid DEFAULT NULL::uuid, p_seal uuid DEFAULT NULL::uuid, p_relay uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_user is null or p_user = p_actor then return; end if;
  insert into public.notifications(user_id, actor_id, kind, song_id, post_id, topic_id, request_id, collab_id,
                                   recipe_id, lineup_id, case_id, seal_id, relay_id)
  values (p_user, p_actor, p_kind, p_song, p_post, p_topic, p_request, p_collab, p_recipe, p_lineup, p_case, p_seal, p_relay);
end $function$
;

CREATE OR REPLACE FUNCTION public.song_file_allowance()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_used int;
begin
  if v_uid is null then raise exception 'Sign in to add a song file'; end if;
  if public.radio_is_admin() then return 1000000; end if;
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  return greatest(0, 20 - v_used);
end $function$
;

create trigger songs_cover_reset before update of suno_url on public.songs for each row execute function public.songs_cover_reset();
create trigger songs_set_suno_id before insert or update of suno_url on public.songs for each row execute function public.songs_set_suno_id();
create trigger radio_tracks_guard before delete or update on public.radio_tracks for each row execute function public.radio_tracks_guard();
create trigger radio_tracks_provenance_clear after update of status on public.radio_tracks for each row execute function public.radio_tracks_provenance_clear();
create trigger radio_tracks_share_lyrics after insert or update of status, on_radio on public.radio_tracks for each row execute function public.radio_tracks_share_lyrics();
alter table public.songs enable row level security; alter table public.radio_tracks enable row level security; alter table public.profiles enable row level security;
create policy "songs read" on public.songs for select using (true);
create policy "songs insert own" on public.songs for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "songs update own" on public.songs for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "songs delete own" on public.songs for delete to authenticated using (owner_id = (select auth.uid()));
create policy "radio_tracks read" on public.radio_tracks for select using (status = 'active' or uploader_id = (select auth.uid()));
create policy "profiles read" on public.profiles for select using (true);
grant select on public.songs, public.radio_tracks, public.profiles, public.song_likes, public.playlists, public.playlist_songs to anon, authenticated;
grant insert, update, delete on public.songs to authenticated;

-- Six people: 1 to 4 make songs, 5 moderates, 6 owns ONUS (an ONUS admin).
insert into auth.users select ('00000000-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 6) n;
insert into public.profiles (id, handle, created_at) select id, 'demo_' || right(id::text, 1), now() - interval '90 days' from auth.users;
insert into public.admin_roles values ('00000000-0000-4000-8000-000000000005', 'moderator'), ('00000000-0000-4000-8000-000000000006', 'owner');
insert into public.radio_admins values ('00000000-0000-4000-8000-000000000006');
insert into public.artist_permissions select id, right(id::text, 1) in ('1', '6') from public.profiles;
-- What is there today: every mix of status, on or off the radio, confirmed, in its grace time or not, labels and genres.
insert into public.songs (id, owner_id, suno_url, title, genres, ai_level, created_at, cover_url, radio_ok, hidden_at)
  select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, ('00000000-0000-4000-8000-00000000000' || (1 + n % 3))::uuid,
    case when n % 7 <> 0 then 'https://suno.com/song/20000000-0000-4000-8000-' || lpad(n::text, 12, '0') end, 'Demo ' || n,
    case n % 3 when 0 then '{Metal}' when 1 then '{Folk,Metal}' else '{Folk}' end::text[], (array['ai_generated', 'no_ai', null])[1 + n % 3], now() - make_interval(days => 60 - n % 50),
    case when n % 4 = 0 then 'https://cdn2.suno.ai/image_' || n || '.jpeg' end, n % 11 <> 0, case when n % 13 = 0 then now() end from generate_series(1, 90) n;
insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms, rights_confirmed_at, status, on_radio, created_at, paid_download_confirmed_at, radio_grace_until, stream_license_at, stream_license_grace_until)
  select s.id, s.owner_id, 'radio/' || lpad(to_hex(n), 32, '0') || '.mp3', 'audio/mpeg', 1000, 180000, now(), (array['active', 'active', 'active', 'active', 'hidden', 'removed'])[1 + n % 6]::public.radio_track_status, n % 5 <> 0, s.created_at,
    case when n % 4 <> 1 then now() end, case when n % 8 = 1 then now() + interval '5 days' end, case when n % 9 <> 2 then now() end, case when n % 18 = 2 then now() + interval '5 days' end
  from (select s.*, right(s.id::text, 4)::int n from public.songs s) s where n <= 80;
insert into public.song_likes (song_id, user_id) select id, '00000000-0000-4000-8000-000000000001' from public.songs where right(id::text, 1) in ('2', '5', '7');
insert into public.featured_adds select id, owner_id, null from public.songs where right(id::text, 1) = '4';
