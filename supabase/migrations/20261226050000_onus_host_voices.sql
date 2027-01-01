-- ONUS Radio hosts: who they are, which voice each one has, which channel each one talks on, and what
-- they say about the songs. The site reads radio_hosts_cast(); only an admin with the 'radio'
-- capability changes it. Voice ids are listed in src/radio/voices.ts. Safe to run twice.
-- radio_extend_channel (the scheduler) is not changed: a trigger on radio_plays gives each break its
-- host, fills in the host's name and adds the remark.
-- Undo: supabase/tests/host_voices_undo.sql

-- 1. The hosts
create table if not exists public.radio_hosts (
  id text primary key check (id ~ '^[a-z]{2,12}$'),
  name text not null check (name ~ '^[A-Za-z][A-Za-z ''-]{0,23}$'),
  voice text not null check (voice ~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$'),
  -- The voice before the last change: it stays on air until the new one is recorded.
  prev_voice text check (prev_voice ~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$'),
  sort int not null default 0
);
comment on table public.radio_hosts is 'The AI radio hosts: the name listeners see and hear, and the voice (ids from src/radio/voices.ts).';
insert into public.radio_hosts (id, name, voice, sort) values
  ('main', 'Dez', 'kokoro-aoede', 1), ('chill', 'Hush', 'kokoro-nicole', 2),
  ('loud', 'Pepper', 'supertonic-f2', 3), ('second', 'Pops', 'supertonic-m5', 4)
on conflict (id) do nothing;

-- 2. Who talks where. A channel with no row here has the hosts in radio_host_settings.
create table if not exists public.radio_host_cast (
  channel_id text primary key references public.radio_channels (id) on delete cascade,
  host text not null references public.radio_hosts (id),
  -- Joins in over the start of some songs; null: nobody does on this channel.
  second text references public.radio_hosts (id),
  -- Songs of these genres are introduced by swap_host instead.
  swap_genres text[] not null default '{}',
  swap_host text references public.radio_hosts (id),
  check (host is distinct from second and swap_host is distinct from second or second is null)
);
insert into public.radio_host_cast (channel_id, host, second, swap_genres, swap_host)
select v.c, v.h, v.s, v.g, v.w from (values
  ('beats', 'main', 'second', array['R&B', 'Soul'], 'chill'), ('drift', 'chill', 'second', '{}'::text[], null), ('indie', 'chill', 'second', '{}', null),
  ('experimental', 'loud', 'second', '{}', null), ('rush', 'loud', null, '{}', null), ('heavy', 'loud', null, '{}', null)) v(c, h, s, g, w)
where exists (select 1 from public.radio_channels c where c.id = v.c)
on conflict (channel_id) do nothing;

create table if not exists public.radio_host_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  second_host boolean not null default true,
  host text not null default 'main' references public.radio_hosts (id),
  second text not null default 'second' references public.radio_hosts (id),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
comment on table public.radio_host_settings is 'One row: are the AI radio hosts on, does a second one join in, and who talks on channels without a row in radio_host_cast.';
insert into public.radio_host_settings (id) values (1) on conflict (id) do nothing;

-- 3. What they say about a song
create table if not exists public.radio_song_remarks (
  id bigint generated always as identity primary key,
  song_id uuid not null references public.songs (id) on delete cascade,
  -- line: after the introduction, before the song. tag: the second host, over the first seconds.
  part text not null check (part in ('line', 'tag')),
  -- lyrics: only used while the artist lets the hosts use the lyrics. title: title and genres only.
  source text not null check (source in ('lyrics', 'title')),
  text text not null check (char_length(text) between 8 and 160 and text !~ '[<>{}\[\]\n]'),
  created_at timestamptz not null default now(),
  unique (song_id, part, text)
);
create index if not exists radio_song_remarks_song on public.radio_song_remarks (song_id);
comment on table public.radio_song_remarks is 'Comments the AI radio hosts make about a song.';

alter table public.radio_hosts enable row level security;
alter table public.radio_host_cast enable row level security;
alter table public.radio_host_settings enable row level security;
alter table public.radio_song_remarks enable row level security;
revoke all on public.radio_hosts, public.radio_host_cast, public.radio_host_settings, public.radio_song_remarks from public, anon, authenticated;

-- 4. Who introduces a song on a channel, and who joins in
create or replace function public.radio_host_pick(p_channel text, p_genres text[], out host text, out second text)
language sql stable security definer set search_path = '' as $$
  select case when c.swap_host is not null and public.radio_genres_match(coalesce(p_genres, '{}'), c.swap_genres) then c.swap_host else coalesce(c.host, s.host) end,
         case when not s.second_host then null when c.channel_id is null then s.second else c.second end
  from public.radio_host_settings s left join public.radio_host_cast c on c.channel_id = p_channel where s.id = 1;
$$;
revoke all on function public.radio_host_pick(text, text[]) from public, anon, authenticated;

-- The remarks that may be used now: about the lyrics only with the artist's permission, and then only those.
create or replace function public.radio_remarks_for(p_song uuid, p_part text) returns text[]
language sql stable security definer set search_path = '' as $$
  with ok as (
    select r.id, r.text, r.source from public.radio_song_remarks r join public.songs s on s.id = r.song_id
    where r.song_id = p_song and r.part = p_part and (r.source = 'title' or (s.share_lyrics and s.hosts_may_use_lyrics))
  )
  select coalesce(array_agg(o.text order by o.id), '{}') from ok o
  where o.source = 'lyrics' or not exists (select 1 from ok x where x.source = 'lyrics');
$$;
revoke all on function public.radio_remarks_for(uuid, text) from public, anon, authenticated;

-- 5. Each break gets its host, the host's name and a remark; the song after it starts when the longer break ends.
alter table public.radio_plays add column if not exists host_id text references public.radio_hosts (id) on delete set null;
create or replace function public.radio_plays_host() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_song uuid; v_genres text[]; v_kind text; v_text text; v_remarks text[]; v_n int; v_ms int; v_end timestamptz;
begin
  if new.kind = 'host' then
    select s.id, s.genres into v_song, v_genres from public.radio_tracks t join public.songs s on s.id = t.song_id where t.id = new.track_id;
    new.host_id := (public.radio_host_pick(new.channel_id, v_genres)).host;
    v_text := replace(coalesce(new.host_generated, new.host_line), '{host}', coalesce((select h.name from public.radio_hosts h where h.id = new.host_id), 'your host'));
    select l.kind into v_kind from public.radio_host_lines l where l.id = new.host_line_id;
    if new.host_generated is null and v_kind in ('intro', 'outro', 'first_upload') then
      v_remarks := public.radio_remarks_for(v_song, 'line');
      v_n := cardinality(v_remarks);
      if v_n > 0 then
        -- The next one in turn, so a song that comes round again gets a new remark.
        v_text := v_text || ' ' || v_remarks[1 + ((select count(*) from public.radio_plays p where p.track_id = new.track_id and p.kind = 'host') % v_n)::int];
      end if;
    end if;
    if v_text is distinct from new.host_line then
      new.host_generated := left(v_text, 400);
      v_ms := least(18000, greatest(4500, 1800 + 420 * coalesce(array_length(regexp_split_to_array(btrim(v_text), '\s+'), 1), 1)));
      new.ends_at := new.starts_at + make_interval(secs => v_ms / 1000.0);
    end if;
  elsif new.kind = 'song' then
    select p.ends_at into v_end from public.radio_plays p
    where p.kind = 'host' and p.channel_id = new.channel_id and p.track_id = new.track_id
      and p.starts_at < new.starts_at and p.starts_at > new.starts_at - interval '20 seconds'
    order by p.starts_at desc limit 1;
    if v_end is not null and v_end <> new.starts_at then
      new.ends_at := new.ends_at + (v_end - new.starts_at);
      new.starts_at := v_end;
    end if;
  end if;
  return new;
exception when others then
  -- The station never stops because of a host: the plain break is kept.
  raise warning 'radio_plays_host: %', sqlerrm;
  return new;
end $$;
revoke all on function public.radio_plays_host() from public, anon, authenticated;
drop trigger if exists radio_plays_host on public.radio_plays;
create trigger radio_plays_host before insert on public.radio_plays for each row execute function public.radio_plays_host();

-- 6. The lines: a host says their own name, no line names two songs in one sentence (every pair would need
-- its own recording), and an introduction leaves room for the remark after it.
update public.radio_host_lines set line = replace(line, 'Vesper', '{host}') where line like '%Vesper%';
update public.radio_host_lines set line = 'From {prev_handle} to {handle}. That was {prev_title}. And this is {title}.' where id = 'outro_08';
update public.radio_host_lines set line = '{handle} sent us this one. It''s called {title}.' where id = 'intro_04';
update public.radio_host_lines set line = '{title}. That''s the name, and {handle} made it.' where id = 'intro_07';
-- Breaks already planned: the new names, at the same length.
update public.radio_plays p set host_id = x.host, host_generated = replace(p.host_line, 'Vesper', h.name)
from (select q.id, (public.radio_host_pick(q.channel_id, s.genres)).host
      from public.radio_plays q join public.radio_tracks t on t.id = q.track_id join public.songs s on s.id = t.song_id
      where q.kind = 'host' and q.ends_at > now() and q.host_id is null) x
join public.radio_hosts h on h.id = x.host where p.id = x.id;

-- 7. What the site and the recorder read
create or replace function public.radio_hosts_cast() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enabled', s.enabled, 'second_host', s.second_host, 'host', s.host, 'second', s.second,
    'hosts', (select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'voice', h.voice, 'prev_voice', h.prev_voice) order by h.sort, h.id) from public.radio_hosts h),
    'cast', coalesce((select jsonb_agg(jsonb_build_object('channel', c.channel_id, 'host', c.host, 'second', c.second, 'swap_genres', to_jsonb(c.swap_genres), 'swap_host', c.swap_host) order by c.channel_id)
                      from public.radio_host_cast c), '[]'::jsonb))
  from public.radio_host_settings s where s.id = 1;
$$;
revoke all on function public.radio_hosts_cast() from public;
grant execute on function public.radio_hosts_cast() to anon, authenticated;

-- What may be said about the songs on the radio: listeners hear these anyway. One song, or all for the recorder.
create or replace function public.radio_remarks(p_song uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('song_id', x.id, 'line', to_jsonb(x.l), 'tag', to_jsonb(x.t))), '[]'::jsonb)
  from (select s.id, public.radio_remarks_for(s.id, 'line') l, public.radio_remarks_for(s.id, 'tag') t
        from (select distinct t.song_id from public.radio_tracks t where t.status = 'active' and t.on_radio and (p_song is null or t.song_id = p_song)) a
        join public.songs s on s.id = a.song_id where s.hidden_at is null) x
  where cardinality(x.l) + cardinality(x.t) > 0;
$$;
revoke all on function public.radio_remarks(uuid) from public;
grant execute on function public.radio_remarks(uuid) to anon, authenticated;

-- 8. The owner's panel
create or replace function public.admin_hosts_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; h jsonb; c jsonb;
begin
  perform public.admin_need('radio');
  if jsonb_typeof(p -> 'enabled') is distinct from 'boolean' or jsonb_typeof(p -> 'second_host') is distinct from 'boolean' then raise exception 'Pick on or off'; end if;
  v_old := public.radio_hosts_cast();
  perform 1 from public.radio_host_settings where id = 1 for update;
  if not found then raise exception 'The host settings are missing'; end if;
  for h in select * from jsonb_array_elements(coalesce(p -> 'hosts', '[]'::jsonb)) loop
    if coalesce(btrim(h ->> 'name'), '') !~ '^[A-Za-z][A-Za-z ''-]{0,23}$' then raise exception 'A host name is 1 to 24 letters'; end if;
    if coalesce(h ->> 'voice', '') !~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$' then raise exception 'Pick a voice for each host'; end if;
    update public.radio_hosts x set name = btrim(h ->> 'name'), voice = h ->> 'voice',
      prev_voice = case when h ->> 'voice' <> x.voice then x.voice else x.prev_voice end
    where x.id = h ->> 'id';
    if not found then raise exception 'That host is not on the list'; end if;
  end loop;
  for c in select * from jsonb_array_elements(coalesce(p -> 'cast', '[]'::jsonb)) loop
    if not exists (select 1 from public.radio_channels r where r.id = c ->> 'channel') then raise exception 'That channel is not on the list'; end if;
    if not exists (select 1 from public.radio_hosts r where r.id = c ->> 'host') then raise exception 'Pick a host for each channel'; end if;
    if c ->> 'second' = c ->> 'host' then raise exception 'The second host has to be someone else'; end if;
    insert into public.radio_host_cast as t (channel_id, host, second) values (c ->> 'channel', c ->> 'host', c ->> 'second')
    on conflict (channel_id) do update set host = excluded.host, second = excluded.second,
      swap_host = case when t.swap_host is not distinct from excluded.second then null else t.swap_host end;
  end loop;
  update public.radio_host_settings set enabled = (p ->> 'enabled')::boolean, second_host = (p ->> 'second_host')::boolean, updated_at = now(), updated_by = (select auth.uid()) where id = 1;
  perform public.admin_log('hosts.set', 'radio', 'hosts', jsonb_build_object('was', v_old, 'now', public.radio_hosts_cast()));
  return public.radio_hosts_cast();
end $$;
revoke all on function public.admin_hosts_set(jsonb) from public, anon;
grant execute on function public.admin_hosts_set(jsonb) to authenticated;

-- 9. The schedule says who talks. Both are the functions as they were, with the host's name read from the list.
create or replace function public.radio_channel_now(p_channel text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_ch text; v_items int; v_end timestamptz; v_n int; v_out jsonb;
        v_c public.radio_channels%rowtype; v_b record;
begin
  v_ch := public.radio_resolve_channel(p_channel);
  if v_ch is null then
    return jsonb_build_object('server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
      'on_air', false, 'track_count', 0, 'host', jsonb_build_object('name', (select coalesce(h.name, 'your host') from public.radio_hosts h where h.id = (public.radio_host_pick(null, null)).host)), 'items', '[]'::jsonb,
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
    select p.id, p.kind, p.starts_at, p.ends_at, coalesce(p.host_generated, p.host_line) as line, p.host_id,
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
      -- Who talks in this break, or introduced this song.
      'host', (select jsonb_build_object('id', w.id, 'name', w.name) from public.radio_hosts w where w.id = case when i.kind = 'host' then i.host_id else (
        select h.host_id from public.radio_plays h
        where h.kind = 'host' and h.channel_id = v_ch and h.track_id = i.track_id and h.ends_at = i.starts_at limit 1) end),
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
    'host', jsonb_build_object('name', (select coalesce(h.name, 'your host') from public.radio_hosts h where h.id = (public.radio_host_pick(v_ch, null)).host)),
    'channel', jsonb_build_object('id', v_c.id, 'name', v_c.name, 'live', v_c.live),
    'block', public.radio_block_json(v_b.id, v_b.name, v_b.tagline, v_b.starts_at, v_b.ends_at),
    'next_block', public.radio_next_block(v_ch, v_now),
    'items', v_out);
end $$;

create or replace function public.radio_lineup()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_out jsonb; v_opening jsonb;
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
    ) order by c.sort, c.id) filter (where c.live or c.n >= c.min_songs), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'sort', c.sort,
      'have', c.n, 'need', c.min_songs
    ) order by c.sort, c.id) filter (where c.show_closed and not c.live and c.n < c.min_songs), '[]'::jsonb)
  into v_out, v_opening from counted c;
  return jsonb_build_object('version', 1, 'station', 'ONUS Radio', 'tz', public.radio_tz(),
    'host', jsonb_build_object('name', (select coalesce(h.name, 'your host') from public.radio_hosts h where h.id = (public.radio_host_pick(null, null)).host)),
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'channels', v_out, 'opening', v_opening);
end $$;

update public.feature_flags set description = 'Off keeps the AI hosts quiet on the radio. Who they are and where they talk is set on the Radio page.' where key = 'hosts';
