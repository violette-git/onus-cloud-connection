-- ONUS Radio channels built from song genres (Dec 24 2026).
-- New: ONUS Experimental (freeform), ONUS Indie, ONUS Backroads and ONUS Human; Heavy, Beats and Drift
-- get tidier genre lists; Late Night also leans to Experimental songs.
-- A channel goes on the dial once it has enough songs (radio_channels.min_songs); until then it is left
-- out of radio_lineup() and asking for it plays the main station.
-- Titles: two versions of a song (a cover, a remix, an abridged cut) stay at least 3 songs apart.
--
-- Run once, in one transaction. A second run stops at the first create table, so the backup stays as it was.
-- Song genres are not changed here, and the schedule is not rebuilt here (radio_replan() is run after tagging).
-- Undo: supabase/tests/radio_genre_rebuild_undo.sql

-- ---------------------------------------------------------------- 1. backup
create table radio_private.backup_20261224_channels as select * from public.radio_channels;
create table radio_private.backup_20261224_blocks as select * from public.radio_blocks;
create table radio_private.backup_20261224_song_genres as select id, genres, style from public.songs;
alter table radio_private.backup_20261224_song_genres add primary key (id);
-- The functions exactly as they are live, for the undo.
create table radio_private.backup_20261224_functions as
select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as definition
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('radio_channel_pool', 'radio_resolve_channel', 'radio_extend_channel', 'radio_lineup', 'admin_health');
revoke all on radio_private.backup_20261224_channels, radio_private.backup_20261224_blocks,
  radio_private.backup_20261224_song_genres, radio_private.backup_20261224_functions from public, anon, authenticated;

-- The functions below replace the live ones: stop if live has a rule this file does not know about.
do $$
declare v_pool text; v_extend text;
begin
  select definition into v_pool from radio_private.backup_20261224_functions where signature like 'radio_channel_pool(%' or signature like 'public.radio_channel_pool(%';
  select definition into v_extend from radio_private.backup_20261224_functions where signature like 'radio_extend_channel(%' or signature like 'public.radio_extend_channel(%';
  if v_pool is null or position('radio_track_cleared(t) and s.radio_ok and s.hidden_at is null' in v_pool) = 0
     or v_extend is null or position('hb.human_only' in v_extend) = 0 then
    raise exception 'The radio functions changed shape; update this migration';
  end if;
end $$;

-- ---------------------------------------------------------------- 2. channel settings
alter table public.radio_channels add column min_songs int not null default 1;
alter table public.radio_channels add constraint radio_channels_min_songs_check check (min_songs between 1 and 100);
alter table public.radio_channels add column freeform boolean not null default false;
alter table public.radio_channels drop constraint if exists radio_channels_pool_check;
alter table public.radio_channels add constraint radio_channels_pool_check check (pool in ('genres', 'curator_picks', 'human_label'));
comment on column public.radio_channels.min_songs is 'The channel is on the dial once this many songs can play on it. The live channel is always on.';
comment on column public.radio_channels.freeform is 'Mix it up: prefer a next song that shares no genre with the last one (Experimental aside).';
comment on column public.radio_channels.pool is 'How the channel fills its pool: genres (match radio_channels.genres), curator_picks (songs a curator picked, plus challenge winners) or human_label (songs their artist labeled Human).';

-- ---------------------------------------------------------------- 3. pool
create or replace function public.radio_channel_pool(p_channel text)
returns table(track_id uuid, genres text[])
language sql stable security definer set search_path = '' as $$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  where t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null
    and case c.pool
      when 'curator_picks' then public.curator_pick_song(s.id)
      when 'human_label' then s.ai_level = 'no_ai'
      else public.radio_genres_match(s.genres, c.genres) end;
$$;

-- ---------------------------------------------------------------- 4. open channels
-- On the dial: enabled, and live or with enough songs.
create or replace function public.radio_channel_open(p_channel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.live or (select count(*) from public.radio_channel_pool(c.id)) >= c.min_songs
    from public.radio_channels c where c.id = p_channel and c.enabled), false);
$$;

-- The channel to play: the one asked for when it is open, else the live one, else the first open one.
create or replace function public.radio_resolve_channel(p_channel text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select c.id from public.radio_channels c where c.id = p_channel and public.radio_channel_open(c.id)),
    (select c.id from public.radio_channels c where c.live and c.enabled),
    (select c.id from public.radio_channels c where c.enabled and public.radio_channel_open(c.id) order by c.sort, c.id limit 1));
$$;

-- Same answer as before, open channels only. Each pool is counted once.
create or replace function public.radio_lineup()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_out jsonb;
begin
  with counted as materialized (
    select ch.*, (select count(*) from public.radio_channel_pool(ch.id)) as n
    from public.radio_channels ch where ch.enabled
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'live', c.live, 'sort', c.sort,
      'track_count', c.n,
      'blocks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', b.id, 'name', b.name, 'tagline', b.tagline, 'start_min', b.start_min, 'end_min', b.end_min,
          'days', to_jsonb(b.days), 'genres', to_jsonb(b.genres), 'lean', b.lean) order by b.start_min, b.id)
        from public.radio_blocks b where b.channel_id = c.id), '[]'::jsonb),
      'block_now', (select public.radio_block_json(x.id, x.name, x.tagline, x.starts_at, x.ends_at)
                    from public.radio_block_at(c.id, v_now) x),
      'block_next', public.radio_next_block(c.id, v_now)
    ) order by c.sort, c.id), '[]'::jsonb)
  into v_out from counted c where c.live or c.n >= c.min_songs;
  return jsonb_build_object('version', 1, 'station', 'ONUS Radio', 'tz', public.radio_tz(),
    'host', jsonb_build_object('name', 'Vesper'),
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'channels', v_out);
end $$;

-- The admin health page measures how far ahead the schedule runs: only channels that are on the dial count.
do $$
declare v_def text; v_new text;
begin
  select definition into v_def from radio_private.backup_20261224_functions where signature in ('admin_health()', 'public.admin_health()');
  if v_def is null then return; end if;
  v_new := replace(v_def, 'where c.enabled;', 'where c.enabled and public.radio_channel_open(c.id);');
  if v_new = v_def then raise notice 'admin_health() has another shape; left as it is'; return; end if;
  execute v_new;
end $$;

-- ---------------------------------------------------------------- 5. scheduler
-- The part of a title two versions of a song share: "Bounce Back On Boba (Cover)" gives bouncebackonboba.
-- Lower case, the text before the first "(", "[" or " - ", letters and digits only. A title that leaves
-- nothing that way uses its whole text, and an emoji-only title stays itself.
create or replace function public.radio_title_stem(p_title text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    nullif(regexp_replace((regexp_split_to_array(lower(coalesce(p_title, '')), '\(|\[| - '))[1], '[^[:alnum:]]+', '', 'g'), ''),
    nullif(regexp_replace(lower(coalesce(p_title, '')), '[^[:alnum:]]+', '', 'g'), ''),
    '~' || btrim(coalesce(p_title, '')));
$$;

-- As live, with the song choice in one query (title separation, freeform channels).
create or replace function public.radio_extend_channel(p_channel text, p_now timestamptz)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_n int; v_window int; v_end timestamptz; v_items int; v_gap boolean; i int := 0;
  v_track public.radio_tracks%rowtype; v_title text; v_handle text;
  v_prev_title text; v_prev_handle text; v_last_line text; v_last_block text;
  v_seed bigint; v_roll int; v_kind text; v_count int; v_pick int; v_night boolean;
  v_line_id text; v_line text; v_words int; v_host_ms int; v_station text;
  v_block record; v_lean boolean;
  v_freeform boolean; v_pick_id uuid; v_recent uuid[]; v_last3 uuid[]; v_last_stems text[]; v_prev_genres text[];
begin
  select c.name, c.freeform into v_station, v_freeform from public.radio_channels c where c.id = p_channel;
  if v_station is null then return; end if;
  select count(*) into v_n from public.radio_channel_pool(p_channel);
  if v_n = 0 then return; end if;
  v_window := floor(v_n * 0.75)::int;
  loop
    select max(ends_at) into v_end from public.radio_plays where channel_id = p_channel;
    select count(*) into v_items from public.radio_plays where channel_id = p_channel and ends_at > p_now;
    exit when v_items >= 8 and v_end >= p_now + interval '20 minutes';
    exit when i >= 40;
    i := i + 1;
    v_gap := v_end is null or v_end < p_now - interval '2 minutes';
    v_end := greatest(coalesce(v_end, p_now), p_now);

    select * into v_block from public.radio_block_at(p_channel, v_end);
    v_seed := hashtextextended(p_channel || '@' || floor(extract(epoch from v_end))::bigint::text, 0);
    v_lean := v_block.id is not null and v_block.lean > 0 and coalesce(cardinality(v_block.genres), 0) > 0
              and (((v_seed % 1000) + 1000) % 1000) < (v_block.lean * 1000);

    -- What played lately on this channel: the no-repeat window (newest first), and the last 3 songs' titles.
    select coalesce(array_agg(r.track_id order by r.starts_at desc), '{}') into v_recent from (
      select p.track_id, p.starts_at from public.radio_plays p
      where p.kind = 'song' and p.channel_id = p_channel
      order by p.starts_at desc limit v_window) r;
    select coalesce(array_agg(r.track_id order by r.starts_at desc), '{}'),
           coalesce(array_agg(public.radio_title_stem(s.title)), '{}')
    into v_last3, v_last_stems from (
      select p.track_id, p.starts_at from public.radio_plays p
      where p.kind = 'song' and p.channel_id = p_channel
      order by p.starts_at desc limit 3) r
    join public.radio_tracks t on t.id = r.track_id
    join public.songs s on s.id = t.song_id;
    v_prev_genres := '{}';
    if v_freeform and cardinality(v_last3) > 0 then
      select coalesce(array_agg(g), '{}') into v_prev_genres
      from public.radio_tracks t join public.songs s on s.id = t.song_id, unnest(s.genres) g
      where t.id = v_last3[1] and lower(btrim(g)) <> 'experimental';
    end if;

    v_pick_id := null;
    -- During a show of songs labeled Human, take one of those: not one of the last 3 songs if it can be
    -- helped, and not a title just heard.
    if v_block.id is not null and exists (select 1 from public.radio_blocks hb where hb.id = v_block.id and hb.human_only) then
      select pl.track_id into v_pick_id
      from public.radio_channel_pool(p_channel) pl
      join public.radio_tracks t on t.id = pl.track_id
      join public.songs hs on hs.id = t.song_id
      where hs.ai_level = 'no_ai'
      order by (pl.track_id = any(v_last3))::int, (public.radio_title_stem(hs.title) = any(v_last_stems))::int, random()
      limit 1;
    end if;
    -- Every other time, the best song in the pool, in this order:
    --   0  fits the show (when it leans now), outside the no-repeat window, title not just heard
    --   1  the same, any genre
    --   2  title not just heard, but inside the window: the one played longest ago
    --   3  outside the window, title just heard (tiny pools)
    --   4  anything, so the station never stops
    -- A freeform channel prefers, within a step, a song that shares no genre with the one before it.
    if v_pick_id is null then
      select c.track_id into v_pick_id from (
        select pl.track_id,
               v_lean and public.radio_genres_match(pl.genres, v_block.genres) as fits,
               coalesce(array_position(v_recent, pl.track_id), 0) as ago,
               public.radio_title_stem(s.title) = any(v_last_stems) as heard,
               v_freeform and cardinality(v_prev_genres) > 0 and public.radio_genres_match(pl.genres, v_prev_genres) as alike
        from public.radio_channel_pool(p_channel) pl
        join public.radio_tracks t on t.id = pl.track_id
        join public.songs s on s.id = t.song_id) c
      order by
        case when c.fits and c.ago = 0 and not c.heard then 0
             when c.ago = 0 and not c.heard then 1
             when not c.heard then 2
             when c.ago = 0 then 3
             else 4 end,
        c.ago desc, c.fits desc, c.alike, random()
      limit 1;
    end if;
    select t.* into v_track from public.radio_tracks t where t.id = v_pick_id;
    exit when v_track.id is null; -- the pool emptied meanwhile: plan nothing rather than an empty slot
    select s.title, pr.handle into v_title, v_handle
    from public.songs s left join public.profiles pr on pr.id = v_track.uploader_id
    where s.id = v_track.song_id;

    v_prev_title := null; v_prev_handle := null; v_last_block := null;
    if not v_gap then
      select s.title, pr.handle, p.block_id into v_prev_title, v_prev_handle, v_last_block
      from public.radio_plays p
      join public.radio_tracks t on t.id = p.track_id
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = t.uploader_id
      where p.kind = 'song' and p.channel_id = p_channel and p.ends_at <= v_end
      order by p.starts_at desc limit 1;
    end if;

    v_night := extract(hour from (v_end at time zone public.radio_tz())) < 6;
    v_roll := (((v_seed / 1000) % 100) + 100) % 100;
    if v_gap then
      v_kind := 'sign_on';
    elsif v_track.is_first_upload and not exists (
      select 1 from public.radio_plays p where p.track_id = v_track.id and p.kind = 'song') then
      v_kind := 'first_upload';
    elsif v_block.id is not null and v_prev_title is not null and v_last_block is distinct from v_block.id then
      v_kind := 'block_open';
    elsif v_roll < 45 then v_kind := 'intro';
    elsif v_roll < 65 then v_kind := case when v_prev_title is null then 'intro' else 'outro' end;
    elsif v_roll < 82 or not v_night then v_kind := 'station_id';
    else v_kind := 'late';
    end if;

    select p.host_line_id into v_last_line from public.radio_plays p
    where p.kind = 'host' and p.channel_id = p_channel order by p.starts_at desc limit 1;
    select count(*) into v_count from public.radio_host_lines l where l.kind = v_kind and (v_night or not l.night_only);
    if v_count = 0 then
      v_kind := 'intro';
      select count(*) into v_count from public.radio_host_lines l where l.kind = v_kind and (v_night or not l.night_only);
    end if;
    v_pick := (((v_seed / 100000) % v_count) + v_count) % v_count;
    select l.id, l.line into v_line_id, v_line from public.radio_host_lines l
    where l.kind = v_kind and (v_night or not l.night_only) order by l.id offset v_pick limit 1;
    if v_line_id is not distinct from v_last_line and v_count > 1 then
      select l.id, l.line into v_line_id, v_line from public.radio_host_lines l
      where l.kind = v_kind and (v_night or not l.night_only) order by l.id offset ((v_pick + 1) % v_count) limit 1;
    end if;
    v_line := replace(replace(v_line, '{station}', v_station), '{block}', coalesce(v_block.name, v_station));
    v_line := public.radio_render(v_line, v_title, v_handle, v_prev_title, v_prev_handle);
    v_words := coalesce(array_length(regexp_split_to_array(btrim(v_line), '\s+'), 1), 1);
    v_host_ms := least(14000, greatest(4500, 1800 + v_words * 420));

    insert into public.radio_plays (kind, track_id, starts_at, ends_at, host_line, host_line_id, channel_id, block_id)
    values ('host', v_track.id, v_end, v_end + make_interval(secs => v_host_ms / 1000.0), v_line, v_line_id, p_channel, v_block.id);
    insert into public.radio_plays (kind, track_id, starts_at, ends_at, channel_id, block_id)
    values ('song', v_track.id, v_end + make_interval(secs => v_host_ms / 1000.0),
            v_end + make_interval(secs => (v_host_ms + v_track.duration_ms) / 1000.0), p_channel, v_block.id);
  end loop;

  delete from public.radio_plays where channel_id = p_channel and ends_at < p_now - interval '30 days';
end $$;

-- ---------------------------------------------------------------- 6. channels
insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, pool, min_songs, freeform) values
  ('heavy', 'ONUS Heavy', 'Metal, rock and the loud stuff.', '{Metal,Rock,Punk,Hardcore}', false, true, 10, 'genres', 5, false),
  ('beats', 'ONUS Beats', 'Hip hop, R&B and soul.', '{Hip hop,Rap,R&B,Soul,Funk,Trap}', false, true, 20, 'genres', 5, false),
  ('drift', 'ONUS Drift', 'Electronic, house, lo-fi and ambient.', '{Electronic,House,Lo-fi,Ambient,Techno,Dance,Vaporwave}', false, true, 30, 'genres', 5, false)
on conflict (id) do update set genres = excluded.genres, min_songs = excluded.min_songs, updated_at = now();

insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, pool, min_songs, freeform) values
  ('experimental', 'ONUS Experimental', 'No format. Glitch, noise and songs that break the rules.', '{Experimental}', false, true, 5, 'genres', 5, true),
  ('indie', 'ONUS Indie', 'Indie and its neighbors: folk, dream pop and bedroom songs.', '{Indie,Alt,Alternative,Folk,Shoegaze}', false, true, 32, 'genres', 5, false),
  ('country', 'ONUS Backroads', 'Country and its neighbors: folk, blues and acoustic songs.', '{Country,Americana,Folk,Blues,Bluegrass}', false, true, 34, 'genres', 5, false),
  ('human', 'ONUS Human', 'Songs labeled Human by their artists.', '{}', false, true, 36, 'human_label', 5, false)
on conflict (id) do update set name = excluded.name, tagline = excluded.tagline, genres = excluded.genres, enabled = excluded.enabled,
  sort = excluded.sort, pool = excluded.pool, min_songs = excluded.min_songs, freeform = excluded.freeform, updated_at = now();

update public.radio_blocks set genres = genres || '{Experimental}'::text[]
where channel_id = 'onus' and id = 'late_night' and not ('Experimental' = any(genres));

-- ---------------------------------------------------------------- 7. grants
-- Only the radio's own functions call these (they run as their owner). radio_lineup() keeps its grants.
revoke all on function public.radio_channel_open(text), public.radio_title_stem(text), public.radio_channel_pool(text),
  public.radio_resolve_channel(text), public.radio_extend_channel(text, timestamptz) from public, anon, authenticated;
