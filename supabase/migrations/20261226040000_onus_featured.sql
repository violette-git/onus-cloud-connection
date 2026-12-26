-- ONUS Featured: a station the artists fill themselves, one song each per calendar month (Dec 26 2026).
-- 1. featured_adds: one row for each add. unique (user_id, month) is the rule, so it holds however the add arrives.
--    A row outlives its song (song_id goes null), so deleting a song or taking it off does not give the month back.
-- 2. radio_channel_pool() learns the pool 'featured'. Every other pool reads exactly as before.
-- 3. featured_mine, featured_add, featured_remove: the only ways in. The table itself is closed.
-- 4. the channel. It opens with its first song, second on the dial.
-- The month turns at midnight in the station's time zone (radio_tz()).
-- Run once, in one transaction. Undo: supabase/tests/onus_featured_undo.sql

-- ---------------------------------------------------------------- 0. what it replaces, kept for the undo
create table radio_private.backup_20261226_featured_functions as
select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as definition
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'radio_channel_pool';
revoke all on radio_private.backup_20261226_featured_functions from public, anon, authenticated;

-- Stop if live has a pool this file does not know about.
do $$
declare v text;
begin
  select definition into v from radio_private.backup_20261226_featured_functions;
  if v is null or position('when ''human_label'' then s.ai_level = ''no_ai''' in v) = 0 or position('featured' in v) > 0
     or (length(v) - length(replace(v, ' when ''', ''))) / length(' when ''') <> 2 then
    raise exception 'radio_channel_pool() changed shape; update this migration';
  end if;
end $$;

-- ---------------------------------------------------------------- 1. the adds
create table public.featured_adds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid references public.songs(id) on delete set null,
  month date not null check (extract(day from month) = 1),
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  constraint featured_adds_one_a_month unique (user_id, month)
);
create unique index featured_adds_song_once on public.featured_adds (song_id) where removed_at is null and song_id is not null;
create index featured_adds_song on public.featured_adds (song_id);
alter table public.featured_adds enable row level security;
revoke all on public.featured_adds from public, anon, authenticated;
comment on table public.featured_adds is 'ONUS Featured: one add per artist per calendar month (station time). Written only by featured_add and featured_remove.';

-- ---------------------------------------------------------------- 2. the pool
alter table public.radio_channels drop constraint radio_channels_pool_check;
alter table public.radio_channels add constraint radio_channels_pool_check
  check (pool in ('genres', 'curator_picks', 'human_label', 'featured'));

create or replace function public.radio_channel_pool(p_channel text) returns table(track_id uuid, genres text[])
language sql stable security definer set search_path = ''
as $$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  where t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null
    and case c.pool
      when 'curator_picks' then public.curator_pick_song(s.id)
      when 'human_label' then s.ai_level = 'no_ai'
      when 'featured' then exists (select 1 from public.featured_adds f where f.song_id = s.id and f.removed_at is null and f.user_id = s.owner_id)
      else public.radio_genres_match(s.genres, c.genres) end;
$$;

-- ---------------------------------------------------------------- 3. the ways in
create function public.featured_month() returns date
language sql stable set search_path = ''
as $$ select date_trunc('month', now() at time zone public.radio_tz())::date $$;

-- Where the signed-in artist stands: this month, this month's add, what they have on the station, what they could add.
create function public.featured_mine() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_month date := public.featured_month();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  return jsonb_build_object(
    'month', to_char(v_month, 'YYYY-MM-DD'),
    'next_month', to_char(v_month + interval '1 month', 'YYYY-MM-DD'),
    'used', exists (select 1 from public.featured_adds f where f.user_id = v_uid and f.month = v_month),
    'this_month', (select jsonb_build_object('song_id', s.id, 'title', s.title, 'on', f.removed_at is null and s.id is not null)
                   from public.featured_adds f left join public.songs s on s.id = f.song_id
                   where f.user_id = v_uid and f.month = v_month),
    'on_station', coalesce((select jsonb_agg(jsonb_build_object('song_id', s.id, 'title', s.title, 'cover_url', s.cover_url,
                     'month', to_char(f.month, 'YYYY-MM-DD'), 'playing', public.song_radio_ready(s.id)) order by f.month desc)
                   from public.featured_adds f join public.songs s on s.id = f.song_id
                   where f.user_id = v_uid and f.removed_at is null), '[]'::jsonb),
    'can_add', coalesce((select jsonb_agg(jsonb_build_object('song_id', s.id, 'title', s.title, 'cover_url', s.cover_url) order by s.created_at desc)
                   from public.songs s
                   where s.owner_id = v_uid and public.song_radio_ready(s.id)
                     and not exists (select 1 from public.featured_adds f where f.song_id = s.id and f.removed_at is null)), '[]'::jsonb));
end $$;

create function public.featured_add(p_song uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_month date := public.featured_month(); v_was text; v_next text; v_by text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'You can only add your own songs';
  end if;
  v_next := 'Your next one opens ' || to_char(v_month + interval '1 month', 'FMMonth FMDD');
  begin
    if exists (select 1 from public.featured_adds f where f.user_id = v_uid and f.month = v_month) then raise unique_violation; end if;
    if not public.song_radio_ready(p_song) then
      raise exception 'Only songs that can play on ONUS Radio can go on ONUS Featured. Add the song file and confirm it first';
    end if;
    insert into public.featured_adds (user_id, song_id, month) values (v_uid, p_song, v_month);
  exception when unique_violation then
    -- Either this month is used (also when two adds land in the same moment), or this song is on the station already.
    select s.title into v_was from public.featured_adds f left join public.songs s on s.id = f.song_id
    where f.user_id = v_uid and f.month = v_month;
    if found then
      v_by := case when v_was is null then 'You already used your song for ' || to_char(v_month, 'FMMonth')
                   else 'You already added "' || left(v_was, 40) || case when length(v_was) > 40 then '...' else '' end || '" for ' || to_char(v_month, 'FMMonth') end;
      raise exception '%. %', v_by, v_next;
    end if;
    raise exception 'This song is already on ONUS Featured. Pick another one';
  end;
  return public.featured_mine();
end $$;

-- Takes one of your songs off the station. The month it was added in stays used.
create function public.featured_remove(p_song uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_after timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  update public.featured_adds set removed_at = now() where song_id = p_song and user_id = v_uid and removed_at is null;
  if not found then raise exception 'This song is not on ONUS Featured'; end if;
  -- What is on now finishes; the rest of the plan is made again without this song.
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  select coalesce(min(p.ends_at), now()) into v_after from public.radio_plays p where p.channel_id = 'featured' and p.kind = 'song' and p.ends_at > now();
  delete from public.radio_plays p where p.channel_id = 'featured' and p.starts_at >= v_after;
  return public.featured_mine();
end $$;

revoke all on function public.featured_month(), public.featured_mine(), public.featured_add(uuid), public.featured_remove(uuid) from public, anon, authenticated;
grant execute on function public.featured_mine(), public.featured_add(uuid), public.featured_remove(uuid) to authenticated;

-- ---------------------------------------------------------------- 4. the channel
insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, pool, min_songs, freeform, show_closed)
values ('featured', 'ONUS Featured', 'One song a month from each artist, picked by the artist.', '{}', false, true, 2, 'featured', 1, false, true);
