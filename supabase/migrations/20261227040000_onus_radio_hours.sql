-- Radio hours (Dec 27 2026): an artist books the first play of a new song or an hour of their own picks, two songs meet in
-- a battle, and a planner counts back from a release day.
-- 1. radio_bookings + songs: what is booked on the main station. One per hour, 10 AM to 11 PM station time; 8 PM is for battles.
-- 2. The schedule reads bookings first: radio_extend_channel asks radio_booking_next() before it shuffles, and keeps the songs
--    before a booking short enough to start on time. A song that waits for its first play stays out of the shuffle.
-- 3. battle_entries / battle_votes, 4. radio_reminders, 5. release_plans / release_steps (only their owner sees them).
-- Additive; the two radio functions get one small edit each. Safe to run twice. Undo: supabase/tests/radio_hours_undo.sql

-- ================================================================ 1. bookings
create table if not exists public.radio_bookings (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('first_play', 'takeover', 'battle')),
  channel_id text not null default 'onus' references public.radio_channels(id) on update cascade on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  starts_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked', 'cancelled')),
  told_at timestamptz,
  created_at timestamptz not null default now(),
  constraint radio_bookings_owner check (owner_id is not null or kind = 'battle')
);
create unique index if not exists radio_bookings_hour on public.radio_bookings (channel_id, starts_at) where status = 'booked';
create index if not exists radio_bookings_owner on public.radio_bookings (owner_id, starts_at desc);
create table if not exists public.radio_booking_songs (
  booking_id uuid not null references public.radio_bookings(id) on delete cascade,
  pos int not null check (pos between 1 and 25),
  song_id uuid not null references public.songs(id) on delete cascade,
  primary key (booking_id, pos),
  constraint radio_booking_songs_once unique (booking_id, song_id)
);
create index if not exists radio_booking_songs_song on public.radio_booking_songs (song_id);
create table if not exists public.radio_reminders (
  booking_id uuid not null references public.radio_bookings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (booking_id, user_id)
);
create index if not exists radio_reminders_user on public.radio_reminders (user_id);
alter table public.radio_plays add column if not exists booking_id uuid references public.radio_bookings(id) on delete set null;
create index if not exists radio_plays_booking on public.radio_plays (booking_id) where booking_id is not null;
alter table public.radio_bookings enable row level security;
alter table public.radio_booking_songs enable row level security;
alter table public.radio_reminders enable row level security;
revoke all on public.radio_bookings, public.radio_booking_songs, public.radio_reminders from public, anon, authenticated;
-- No policies on purpose: everything goes through the functions below.

do $$
declare v_def text; v_vals text[]; r record;
begin
  -- Two notices more, and the hosts' new kinds of lines.
  for r in select * from (values
      ('public.notifications', 'notifications_kind_check', 'kind', array['radio_soon', 'battle_on']),
      ('public.radio_host_lines', 'radio_host_lines_kind_check', 'kind', array['first_play', 'takeover_open', 'takeover', 'battle_open', 'battle_next'])) x(tbl, con, col, more) loop
    select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = r.tbl::regclass and c.conname = r.con;
    if v_def is null then raise exception '% is missing', r.con; end if;
    -- Both ways Postgres prints the list: '{a,b}'::text[] and ARRAY['a'::text, 'b'::text]
    select array_agg(distinct w) into v_vals from (
      select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
      union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
    if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read %', r.con; end if;
    if r.more <@ v_vals then continue; end if;
    execute format('alter table %s drop constraint %I', r.tbl, r.con);
    execute format('alter table %s add constraint %I check (%I = any (%L::text[]))', r.tbl, r.con, r.col, (select array_agg(distinct w order by w) from unnest(v_vals || r.more) w));
  end loop;
end $$;

-- {guest} is the artist who booked the hour. Each sentence names one song or one artist, so it can be recorded ahead.
insert into public.radio_host_lines (id, kind, line) values
  ('first_play_01', 'first_play', 'This one has never been on the radio before. Here is {title}, by {handle}.'),
  ('first_play_02', 'first_play', 'First play, right now. {handle} brings you {title}.'),
  ('first_play_03', 'first_play', 'You are hearing this on the radio before anyone else. It''s {title}, from {handle}.'),
  ('first_play_04', 'first_play', '{handle} picked this hour for a first play. The song is {title}.'),
  ('takeover_open_01', 'takeover_open', 'The next hour belongs to {guest}. First up, {title}.'),
  ('takeover_open_02', 'takeover_open', '{guest} picks every song this hour. We start with {title}.'),
  ('takeover_open_03', 'takeover_open', 'I''m handing the station to {guest} for an hour. Here''s {title}.'),
  ('takeover_01', 'takeover', '{guest} picked this one. It''s {title}, by {handle}.'),
  ('takeover_02', 'takeover', 'Still {guest}''s hour. Next is {title}.'),
  ('takeover_03', 'takeover', 'Another pick from {guest}. This is {title}, from {handle}.'),
  ('takeover_04', 'takeover', 'You''re listening to {guest}''s hour. Here''s {title} by {handle}.'),
  ('battle_open_01', 'battle_open', 'Two songs, and you pick the winner. First, {title} by {handle}.'),
  ('battle_open_02', 'battle_open', 'It''s time for tonight''s song battle. In this corner, {title} from {handle}.'),
  ('battle_next_01', 'battle_next', 'And here is the other side. {handle}, with {title}. Vote on ONUS.'),
  ('battle_next_02', 'battle_next', 'Now the answer to that one. This is {title} by {handle}. Then go and vote.')
on conflict (id) do update set kind = excluded.kind, line = excluded.line;

-- ================================================================ 2. the schedule
-- A song that may play right now.
create or replace function public.radio_ready_track(p_song uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.radio_tracks t join public.songs s on s.id = t.song_id
  where t.song_id = p_song and t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null order by t.created_at desc limit 1;
$$;
-- The songs of a booking that still have to play, in order.
create or replace function public.radio_booking_left(p_booking uuid) returns table (pos int, track_id uuid)
language sql stable security definer set search_path = '' as $$
  select x.pos, r.track from public.radio_booking_songs x, lateral (select public.radio_ready_track(x.song_id) as track) r
  where x.booking_id = p_booking and r.track is not null
    and not exists (select 1 from public.radio_plays p where p.booking_id = p_booking and p.track_id = r.track and p.kind = 'song')
  order by x.pos;
$$;
-- How long after its start a booking may still begin or go on.
create or replace function public.radio_booking_until(p_kind text, p_start timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$ select p_start + case p_kind when 'takeover' then interval '62 minutes' else interval '45 minutes' end $$;

-- True while a song waits for its booked first play: the shuffle leaves it alone.
create or replace function public.radio_held(p_song uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.radio_booking_songs x join public.radio_bookings b on b.id = x.booking_id
    where x.song_id = p_song and b.kind = 'first_play' and b.status = 'booked' and now() < public.radio_booking_until(b.kind, b.starts_at)
      and not exists (select 1 from public.radio_plays p where p.booking_id = b.id and p.kind = 'song'));
$$;

-- Milliseconds a song may take before the next booking has to start. Null when nothing is booked in the next 40 minutes.
create or replace function public.radio_booking_room(p_channel text, p_at timestamptz) returns int
language sql stable security definer set search_path = '' as $$
  select (extract(epoch from (min(b.starts_at) - p_at)) * 1000)::int + 60000 from public.radio_bookings b
  where b.channel_id = p_channel and b.status = 'booked' and b.starts_at > p_at and b.starts_at < p_at + interval '40 minutes';
$$;

-- Plans the next song of a booking that is due at this moment. False when nothing is due.
create or replace function public.radio_booking_next(p_channel text, p_at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare b public.radio_bookings%rowtype; v_pos int; v_track public.radio_tracks%rowtype; v_title text; v_handle text; v_guest text; v_station text;
  v_kind text; v_n int; v_id text; v_line text; v_ms int; v_first boolean; v_last text;
begin
  select x.* into b from public.radio_bookings x
  where x.channel_id = p_channel and x.status = 'booked' and x.starts_at <= p_at + interval '90 seconds' and p_at < public.radio_booking_until(x.kind, x.starts_at)
    and x.starts_at > p_at - interval '3 hours' and exists (select 1 from public.radio_booking_left(x.id))
  order by x.starts_at limit 1;
  if b.id is null then return false; end if;
  select l.pos into v_pos from public.radio_booking_left(b.id) l limit 1;
  select t.* into v_track from public.radio_booking_left(b.id) l join public.radio_tracks t on t.id = l.track_id where l.pos = v_pos;
  v_first := not exists (select 1 from public.radio_plays p where p.booking_id = b.id);
  -- An hour ends on time: a last song may run over by a minute or two, not by ten.
  if b.kind = 'takeover' and not v_first and p_at + make_interval(secs => v_track.duration_ms / 1000.0) > b.starts_at + interval '64 minutes' then return false; end if;
  select s.title, p.handle::text into v_title, v_handle from public.songs s left join public.profiles p on p.id = v_track.uploader_id where s.id = v_track.song_id;
  select p.handle::text into v_guest from public.profiles p where p.id = b.owner_id;
  select c.name into v_station from public.radio_channels c where c.id = p_channel;
  v_kind := case b.kind when 'first_play' then 'first_play' when 'takeover' then case when v_first then 'takeover_open' else 'takeover' end
                        else case when v_pos = 1 then 'battle_open' else 'battle_next' end end;
  select p.host_line_id into v_last from public.radio_plays p where p.kind = 'host' and p.channel_id = p_channel order by p.starts_at desc limit 1;
  select count(*) into v_n from public.radio_host_lines l where l.kind = v_kind and l.id is distinct from v_last;
  select l.id, l.line into v_id, v_line from public.radio_host_lines l where l.kind = v_kind and l.id is distinct from v_last
  order by l.id offset ((hashtextextended(b.id::text || v_pos::text, 0) % v_n) + v_n) % v_n limit 1;
  v_line := public.radio_render(replace(v_line, '{station}', v_station), v_title, v_handle, null, null);
  v_line := replace(v_line, '{guest}', coalesce(public.radio_render('{handle}', null, v_guest, null, null), 'our guest'));
  v_ms := least(14000, greatest(4500, 1800 + 420 * coalesce(array_length(regexp_split_to_array(btrim(v_line), '\s+'), 1), 1)));
  insert into public.radio_plays (kind, track_id, starts_at, ends_at, host_line, host_line_id, channel_id, booking_id)
  values ('host', v_track.id, p_at, p_at + make_interval(secs => v_ms / 1000.0), left(v_line, 400), v_id, p_channel, b.id);
  insert into public.radio_plays (kind, track_id, starts_at, ends_at, channel_id, booking_id)
  values ('song', v_track.id, p_at + make_interval(secs => v_ms / 1000.0), p_at + make_interval(secs => (v_ms + v_track.duration_ms) / 1000.0), p_channel, b.id);
  -- Its time is known now, so everyone who asked hears about it, once.
  if b.told_at is null then
    update public.radio_bookings set told_at = now() where id = b.id;
    insert into public.notifications (user_id, actor_id, kind, song_id)
    select w.who, case when b.owner_id is distinct from w.who then b.owner_id end, 'radio_soon', v_track.song_id from (
      select r.user_id as who from public.radio_reminders r where r.booking_id = b.id
      union select b.owner_id where b.owner_id is not null
      union select s.owner_id from public.radio_booking_songs x join public.songs s on s.id = x.song_id where x.booking_id = b.id and b.kind = 'battle') w;
  end if;
  return true;
end $$;

-- The two radio functions, edited in place so that everything else in them stays as it is.
do $$
declare v_def text; r record;
begin
  for r in select * from (values
    ('public.radio_extend_channel(text, timestamptz)', 'v_pick_id uuid;', 'v_pick_id uuid; v_room int;'),
    ('public.radio_extend_channel(text, timestamptz)', 'v_end := greatest(coalesce(v_end, p_now), p_now);',
     'v_end := greatest(coalesce(v_end, p_now), p_now);
    -- What is booked for this moment comes before the shuffle (20261227040000_onus_radio_hours.sql).
    continue when public.radio_booking_next(p_channel, v_end);
    v_room := public.radio_booking_room(p_channel, v_end);'),
    ('public.radio_extend_channel(text, timestamptz)', 'public.radio_genres_match(pl.genres, v_prev_genres) as alike',
     'public.radio_genres_match(pl.genres, v_prev_genres) as alike,
               greatest(0, t.duration_ms + 12000 - v_room) / 60000 as over'),
    ('public.radio_extend_channel(text, timestamptz)', '      order by
        case when c.fits', '      order by
        coalesce(c.over, 0), -- a booking is close: a song that ends before it starts
        case when c.fits'),
    ('public.radio_channel_pool(text)', 's.radio_ok and s.hidden_at is null', 's.radio_ok and s.hidden_at is null and not public.radio_held(s.id)')) x(fn, was, now) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    continue when position(r.now in v_def) > 0;
    if (length(v_def) - length(replace(v_def, r.was, ''))) / length(r.was) <> 1 then raise exception '% changed: cannot find "%"', r.fn, r.was; end if;
    execute replace(v_def, r.was, r.now);
  end loop;
end $$;

-- ================================================================ booking
-- The hours still free: 10 AM to 11 PM station time, two weeks ahead, at least 45 minutes from now. 8 PM is the battle's.
create or replace function public.radio_free_hours() returns setof timestamptz
language sql stable security definer set search_path = '' as $$
  select h.at from (
    select ((d::date + make_interval(hours => g.h)) at time zone public.radio_tz()) as at
    from generate_series((now() at time zone public.radio_tz())::date::timestamp, (now() at time zone public.radio_tz())::date::timestamp + interval '14 days', interval '1 day') d,
         generate_series(10, 23) g(h) where g.h <> 20) h
  where h.at >= now() + interval '45 minutes'
    and not exists (select 1 from public.radio_bookings b where b.channel_id = 'onus' and b.status = 'booked' and b.starts_at = h.at)
  order by h.at;
$$;

create or replace function public.radio_song_json(p_song uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'cover_url', s.cover_url, 'made_with', s.made_with, 'model_version', s.model_version, 'ai_level', s.ai_level, 'owner_id', s.owner_id,
    'handle', p.handle::text, 'display_name', p.display_name,
    'duration_ms', (select t.duration_ms from public.radio_tracks t where t.song_id = s.id and t.status = 'active' order by t.created_at desc limit 1))
  from public.songs s join public.profiles p on p.id = s.owner_id where s.id = p_song and s.hidden_at is null;
$$;

-- Has this song been on the radio, or is it about to be?
create or replace function public.radio_was_on(p_song uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id where t.song_id = p_song and p.starts_at <= now() + interval '1 minute')
      -- Plays are kept 30 days: a song that has been around longer than that has been on.
      or exists (select 1 from public.radio_tracks t where t.song_id = p_song and t.created_at < now() - interval '29 days');
$$;

create or replace function public.radio_booking_json(b public.radio_bookings, p_songs boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'kind', b.kind,
    -- The real minute once it is planned, about 20 minutes ahead.
    'at', coalesce((select min(p.starts_at) from public.radio_plays p where p.booking_id = b.id), b.starts_at),
    'planned', exists (select 1 from public.radio_plays p where p.booking_id = b.id),
    'mine', coalesce(b.owner_id = auth.uid(), false),
    'artist', (select jsonb_build_object('handle', p.handle::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url) from public.profiles p where p.id = b.owner_id),
    'count', (select count(*)::int from public.radio_booking_songs x where x.booking_id = b.id),
    'songs', case when p_songs then coalesce((select jsonb_agg(public.radio_song_json(x.song_id) order by x.pos) filter (where public.radio_song_json(x.song_id) is not null)
              from public.radio_booking_songs x where x.booking_id = b.id), '[]'::jsonb) else '[]'::jsonb end,
    'reminded', exists (select 1 from public.radio_reminders r where r.booking_id = b.id and r.user_id = auth.uid()));
$$;

-- What is on by booking right now, and what is coming. For everyone.
create or replace function public.radio_specials() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now public.radio_bookings%rowtype;
begin
  select b.* into v_now from public.radio_plays p join public.radio_bookings b on b.id = p.booking_id where p.channel_id = 'onus' and p.starts_at <= now() and p.ends_at > now() limit 1;
  return jsonb_build_object(
    'now', case when v_now.id is not null then public.radio_booking_json(v_now, v_now.kind <> 'takeover') end,
    'next', coalesce((select jsonb_agg(public.radio_booking_json(b, b.kind <> 'takeover') order by b.starts_at) from (
        select x.* from public.radio_bookings x where x.status = 'booked' and x.id is distinct from v_now.id and x.starts_at > now() - interval '45 minutes'
          and not exists (select 1 from public.radio_plays p where p.booking_id = x.id and p.starts_at <= now())
          and exists (select 1 from public.radio_booking_left(x.id) union all select 1 from public.radio_plays p where p.booking_id = x.id)
          and (v_uid is null or x.owner_id is null or not public.collab_blocked(v_uid, x.owner_id))
        order by x.starts_at limit 8) b), '[]'::jsonb));
end $$;

-- Everything the booking page needs, for the artist who opens it.
create or replace function public.radio_booth() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  return jsonb_build_object(
    'hours', coalesce((select jsonb_agg(h) from public.radio_free_hours() h), '[]'::jsonb),
    'mine', coalesce((select jsonb_agg(public.radio_booking_json(b, true) order by b.starts_at) from public.radio_bookings b where b.owner_id = v_uid and b.status = 'booked' and b.starts_at > now() - interval '2 hours'), '[]'::jsonb),
    -- Your songs that are ready and have never been on.
    'fresh', coalesce((select jsonb_agg(public.radio_song_json(s.id) order by s.created_at desc) from public.songs s where s.owner_id = v_uid and s.hidden_at is null and public.radio_ready_track(s.id) is not null
              and not public.radio_was_on(s.id) and not public.radio_held(s.id)), '[]'::jsonb),
    'songs', coalesce((select jsonb_agg(public.radio_song_json(s.id) order by s.created_at desc) from public.songs s where s.owner_id = v_uid and s.hidden_at is null and public.radio_ready_track(s.id) is not null), '[]'::jsonb),
    'takeover_from', (select max(b.starts_at) + interval '14 days' from public.radio_bookings b where b.owner_id = v_uid and b.kind = 'takeover' and b.status = 'booked' and b.starts_at > now() - interval '14 days'),
    'waiting', (select jsonb_build_object('id', e.id, 'song', public.radio_song_json(e.song_id)) from public.battle_entries e where e.owner_id = v_uid and e.booking_id is null limit 1));
end $$;

-- Songs anyone may put in their hour.
create or replace function public.radio_pickable(p_q text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.radio_song_json(q.id) order by q.n), '[]'::jsonb) from (
    select s.id, row_number() over (order by (s.owner_id = auth.uid()) desc, s.title, s.id) n
    from public.songs s join public.profiles p on p.id = s.owner_id
    where auth.uid() is not null and public.radio_ready_track(s.id) is not null and not public.radio_held(s.id) and not public.collab_blocked(auth.uid(), s.owner_id)
      and (nullif(btrim(p_q), '') is null or strpos(lower(s.title), lower(btrim(p_q))) > 0 or strpos(lower(p.handle::text), lower(ltrim(btrim(p_q), '@'))) > 0)
    order by n limit 40) q;
$$;

create or replace function public.radio_book(p_kind text, p_songs uuid[], p_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_ms bigint; v_track uuid; v_n int := coalesce(cardinality(p_songs), 0);
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_kind is null or p_kind not in ('first_play', 'takeover') then raise exception 'Pick what to book'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  if p_at is null or not exists (select 1 from public.radio_free_hours() h where h = p_at) then raise exception 'That hour is taken. Pick another one'; end if;
  if (select count(distinct x) from unnest(p_songs) x) <> v_n then raise exception 'Each song goes in once'; end if;
  if p_kind = 'first_play' then
    if v_n <> 1 or not exists (select 1 from public.songs s where s.id = p_songs[1] and s.owner_id = v_uid) then raise exception 'Pick one of your own songs'; end if;
    if public.radio_ready_track(p_songs[1]) is null then raise exception 'This song needs its audio file on ONUS Radio first'; end if;
    if public.radio_was_on(p_songs[1]) or public.radio_held(p_songs[1]) then raise exception 'This song has been on the radio already'; end if;
    if exists (select 1 from public.radio_bookings b where b.owner_id = v_uid and b.kind = 'first_play' and b.status = 'booked' and b.starts_at > now()) then raise exception 'You have a first play booked. Book the next one after it'; end if;
  else
    if not exists (select 1 from public.songs s where s.owner_id = v_uid and public.radio_ready_track(s.id) is not null) then raise exception 'You need a song of your own on ONUS Radio first'; end if;
    if exists (select 1 from public.radio_bookings b where b.owner_id = v_uid and b.kind = 'takeover' and b.status = 'booked' and b.starts_at > p_at - interval '14 days') then raise exception 'One hour every two weeks for each artist'; end if;
    if v_n < 5 or v_n > 25 then raise exception 'Pick 5 to 25 songs'; end if;
    if exists (select 1 from unnest(p_songs) x left join public.songs s on s.id = x where s.id is null or public.radio_ready_track(x) is null or public.radio_held(x) or public.collab_blocked(v_uid, s.owner_id)) then raise exception 'One of these songs can not play right now'; end if;
    select sum(t.duration_ms + 9000) into v_ms from unnest(p_songs) x join public.radio_tracks t on t.id = public.radio_ready_track(x);
    if v_ms < 30 * 60000 then raise exception 'Fill at least half an hour'; end if;
    if v_ms > 64 * 60000 then raise exception 'That is more than an hour. Take a song out'; end if;
  end if;
  insert into public.radio_bookings (kind, owner_id, starts_at) values (p_kind, v_uid, p_at) returning id into v_id;
  insert into public.radio_booking_songs (booking_id, pos, song_id) select v_id, x.n, x.id from unnest(p_songs) with ordinality x(id, n);
  if p_kind = 'first_play' then
    -- Planned somewhere in the next minutes already: that play goes, the station fills the gap by itself.
    v_track := public.radio_ready_track(p_songs[1]);
    if exists (select 1 from public.radio_plays p where p.track_id = v_track) then perform public.radio_cut(v_track); end if;
  end if;
  return v_id;
end $$;

create or replace function public.radio_unbook(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.radio_bookings%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  select * into b from public.radio_bookings x where x.id = p_id and x.status = 'booked';
  if b.id is null or not (coalesce(b.owner_id = auth.uid(), false) or public.radio_is_admin()) then raise exception 'This booking is gone'; end if;
  if exists (select 1 from public.radio_plays p where p.booking_id = b.id and p.starts_at <= now()) and not public.radio_is_admin() then raise exception 'It is on the air already'; end if;
  update public.radio_bookings set status = 'cancelled' where id = b.id;
  if exists (select 1 from public.radio_plays p where p.booking_id = b.id and p.starts_at > now()) then perform public.radio_replan(); end if;
  update public.battle_entries set booking_id = null where booking_id = b.id;
end $$;

create or replace function public.radio_remind(p_id uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_on then
    insert into public.radio_reminders (booking_id, user_id) select b.id, auth.uid() from public.radio_bookings b where b.id = p_id and b.status = 'booked' and b.told_at is null on conflict do nothing;
  else
    delete from public.radio_reminders where booking_id = p_id and user_id = auth.uid();
  end if;
  return exists (select 1 from public.radio_reminders where booking_id = p_id and user_id = auth.uid());
end $$;

-- ================================================================ 3. song battles
create table if not exists public.battle_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  booking_id uuid references public.radio_bookings(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists battle_entries_one on public.battle_entries (owner_id) where booking_id is null;
create index if not exists battle_entries_booking on public.battle_entries (booking_id);
create index if not exists battle_entries_song on public.battle_entries (song_id, created_at desc);
create table if not exists public.battle_votes (
  booking_id uuid not null references public.radio_bookings(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (booking_id, voter_id)
);
create index if not exists battle_votes_voter on public.battle_votes (voter_id);
alter table public.battle_entries enable row level security;
alter table public.battle_votes enable row level security;
revoke all on public.battle_entries, public.battle_votes from public, anon, authenticated;

-- Two waiting songs of two artists get the next free evening. A shared genre comes first, then who waited longest.
create or replace function public.battle_match() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_a record; v_b record; v_id uuid; v_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:battle_match', 0));
  for v_a in select e.*, s.genres from public.battle_entries e join public.songs s on s.id = e.song_id where e.booking_id is null and public.radio_ready_track(e.song_id) is not null and not public.radio_held(e.song_id) order by e.created_at loop
    select e.*, s.genres into v_b from public.battle_entries e join public.songs s on s.id = e.song_id
    where e.booking_id is null and e.owner_id <> v_a.owner_id and public.radio_ready_track(e.song_id) is not null and not public.radio_held(e.song_id) and not public.collab_blocked(v_a.owner_id, e.owner_id)
    order by public.radio_genres_match(s.genres, v_a.genres) desc, e.created_at limit 1;
    continue when v_b.id is null;
    select h.at into v_at from (select ((d::date + interval '20 hours') at time zone public.radio_tz()) as at
      from generate_series((now() at time zone public.radio_tz())::date::timestamp, (now() at time zone public.radio_tz())::date::timestamp + interval '60 days', interval '1 day') d) h
    where h.at >= now() + interval '45 minutes' and not exists (select 1 from public.radio_bookings b where b.channel_id = 'onus' and b.status = 'booked' and b.starts_at = h.at) order by h.at limit 1;
    exit when v_at is null;
    insert into public.radio_bookings (kind, starts_at) values ('battle', v_at) returning id into v_id;
    insert into public.radio_booking_songs (booking_id, pos, song_id) values (v_id, 1, v_a.song_id), (v_id, 2, v_b.song_id);
    update public.battle_entries set booking_id = v_id where id in (v_a.id, v_b.id);
    insert into public.notifications (user_id, actor_id, kind, song_id) values (v_a.owner_id, v_b.owner_id, 'battle_on', v_a.song_id), (v_b.owner_id, v_a.owner_id, 'battle_on', v_b.song_id);
    return v_id;
  end loop;
  return null;
end $$;

create or replace function public.battle_enter(p_song uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid and s.hidden_at is null) then raise exception 'Pick one of your own songs'; end if;
  if public.radio_ready_track(p_song) is null then raise exception 'This song needs its audio file on ONUS Radio first'; end if;
  if exists (select 1 from public.battle_entries e where e.owner_id = v_uid and e.booking_id is null) then raise exception 'You have a song waiting already'; end if;
  if exists (select 1 from public.battle_entries e join public.radio_bookings b on b.id = e.booking_id where e.song_id = p_song and b.starts_at > now() - interval '30 days') then raise exception 'This song was in a battle this month. Send another one'; end if;
  insert into public.battle_entries (owner_id, song_id) values (v_uid, p_song);
  return public.battle_match();
end $$;
create or replace function public.battle_leave() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from public.battle_entries where owner_id = auth.uid() and booking_id is null;
end $$;

-- Votes are open from the first song on the air (or the hour itself) for 24 hours.
create or replace function public.battle_json(b public.radio_bookings) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_from timestamptz; v_to timestamptz; v_pick uuid; v_mine boolean; v_songs uuid[]; v_n int[]; v_total int; v_over boolean;
begin
  v_from := coalesce((select min(p.starts_at) from public.radio_plays p where p.booking_id = b.id), b.starts_at);
  v_to := b.starts_at + interval '24 hours';
  select array_agg(x.song_id order by x.pos) into v_songs from public.radio_booking_songs x where x.booking_id = b.id;
  select array_agg((select count(*)::int from public.battle_votes v where v.booking_id = b.id and v.song_id = s) order by n) into v_n from unnest(v_songs) with ordinality u(s, n);
  v_total := coalesce(v_n[1], 0) + coalesce(v_n[2], 0);
  select v.song_id into v_pick from public.battle_votes v where v.booking_id = b.id and v.voter_id = v_uid;
  v_mine := exists (select 1 from public.songs s where s.id = any (v_songs) and s.owner_id = v_uid);
  v_over := now() >= v_to;
  return jsonb_build_object('id', b.id, 'at', v_from, 'ends_at', v_to, 'state', case when v_over then 'over' when now() >= v_from then 'open' else 'soon' end, 'mine', v_mine, 'pick', v_pick,
    'songs', coalesce((select jsonb_agg(public.radio_song_json(s) order by n) filter (where public.radio_song_json(s) is not null) from unnest(v_songs) with ordinality u(s, n)), '[]'::jsonb),
    -- Shares show after your own vote or when it is over, and only once five people voted.
    'shares', case when v_total >= 5 and (v_over or v_pick is not null) then jsonb_build_array(round(100.0 * v_n[1] / v_total)::int, 100 - round(100.0 * v_n[1] / v_total)::int) end,
    'winner', case when v_over and v_total >= 5 and v_n[1] <> v_n[2] then v_songs[case when v_n[1] > v_n[2] then 1 else 2 end] end,
    'reminded', exists (select 1 from public.radio_reminders r where r.booking_id = b.id and r.user_id = v_uid));
end $$;
create or replace function public.battle_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q.j order by q.starts_at desc), '[]'::jsonb) from (
    select b.starts_at, public.battle_json(b) j from public.radio_bookings b where b.kind = 'battle' and b.status = 'booked'
      and (auth.uid() is null or not exists (select 1 from public.radio_booking_songs x join public.songs s on s.id = x.song_id where x.booking_id = b.id and public.collab_blocked(auth.uid(), s.owner_id)))
    order by b.starts_at desc limit 30) q where jsonb_array_length(q.j->'songs') = 2;
$$;
create or replace function public.battle_vote(p_id uuid, p_song uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.radio_bookings%rowtype; j jsonb;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into b from public.radio_bookings x where x.id = p_id and x.kind = 'battle' and x.status = 'booked';
  if b.id is null then raise exception 'This battle is gone'; end if;
  j := public.battle_json(b);
  if j->>'state' = 'soon' then raise exception 'Voting opens when the first song is on the air'; end if;
  if j->>'state' = 'over' then raise exception 'Voting is over'; end if;
  if (j->>'mine')::boolean then raise exception 'One of these songs is yours'; end if;
  if not exists (select 1 from public.radio_booking_songs x where x.booking_id = p_id and x.song_id = p_song) then raise exception 'Pick one of the two songs'; end if;
  insert into public.battle_votes (booking_id, voter_id, song_id) values (p_id, v_uid, p_song) on conflict do nothing;
  return public.battle_json(b);
end $$;

-- ================================================================ 4. release planner
create table if not exists public.release_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  song_id uuid references public.songs(id) on delete set null,
  release_on date not null,
  created_at timestamptz not null default now()
);
create index if not exists release_plans_owner on public.release_plans (owner_id, release_on);
create table if not exists public.release_steps (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.release_plans(id) on delete cascade,
  key text check (key is null or key ~ '^[a-z_]{2,20}$'),
  label text not null check (char_length(btrim(label)) between 1 and 140),
  due_on date not null,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists release_steps_plan on public.release_steps (plan_id, due_on);
alter table public.release_plans enable row level security;
alter table public.release_steps enable row level security;
revoke all on public.release_plans, public.release_steps from public, anon, authenticated;
grant select, delete on public.release_plans, public.release_steps to authenticated;
grant update (title, song_id) on public.release_plans to authenticated;
grant update (done_at) on public.release_steps to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'release_plans' and policyname = 'release_plans_own') then
    create policy release_plans_own on public.release_plans for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
    create policy release_steps_own on public.release_steps for all to authenticated
      using (exists (select 1 from public.release_plans p where p.id = plan_id and p.owner_id = (select auth.uid())))
      with check (exists (select 1 from public.release_plans p where p.id = plan_id and p.owner_id = (select auth.uid())));
  end if;
end $$;

-- p_steps: [{key, label, days}], days counted from the release day (-7 is a week before).
create or replace function public.release_create(p_title text, p_on date, p_song uuid, p_steps jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if nullif(btrim(p_title), '') is null then raise exception 'Give it a name'; end if;
  if p_on is null or p_on < current_date - 1 or p_on > current_date + 400 then raise exception 'Pick a day from today on'; end if;
  if p_song is not null and not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then raise exception 'Pick one of your own songs'; end if;
  if (select count(*) from public.release_plans p where p.owner_id = v_uid) >= 30 then raise exception 'You have 30 plans. Delete an old one first'; end if;
  insert into public.release_plans (owner_id, title, song_id, release_on) values (v_uid, left(btrim(p_title), 120), p_song, p_on) returning id into v_id;
  insert into public.release_steps (plan_id, key, label, due_on)
  select v_id, x->>'key', left(btrim(x->>'label'), 140), p_on + least(greatest((x->>'days')::int, -120), 120) from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) x limit 20;
  return v_id;
end $$;
create or replace function public.release_step_add(p_plan uuid, p_label text, p_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.release_plans p where p.id = p_plan and p.owner_id = auth.uid()) then raise exception 'This plan is gone'; end if;
  if (select count(*) from public.release_steps s where s.plan_id = p_plan) >= 40 then raise exception 'That is 40 steps. Delete one first'; end if;
  insert into public.release_steps (plan_id, label, due_on) values (p_plan, left(btrim(p_label), 140), p_on) returning id into v_id;
  return v_id;
end $$;
-- A new day moves every step that is not done yet by as many days.
create or replace function public.release_move(p_plan uuid, p_on date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_was date;
begin
  select p.release_on into v_was from public.release_plans p where p.id = p_plan and p.owner_id = auth.uid();
  if v_was is null then raise exception 'This plan is gone'; end if;
  if p_on is null or p_on < current_date - 1 or p_on > current_date + 400 then raise exception 'Pick a day from today on'; end if;
  update public.release_steps set due_on = due_on + (p_on - v_was) where plan_id = p_plan and done_at is null;
  update public.release_plans set release_on = p_on where id = p_plan;
end $$;

-- ================================================================ who may call what
do $$
declare f text;
begin
  foreach f in array array['radio_ready_track(uuid)', 'radio_booking_left(uuid)', 'radio_booking_until(text, timestamptz)', 'radio_held(uuid)', 'radio_booking_room(text, timestamptz)', 'radio_booking_next(text, timestamptz)',
      'radio_free_hours()', 'radio_song_json(uuid)', 'radio_was_on(uuid)', 'radio_booking_json(public.radio_bookings, boolean)', 'battle_match()', 'battle_json(public.radio_bookings)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['radio_booth()', 'radio_pickable(text)', 'radio_book(text, uuid[], timestamptz)', 'radio_unbook(uuid)', 'radio_remind(uuid, boolean)', 'battle_enter(uuid)', 'battle_leave()', 'battle_vote(uuid, uuid)',
      'release_create(text, date, uuid, jsonb)', 'release_step_add(uuid, text, date)', 'release_move(uuid, date)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  foreach f in array array['radio_specials()', 'battle_list()'] loop
    execute 'revoke all on function public.' || f || ' from public';
    execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
end $$;
