-- Song covers from Suno, automatically.
--
-- When a song is added (and, lazily, when a song without a checked cover is shown) the ONUS Pages
-- worker (POST /api/song-cover/<song id>, src/cover/route.ts) opens the song's public suno.com/song/<id>
-- page once, reads its og:image (or twitter:image), and keeps it only when it is an https image on
-- Suno's own image host (cdn.suno.ai, cdn1.suno.ai, cdn2.suno.ai ...). Every page that shows song art
-- then shows that cover, and falls back to the generated plate when there is none.
--
-- Additive only:
--   songs.cover_url          text, null until a cover is found (check: Suno image host only)
--   songs.cover_checked_at   timestamptz, when the worker last looked (at most once a day per song)
--   song_cover_claim(...)    worker only: marks a song as being checked, returns its Suno id when due
--   song_cover_set(...)      worker only: stores a found cover when the song has none
--   radio_now()              same output plus track.cover_url
--   car_song_item(...)       same output plus cover_url (now stable, it reads songs)
--   songs_cover_reset        trigger: a changed Suno link clears the cover so it is looked up again
--
-- The two worker functions are callable with the publishable key, but each call must carry a ticket:
-- hex HMAC-SHA256 with the radio upload secret (radio_private.settings 'upload_secret', the same value
-- as the worker's RADIO_UPLOAD_SECRET), so nobody but the worker can claim or set a cover.
-- RLS on songs is unchanged: everyone reads, owners update their own rows (an owner can clear the cover,
-- and the check below keeps any cover on Suno's image host).

alter table public.songs add column if not exists cover_url text;
alter table public.songs add column if not exists cover_checked_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'songs_cover_url_suno_image') then
    alter table public.songs add constraint songs_cover_url_suno_image check (
      cover_url is null or (
        char_length(cover_url) <= 400
        and cover_url ~ '^https://cdn[0-9]?\.suno\.ai/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$'
        and cover_url !~ '\.\.'
      )
    );
  end if;
end $$;

comment on column public.songs.cover_url is 'Cover image from the song''s public Suno page (og:image), Suno image host only. Null: use the generated plate.';
comment on column public.songs.cover_checked_at is 'When the ONUS worker last looked for the Suno cover (at most once a day per song).';

-- p_expires: epoch seconds, at most 5 minutes ahead.
-- p_ticket: hex HMAC-SHA256 over 'cover-claim|v1|<song>|<expires>' with the upload secret.
-- Returns the song's Suno id when a check is due (and marks it checked now), else null.
create or replace function public.song_cover_claim(p_song uuid, p_expires bigint, p_ticket text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_secret text; v_expect text; v_id text;
begin
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Covers are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 300 then
    raise exception 'This cover check expired';
  end if;
  v_expect := encode(extensions.hmac(format('cover-claim|v1|%s|%s', p_song, p_expires), v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This cover check could not be verified'; end if;

  update public.songs s set cover_checked_at = now()
  where s.id = p_song
    and s.cover_url is null
    and s.suno_song_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (s.cover_checked_at is null or s.cover_checked_at < now() - interval '1 day')
  returning lower(s.suno_song_id) into v_id;
  return v_id;
end $$;

-- p_ticket: hex HMAC-SHA256 over 'cover-set|v1|<song>|<url>|<expires>' with the upload secret.
-- Sets the cover only when the song has none and the URL is on Suno's image host. True when stored.
create or replace function public.song_cover_set(p_song uuid, p_url text, p_expires bigint, p_ticket text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_secret text; v_expect text; v_n int;
begin
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Covers are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 300 then
    raise exception 'This cover check expired';
  end if;
  v_expect := encode(extensions.hmac(format('cover-set|v1|%s|%s|%s', p_song, p_url, p_expires), v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This cover check could not be verified'; end if;
  if p_url is null or char_length(p_url) > 400
     or p_url !~ '^https://cdn[0-9]?\.suno\.ai/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$'
     or p_url ~ '\.\.' then
    return false;
  end if;
  update public.songs set cover_url = p_url, cover_checked_at = now()
  where id = p_song and cover_url is null;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

revoke all on function public.song_cover_claim(uuid, bigint, text) from public;
revoke all on function public.song_cover_set(uuid, text, bigint, text) from public;
grant execute on function public.song_cover_claim(uuid, bigint, text) to anon, authenticated, service_role;
grant execute on function public.song_cover_set(uuid, text, bigint, text) to anon, authenticated, service_role;

-- Car lists: same keys as before plus cover_url. Same signature; stable now because it reads songs.
create or replace function public.car_song_item(p_track public.radio_tracks, p_title text, p_handle text, p_display text, p_liked boolean)
returns jsonb
language sql
stable
set search_path to ''
as $function$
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
$function$;

-- Radio schedule: same output as before plus track.cover_url.
create or replace function public.radio_now()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
           t.explicit, s.title, s.cover_url, pr.handle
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
        'duration_ms', i.duration_ms, 'first_upload', i.is_first_upload, 'explicit', i.explicit,
        'cover_url', i.cover_url)
    ) order by i.starts_at), '[]'::jsonb)
  into v_out from items i;

  return jsonb_build_object(
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'on_air', jsonb_array_length(v_out) > 0,
    'track_count', v_n,
    'host', jsonb_build_object('name', 'Vesper'),
    'items', v_out);
end $function$;

-- A song whose Suno link changes gets its cover looked up again.
create or replace function public.songs_cover_reset()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.suno_url is distinct from old.suno_url then
    new.cover_url := null;
    new.cover_checked_at := null;
  end if;
  return new;
end $function$;

drop trigger if exists songs_cover_reset on public.songs;
create trigger songs_cover_reset before update of suno_url on public.songs
  for each row execute function public.songs_cover_reset();
