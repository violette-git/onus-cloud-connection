-- ONUS song files: every song page can carry the song's own audio file, for the coming ONUS Android
-- (and Android Auto) app, which can only play real files. A song file is a radio_tracks row: the
-- Late Night Radio upload flow already checks, stores and moderates these files.
--
-- Additive only:
--   radio_tracks.on_radio      the file also plays on Late Night Radio (existing rows: true, so they keep playing)
--   radio_tracks.explicit      the song has explicit lyrics
--   radio_tracks.car_r2_key    a smaller copy (about 128 kbps MP3) made in the uploader's browser, or null
--                              when the original is already a small MP3 (then the app plays the original)
--   radio_tracks.car_byte_size its size
--
-- The station (radio_extend, radio_now) now only schedules tracks that are active and on_radio.
-- Files that are active but not on the radio still play in the app and through /radio/audio/<key>.
--
-- RPCs:
--   song_file_allowance()                      uploads left in the last 24 hours (20)
--   song_file_add(...)                         called by the Pages worker with the uploader's token (HMAC ticket v2)
--   song_file_update(track, explicit, on_radio) the owner changes the two switches
--   song_file_remove(track)                    the owner removes the file; returns the storage keys to delete
--   car_songs(scope, arg, limit)               song lists for the app (liked, playlist, creator, search, new)
--   car_playlists()                            the caller's playlists with how many songs can play
--   car_like(song, on)                         like or unlike a song (song_likes and its rules)

alter table public.radio_tracks
  add column if not exists on_radio boolean not null default true,
  add column if not exists explicit boolean not null default false,
  add column if not exists car_r2_key text unique check (car_r2_key is null or car_r2_key ~ '^radio/[0-9a-f]{32}\.(mp3|m4a)$'),
  add column if not exists car_byte_size integer check (car_byte_size is null or car_byte_size between 1 and 20971520);
alter table public.radio_tracks
  add constraint radio_tracks_car_pair check ((car_r2_key is null) = (car_byte_size is null));
comment on column public.radio_tracks.on_radio is 'True when this song file also plays on Late Night Radio. False keeps it for the ONUS app only.';
comment on column public.radio_tracks.explicit is 'The uploader marked the song as having explicit lyrics.';
comment on column public.radio_tracks.car_r2_key is 'R2 key of a smaller MP3 copy (about 128 kbps) for phones and cars, or null when the original is small enough.';
create index if not exists radio_tracks_on_air_idx on public.radio_tracks(status) where status = 'active' and on_radio;

-- =====================================================================
-- The station: only active tracks that are on the radio
-- =====================================================================
create or replace function public.radio_extend(p_now timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_n int; v_window int; v_end timestamptz; v_items int; v_gap boolean; i int := 0;
  v_track public.radio_tracks%rowtype; v_title text; v_handle text;
  v_prev_title text; v_prev_handle text; v_last_line text;
  v_seed bigint; v_roll int; v_kind text; v_count int; v_pick int;
  v_line_id text; v_line text; v_words int; v_host_ms int;
begin
  select count(*) into v_n from public.radio_tracks where status = 'active' and on_radio;
  if v_n = 0 then return; end if;
  v_window := floor(v_n * 0.75)::int;
  loop
    select max(ends_at) into v_end from public.radio_plays;
    select count(*) into v_items from public.radio_plays where ends_at > p_now;
    exit when v_items >= 8 and v_end >= p_now + interval '20 minutes';
    exit when i >= 40;
    i := i + 1;
    v_gap := v_end is null or v_end < p_now - interval '2 minutes';
    v_end := greatest(coalesce(v_end, p_now), p_now);

    select t.* into v_track from public.radio_tracks t
    where t.status = 'active' and t.on_radio
      and t.id not in (
        select r.track_id from (
          select p.track_id from public.radio_plays p where p.kind = 'song' order by p.starts_at desc limit v_window
        ) r)
    order by random() limit 1;
    if not found then
      select t.* into v_track from public.radio_tracks t where t.status = 'active' and t.on_radio order by random() limit 1;
    end if;
    select s.title, pr.handle into v_title, v_handle
    from public.songs s left join public.profiles pr on pr.id = v_track.uploader_id
    where s.id = v_track.song_id;

    v_prev_title := null; v_prev_handle := null;
    if not v_gap then
      select s.title, pr.handle into v_prev_title, v_prev_handle
      from public.radio_plays p
      join public.radio_tracks t on t.id = p.track_id
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = t.uploader_id
      where p.kind = 'song' and p.ends_at <= v_end
      order by p.starts_at desc limit 1;
    end if;

    v_seed := hashtextextended(v_track.id::text || '@' || floor(extract(epoch from v_end))::bigint::text, 0);
    v_roll := ((v_seed % 100) + 100) % 100;
    if v_gap then
      v_kind := 'sign_on';
    elsif v_track.is_first_upload and not exists (
      select 1 from public.radio_plays p where p.track_id = v_track.id and p.kind = 'song') then
      v_kind := 'first_upload';
    elsif v_roll < 45 then v_kind := 'intro';
    elsif v_roll < 65 then v_kind := case when v_prev_title is null then 'intro' else 'outro' end;
    elsif v_roll < 82 then v_kind := 'station_id';
    else v_kind := 'late';
    end if;

    select p.host_line_id into v_last_line from public.radio_plays p where p.kind = 'host' order by p.starts_at desc limit 1;
    select count(*) into v_count from public.radio_host_lines where kind = v_kind;
    v_pick := (((v_seed / 100) % v_count) + v_count) % v_count;
    select l.id, l.line into v_line_id, v_line from public.radio_host_lines l
    where l.kind = v_kind order by l.id offset v_pick limit 1;
    if v_line_id is not distinct from v_last_line and v_count > 1 then
      select l.id, l.line into v_line_id, v_line from public.radio_host_lines l
      where l.kind = v_kind order by l.id offset ((v_pick + 1) % v_count) limit 1;
    end if;
    v_line := public.radio_render(v_line, v_title, v_handle, v_prev_title, v_prev_handle);
    v_words := coalesce(array_length(regexp_split_to_array(btrim(v_line), '\s+'), 1), 1);
    v_host_ms := least(14000, greatest(4500, 1800 + v_words * 420));

    insert into public.radio_plays (kind, track_id, starts_at, ends_at, host_line, host_line_id)
    values ('host', v_track.id, v_end, v_end + make_interval(secs => v_host_ms / 1000.0), v_line, v_line_id);
    insert into public.radio_plays (kind, track_id, starts_at, ends_at)
    values ('song', v_track.id, v_end + make_interval(secs => v_host_ms / 1000.0),
            v_end + make_interval(secs => (v_host_ms + v_track.duration_ms) / 1000.0));
  end loop;

  delete from public.radio_plays where ends_at < p_now - interval '30 days';
end $$;

-- radio_now(): items' track object gains explicit and car_audio_key (null when there is no car copy).
create or replace function public.radio_now() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_now timestamptz := now(); v_items int; v_end timestamptz; v_n int; v_out jsonb;
begin
  select count(*) into v_n from public.radio_tracks where status = 'active' and on_radio;
  if v_n > 0 then
    select count(*), max(ends_at) into v_items, v_end from public.radio_plays where ends_at > v_now;
    if v_items < 5 or v_end is null or v_end < v_now + interval '10 minutes' then
      perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
      perform public.radio_extend(v_now);
    end if;
  end if;

  with items as (
    select p.id, p.kind, p.starts_at, p.ends_at, coalesce(p.host_generated, p.host_line) as line,
           t.id as track_id, t.song_id, t.r2_key, t.car_r2_key, t.content_type, t.duration_ms, t.is_first_upload,
           t.explicit, s.title, pr.handle
    from public.radio_plays p
    join public.radio_tracks t on t.id = p.track_id and t.status = 'active' and t.on_radio
    join public.songs s on s.id = t.song_id
    left join public.profiles pr on pr.id = t.uploader_id
    where p.ends_at > v_now
    order by p.starts_at
    limit 12
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id,
      'kind', i.kind,
      'starts_ms', floor(extract(epoch from i.starts_at) * 1000)::bigint,
      'ends_ms', floor(extract(epoch from i.ends_at) * 1000)::bigint,
      'line', case when i.kind = 'host' then i.line else (
        select coalesce(h.host_generated, h.host_line) from public.radio_plays h
        where h.kind = 'host' and h.track_id = i.track_id and h.ends_at = i.starts_at limit 1) end,
      'track', jsonb_build_object(
        'id', i.track_id, 'song_id', i.song_id, 'title', i.title, 'handle', i.handle,
        'audio_key', i.r2_key, 'car_audio_key', i.car_r2_key, 'content_type', i.content_type,
        'duration_ms', i.duration_ms, 'first_upload', i.is_first_upload, 'explicit', i.explicit)
    ) order by i.starts_at), '[]'::jsonb)
  into v_out from items i;

  return jsonb_build_object(
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'on_air', jsonb_array_length(v_out) > 0,
    'track_count', v_n,
    'host', jsonb_build_object('name', 'Vesper'),
    'items', v_out);
end $$;

-- A track leaves the air when it stops being active, or when it is taken off the radio.
create or replace function public.radio_tracks_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- A track joins the shuffle at once when it is added, restored or put back on the radio.
create or replace function public.radio_tracks_added() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'active' and new.on_radio then
    perform public.radio_replan();
  elsif tg_op = 'UPDATE' and new.status = 'active' and new.on_radio
        and (old.status is distinct from 'active' or not old.on_radio) then
    perform public.radio_replan();
  end if;
  return null;
end $$;
-- the existing trigger fires on status changes; this one adds on_radio changes
create trigger radio_tracks_on_radio after update of on_radio on public.radio_tracks
  for each row when (new.on_radio is distinct from old.on_radio)
  execute function public.radio_tracks_added();

-- =====================================================================
-- Song file uploads (called by the Pages worker with the uploader's own access token)
-- =====================================================================
create or replace function public.song_file_allowance() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_used int;
begin
  if v_uid is null then raise exception 'Sign in to add a song file'; end if;
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  return greatest(0, 20 - v_used);
end $$;

-- p_ticket is hex HMAC-SHA256 by the worker, with the shared upload secret, over
-- 'v2|uid|song|key|content_type|bytes|duration_ms|car_key|car_bytes|explicit|on_radio|expires'
-- (car_key and car_bytes empty when there is no car copy; explicit and on_radio as 1 or 0).
create or replace function public.song_file_add(
  p_song uuid, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer,
  p_car_key text, p_car_bytes integer, p_explicit boolean, p_on_radio boolean,
  p_rights boolean, p_expires bigint, p_ticket text
) returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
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
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  if v_used >= 20 then raise exception 'You can add 20 song files a day. Try again tomorrow'; end if;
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
end $$;

-- The owner changes the explicit and radio switches (null leaves a switch as it is).
create or replace function public.song_file_update(p_track uuid, p_explicit boolean default null, p_on_radio boolean default null)
returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype; v_first boolean;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_row from public.radio_tracks where id = p_track for update;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can change it'; end if;
  if v_row.status = 'removed' then raise exception 'This song file was removed'; end if;
  -- the first time any of their songs goes on the radio, the host welcomes them
  v_first := v_row.is_first_upload;
  if p_on_radio is true and not v_row.on_radio then
    v_first := not exists (select 1 from public.radio_tracks where uploader_id = v_uid and on_radio and id <> p_track)
      and not exists (select 1 from public.radio_plays where track_id = p_track and kind = 'song');
  end if;
  update public.radio_tracks
  set explicit = coalesce(p_explicit, explicit),
      on_radio = coalesce(p_on_radio, on_radio),
      is_first_upload = v_first
  where id = p_track
  returning * into v_row;
  return v_row;
end $$;

-- The owner removes the file (from the app and the radio). Returns every storage key so the worker
-- can delete the files.
create or replace function public.song_file_remove(p_track uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_row from public.radio_tracks where id = p_track;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can remove it'; end if;
  if v_row.status <> 'removed' then
    update public.radio_tracks set status = 'removed' where id = p_track;
  end if;
  return array_remove(array[v_row.r2_key, v_row.car_r2_key], null);
end $$;

-- =====================================================================
-- The ONUS app (Android and Android Auto). Security invoker: the tables' own rules apply.
-- Every item: {song_id, track_id, title, handle, display_name, duration_ms, explicit, audio_path,
--   car_audio_path, content_type, art_path, liked}. content_type is the original file's; the car copy is
--   always audio/mpeg. Only songs with an active file appear (on the radio or not).
-- =====================================================================
create or replace function public.car_song_item(p_track public.radio_tracks, p_title text, p_handle text, p_display text, p_liked boolean)
returns jsonb language sql immutable set search_path = '' as $$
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
    'liked', coalesce(p_liked, false));
$$;

create or replace function public.car_songs(p_scope text, p_arg text default null, p_limit integer default 100)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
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
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active'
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
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active'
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
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active'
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
      where t.status = 'active'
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
      where t.status = 'active'
      order by t.created_at desc
      limit v_limit) x;

  else
    raise exception 'Unknown list: use liked, playlist, creator, search or new';
  end if;
  return v_out;
end $$;

-- The caller's own playlists (ONUS has no saved or followed playlists yet), newest first.
create or replace function public.car_playlists() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'playable_count', (
      select count(distinct ps.song_id) from public.playlist_songs ps
      join public.radio_tracks t on t.song_id = ps.song_id and t.status = 'active'
      where ps.playlist_id = p.id)) order by p.created_at desc), '[]'::jsonb)
  from public.playlists p
  where p.owner_id = (select auth.uid());
$$;

-- Like (p_on true) or unlike a song as the caller. Returns whether the caller now likes it.
create or replace function public.car_like(p_song uuid, p_on boolean) returns boolean
language plpgsql volatile security invoker set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in to like songs'; end if;
  if p_song is null or not exists (select 1 from public.songs where id = p_song) then raise exception 'That song is not on ONUS'; end if;
  if p_on is true then
    insert into public.song_likes (song_id, user_id) values (p_song, v_uid) on conflict do nothing;
  elsif p_on is false then
    delete from public.song_likes where song_id = p_song and user_id = v_uid;
  end if;
  return exists (select 1 from public.song_likes where song_id = p_song and user_id = v_uid);
end $$;

-- =====================================================================
-- Privileges
-- =====================================================================
revoke all on function public.song_file_allowance() from public, anon;
revoke all on function public.song_file_add(uuid, text, text, integer, integer, text, integer, boolean, boolean, boolean, bigint, text) from public, anon;
revoke all on function public.song_file_update(uuid, boolean, boolean) from public, anon;
revoke all on function public.song_file_remove(uuid) from public, anon;
revoke all on function public.car_song_item(public.radio_tracks, text, text, text, boolean) from public;
revoke all on function public.car_songs(text, text, integer) from public;
revoke all on function public.car_playlists() from public, anon;
revoke all on function public.car_like(uuid, boolean) from public, anon;
grant execute on function public.song_file_allowance() to authenticated;
grant execute on function public.song_file_add(uuid, text, text, integer, integer, text, integer, boolean, boolean, boolean, bigint, text) to authenticated;
grant execute on function public.song_file_update(uuid, boolean, boolean) to authenticated;
grant execute on function public.song_file_remove(uuid) to authenticated;
grant execute on function public.car_song_item(public.radio_tracks, text, text, text, boolean) to authenticated, anon;
grant execute on function public.car_songs(text, text, integer) to anon, authenticated;
grant execute on function public.car_playlists() to authenticated;
grant execute on function public.car_like(uuid, boolean) to authenticated;
