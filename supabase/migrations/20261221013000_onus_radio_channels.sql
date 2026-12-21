-- ONUS Radio channels and time blocks (spec: onus-radio-channels/FORMAT.md, v1 Dec 21 2026).
-- The station becomes ONUS Radio, 24/7. Late Night is now the overnight block of the live channel.
-- Additive: radio_now() keeps its shape (plus channel/block keys) and plays the live channel.

-- ---------------------------------------------------------------- tables
create table if not exists public.radio_channels (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{0,31}$'),
  name text not null check (length(btrim(name)) between 1 and 40),
  tagline text,
  genres text[] not null default '{}',
  live boolean not null default false,
  enabled boolean not null default true,
  sort int not null default 100,
  updated_at timestamptz not null default now()
);
create unique index if not exists radio_channels_one_live on public.radio_channels (live) where live;

create table if not exists public.radio_blocks (
  channel_id text not null references public.radio_channels(id) on update cascade on delete cascade,
  id text not null check (id ~ '^[a-z0-9][a-z0-9_-]{0,31}$'),
  name text not null check (length(btrim(name)) between 1 and 40),
  tagline text,
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 1 and 1440),
  days int[] check (days is null or days <@ array[1,2,3,4,5,6,7]),
  genres text[] not null default '{}',
  lean real not null default 0 check (lean between 0 and 1),
  primary key (channel_id, id),
  check (end_min > start_min)
);

alter table public.radio_channels enable row level security;
alter table public.radio_blocks enable row level security;
-- No policies: read through radio_lineup() / radio_channel_now(); edit in the dashboard (service role).

insert into public.radio_channels (id, name, tagline, genres, live, sort) values
  ('onus',  'ONUS Radio', 'Everything sent to ONUS, all day. Shows change by the hour.', '{}', true, 0),
  ('heavy', 'ONUS Heavy', 'Metal, rock and the loud stuff.', '{Metal,Rock,Punk,Hardcore,Cinematic}', false, 10),
  ('beats', 'ONUS Beats', 'Hip hop, R&B and soul.', '{Hip hop,Rap,R&B,Soul,Funk,Trap}', false, 20),
  ('drift', 'ONUS Drift', 'Electronic, house, lo-fi and ambient.', '{Electronic,House,Lo-fi,Ambient,Techno,Dance,Vaporwave}', false, 30)
on conflict (id) do nothing;

insert into public.radio_blocks (channel_id, id, name, tagline, start_min, end_min, genres, lean) values
  ('onus', 'late_night',  'Late Night',  'Slow and strange songs for the small hours.', 0, 360,  '{Ambient,Lo-fi,R&B,Soul,Electronic}', 0.7),
  ('onus', 'first_light', 'First Light', 'Easy songs to start the day.',              360, 600,  '{Lo-fi,Indie,Pop,Soul,Gospel,Ambient}', 0.7),
  ('onus', 'daytime',     'Daytime',     'Everything on ONUS, mixed.',                600, 900,  '{}', 0),
  ('onus', 'drive',       'Drive Time',  'Beats and bounce for the ride home.',       900, 1140, '{Hip hop,House,Electronic,Pop,R&B}', 0.7),
  ('onus', 'prime',       'Prime Time',  'The big, loud evening set.',                1140, 1440, '{Metal,Rock,Electronic,Hip hop,Cinematic}', 0.7)
on conflict do nothing;

alter table public.radio_plays add column if not exists channel_id text not null default 'onus'
  references public.radio_channels(id) on update cascade on delete cascade;
alter table public.radio_plays add column if not exists block_id text;
create index if not exists radio_plays_channel_ends_idx on public.radio_plays (channel_id, ends_at);
create index if not exists radio_plays_channel_starts_idx on public.radio_plays (channel_id, starts_at);

alter table public.radio_host_lines add column if not exists night_only boolean not null default false;
alter table public.radio_host_lines drop constraint if exists radio_host_lines_kind_check;
alter table public.radio_host_lines add constraint radio_host_lines_kind_check
  check (kind = any (array['sign_on','station_id','intro','outro','first_upload','late','block_open']));

-- Lines say {station} (the channel's name) instead of the old station name.
update public.radio_host_lines set line = replace(line, 'ONUS Late Night Radio', '{station}')
where line like '%ONUS Late Night Radio%';
update public.radio_host_lines set night_only = true
where kind = 'late' or id in ('intro_16', 'sign_on_02', 'outro_04', 'station_id_10');

insert into public.radio_host_lines (id, kind, line) values
  ('block_open_01', 'block_open', 'It''s {block} on {station}. Here''s {title}, from {handle}.'),
  ('block_open_02', 'block_open', 'New show on the clock: {block}. First up, {title} by {handle}.'),
  ('block_open_03', 'block_open', 'Vesper here, and this hour is {block}. Starting with {handle} and {title}.'),
  ('block_open_04', 'block_open', 'Welcome to {block} on {station}. {handle} opens the set with {title}.'),
  ('block_open_05', 'block_open', 'The clock rolled over, so it''s {block} now. Let''s begin with {title}, from {handle}.'),
  ('block_open_06', 'block_open', '{block} starts right here on {station}. This is {title} by {handle}.')
on conflict (id) do nothing;

-- ---------------------------------------------------------------- helpers
create or replace function public.radio_tz() returns text
language sql immutable set search_path to '' as $$ select 'America/Chicago'::text $$;

create or replace function public.radio_genres_match(p_song text[], p_want text[]) returns boolean
language sql immutable set search_path to '' as $$
  select coalesce(cardinality(p_want), 0) = 0
    or exists (select 1 from unnest(coalesce(p_song, '{}')) g join unnest(p_want) w on lower(btrim(g)) = lower(btrim(w)));
$$;

-- The enabled channel id to use: the one asked for, else the live channel, else the first.
create or replace function public.radio_resolve_channel(p_channel text) returns text
language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select c.id from public.radio_channels c where c.id = p_channel and c.enabled),
    (select c.id from public.radio_channels c where c.live and c.enabled),
    (select c.id from public.radio_channels c where c.enabled order by c.sort, c.id limit 1));
$$;

-- When a block row starts and ends on a given station-local date.
create or replace function public.radio_block_span(p_day date, p_start int, p_end int, out starts_at timestamptz, out ends_at timestamptz)
language sql immutable set search_path to '' as $$
  select ((p_day::timestamp + make_interval(mins => p_start)) at time zone public.radio_tz()),
         ((p_day::timestamp + make_interval(mins => p_end)) at time zone public.radio_tz());
$$;

-- The block of a channel in effect at p_at (later start wins on overlap), with its real start and end.
create or replace function public.radio_block_at(p_channel text, p_at timestamptz,
  out id text, out name text, out tagline text, out genres text[], out lean real,
  out starts_at timestamptz, out ends_at timestamptz)
language sql stable security definer set search_path to '' as $$
  with loc as (select (p_at at time zone public.radio_tz()) as t)
  select b.id, b.name, b.tagline, b.genres, b.lean, s.starts_at, s.ends_at
  from loc, public.radio_blocks b,
       lateral public.radio_block_span(loc.t::date, b.start_min, b.end_min) s
  where b.channel_id = p_channel
    and b.start_min <= (extract(hour from loc.t) * 60 + extract(minute from loc.t))::int
    and b.end_min > (extract(hour from loc.t) * 60 + extract(minute from loc.t))::int
    and (b.days is null or extract(isodow from loc.t)::int = any(b.days))
  order by b.start_min desc, b.id
  limit 1;
$$;

create or replace function public.radio_block_json(p_id text, p_name text, p_tagline text, p_start timestamptz, p_end timestamptz)
returns jsonb language sql immutable set search_path to '' as $$
  select case when p_id is null then null else jsonb_build_object(
    'id', p_id, 'name', p_name, 'tagline', p_tagline,
    'starts_ms', floor(extract(epoch from p_start) * 1000)::bigint,
    'ends_ms', floor(extract(epoch from p_end) * 1000)::bigint) end;
$$;

-- The next block that starts after p_at and is really in effect at its start
-- (a different block, or the same block again on a later day).
create or replace function public.radio_next_block(p_channel text, p_at timestamptz) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_cur record; v_day date; d int; b record; s record; v_eff record;
begin
  select * into v_cur from public.radio_block_at(p_channel, p_at);
  v_day := (p_at at time zone public.radio_tz())::date;
  for d in 0..8 loop
    for b in select * from public.radio_blocks x where x.channel_id = p_channel
             and (x.days is null or extract(isodow from (v_day + d))::int = any(x.days)) order by x.start_min, x.id loop
      select * into s from public.radio_block_span(v_day + d, b.start_min, b.end_min);
      continue when s.starts_at <= p_at;
      continue when v_cur.id is not null and b.id = v_cur.id and s.starts_at < v_cur.ends_at;
      select * into v_eff from public.radio_block_at(p_channel, s.starts_at);
      continue when v_eff.id is distinct from b.id;
      return public.radio_block_json(v_eff.id, v_eff.name, v_eff.tagline, v_eff.starts_at, v_eff.ends_at);
    end loop;
  end loop;
  return null;
end $$;

-- Tracks that belong to a channel (active, on the radio, genres match the channel).
create or replace function public.radio_channel_pool(p_channel text)
returns table (track_id uuid, genres text[])
language sql stable security definer set search_path to '' as $$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  where t.status = 'active' and t.on_radio and public.radio_genres_match(s.genres, c.genres);
$$;

-- ---------------------------------------------------------------- scheduler
create or replace function public.radio_extend_channel(p_channel text, p_now timestamptz)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_n int; v_window int; v_end timestamptz; v_items int; v_gap boolean; i int := 0;
  v_track public.radio_tracks%rowtype; v_title text; v_handle text;
  v_prev_title text; v_prev_handle text; v_last_line text; v_last_block text;
  v_seed bigint; v_roll int; v_kind text; v_count int; v_pick int; v_night boolean;
  v_line_id text; v_line text; v_words int; v_host_ms int; v_station text;
  v_block record; v_lean boolean;
begin
  select c.name into v_station from public.radio_channels c where c.id = p_channel;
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

    v_track := null;
    if v_lean then
      select t.* into v_track from public.radio_tracks t
      join public.radio_channel_pool(p_channel) pl on pl.track_id = t.id
      where public.radio_genres_match(pl.genres, v_block.genres)
        and t.id not in (select r.track_id from (
          select p.track_id from public.radio_plays p where p.kind = 'song' and p.channel_id = p_channel
          order by p.starts_at desc limit v_window) r)
      order by random() limit 1;
    end if;
    if v_track.id is null then
      select t.* into v_track from public.radio_tracks t
      join public.radio_channel_pool(p_channel) pl on pl.track_id = t.id
      where t.id not in (select r.track_id from (
          select p.track_id from public.radio_plays p where p.kind = 'song' and p.channel_id = p_channel
          order by p.starts_at desc limit v_window) r)
      order by random() limit 1;
    end if;
    if v_track.id is null then
      select t.* into v_track from public.radio_tracks t
      join public.radio_channel_pool(p_channel) pl on pl.track_id = t.id order by random() limit 1;
    end if;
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

-- Old entry point (kept for anything that still calls it): the live channel.
create or replace function public.radio_extend(p_now timestamptz)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform public.radio_extend_channel(public.radio_resolve_channel(null), p_now);
end $$;

-- ---------------------------------------------------------------- read API
create or replace function public.radio_channel_now(p_channel text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_ch text; v_items int; v_end timestamptz; v_n int; v_out jsonb;
        v_c public.radio_channels%rowtype; v_b record;
begin
  v_ch := public.radio_resolve_channel(p_channel);
  if v_ch is null then
    return jsonb_build_object('server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
      'on_air', false, 'track_count', 0, 'host', jsonb_build_object('name', 'Vesper'), 'items', '[]'::jsonb,
      'channel', null, 'block', null, 'next_block', null);
  end if;
  select * into v_c from public.radio_channels where id = v_ch;
  select count(*) into v_n from public.radio_channel_pool(v_ch);
  if v_n > 0 then
    select count(*), max(ends_at) into v_items, v_end from public.radio_plays where channel_id = v_ch and ends_at > v_now;
    if v_items < 5 or v_end is null or v_end < v_now + interval '10 minutes' then
      perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
      perform public.radio_extend_channel(v_ch, v_now);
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
    where p.channel_id = v_ch and p.ends_at > v_now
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
        where h.kind = 'host' and h.channel_id = v_ch and h.track_id = i.track_id and h.ends_at = i.starts_at limit 1) end,
      'track', jsonb_build_object(
        'id', i.track_id, 'song_id', i.song_id, 'title', i.title, 'handle', i.handle,
        'audio_key', i.r2_key, 'car_audio_key', i.car_r2_key, 'content_type', i.content_type,
        'duration_ms', i.duration_ms, 'first_upload', i.is_first_upload, 'explicit', i.explicit,
        'cover_url', i.cover_url)
    ) order by i.starts_at), '[]'::jsonb)
  into v_out from items i;

  select * into v_b from public.radio_block_at(v_ch, v_now);
  return jsonb_build_object(
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'on_air', jsonb_array_length(v_out) > 0,
    'track_count', v_n,
    'host', jsonb_build_object('name', 'Vesper'),
    'channel', jsonb_build_object('id', v_c.id, 'name', v_c.name, 'live', v_c.live),
    'block', public.radio_block_json(v_b.id, v_b.name, v_b.tagline, v_b.starts_at, v_b.ends_at),
    'next_block', public.radio_next_block(v_ch, v_now),
    'items', v_out);
end $$;

-- No arguments, same as before: the live channel.
create or replace function public.radio_now()
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  return public.radio_channel_now(null);
end $$;

create or replace function public.radio_lineup()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'live', c.live, 'sort', c.sort,
      'track_count', (select count(*) from public.radio_channel_pool(c.id)),
      'blocks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', b.id, 'name', b.name, 'tagline', b.tagline, 'start_min', b.start_min, 'end_min', b.end_min,
          'days', to_jsonb(b.days), 'genres', to_jsonb(b.genres), 'lean', b.lean) order by b.start_min, b.id)
        from public.radio_blocks b where b.channel_id = c.id), '[]'::jsonb),
      'block_now', (select public.radio_block_json(x.id, x.name, x.tagline, x.starts_at, x.ends_at)
                    from public.radio_block_at(c.id, v_now) x),
      'block_next', public.radio_next_block(c.id, v_now)
    ) order by c.sort, c.id), '[]'::jsonb)
  into v_out from public.radio_channels c where c.enabled;
  return jsonb_build_object('version', 1, 'station', 'ONUS Radio', 'tz', public.radio_tz(),
    'host', jsonb_build_object('name', 'Vesper'),
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'channels', v_out);
end $$;

-- ---------------------------------------------------------------- replan / cut, per channel
create or replace function public.radio_replan()
returns void language plpgsql security definer set search_path to '' as $$
declare v_cur public.radio_plays%rowtype; v_now timestamptz := now(); v_ch text;
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  for v_ch in select distinct channel_id from public.radio_plays where ends_at > v_now loop
    select * into v_cur from public.radio_plays
    where channel_id = v_ch and starts_at <= v_now and ends_at > v_now order by starts_at desc limit 1;
    if found and v_cur.kind = 'host' then
      delete from public.radio_plays
      where channel_id = v_ch and starts_at > v_now
        and not (kind = 'song' and track_id = v_cur.track_id and starts_at = v_cur.ends_at);
    else
      delete from public.radio_plays where channel_id = v_ch and starts_at > v_now;
    end if;
  end loop;
end $$;

create or replace function public.radio_cut(p_track uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare v_cur public.radio_plays%rowtype; v_now timestamptz := now(); v_ch text;
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  for v_ch in select distinct channel_id from public.radio_plays where ends_at > v_now loop
    select * into v_cur from public.radio_plays
    where channel_id = v_ch and starts_at <= v_now and ends_at > v_now order by starts_at desc limit 1;
    if found and v_cur.kind = 'host' and v_cur.track_id is distinct from p_track then
      delete from public.radio_plays
      where channel_id = v_ch and starts_at > v_now
        and not (kind = 'song' and track_id = v_cur.track_id and starts_at = v_cur.ends_at);
    else
      delete from public.radio_plays where channel_id = v_ch and starts_at > v_now;
    end if;
  end loop;
  delete from public.radio_plays where track_id = p_track and starts_at >= v_now;
  update public.radio_plays set ends_at = v_now
  where track_id = p_track and starts_at < v_now and ends_at > v_now;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function public.radio_extend_channel(text, timestamptz) from public, anon, authenticated;
revoke all on function public.radio_extend(timestamptz) from public, anon, authenticated;
revoke all on function public.radio_replan() from public, anon, authenticated;
revoke all on function public.radio_cut(uuid) from public, anon, authenticated;
revoke all on function public.radio_channel_pool(text) from public, anon, authenticated;
revoke all on function public.radio_next_block(text, timestamptz) from public, anon, authenticated;
revoke all on function public.radio_block_at(text, timestamptz) from public, anon, authenticated;
revoke all on function public.radio_resolve_channel(text) from public, anon, authenticated;
grant execute on function public.radio_channel_now(text) to anon, authenticated;
grant execute on function public.radio_now() to anon, authenticated;
grant execute on function public.radio_lineup() to anon, authenticated;
