-- Listener extras (Dec 26 2026): comments pinned to a moment, the radio you missed, days that only add up, and a
-- listening history that is off until its owner turns it on.
-- Additive: one new column on comments, new tables and functions. Safe to run twice.
-- Undo: supabase/tests/listener_extras_undo.sql

-- ================================================================ 1. a comment at a moment of the song
alter table public.comments add column if not exists at_ms integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'comments_at_ms_check') then
    alter table public.comments add constraint comments_at_ms_check
      check (at_ms is null or (at_ms between 0 and 7200000 and song_id is not null and parent_id is null));
  end if;
end $$;
comment on column public.comments.at_ms is 'The moment of the song this comment is about, in milliseconds. Only on a song, never on a reply.';

-- ================================================================ 2. while you were away
-- The best songs that aired on a station since a time, at most two days back. The time comes from the listener's own
-- device: ONUS does not know who listened. "Best" is likes, then how lately it was liked, one or two per artist.
create or replace function public.radio_missed(p_channel text, p_since timestamptz, p_limit int default 6) returns jsonb
language sql stable security definer set search_path = '' as $$
  with span as (select greatest(coalesce(p_since, now() - interval '12 hours'), now() - interval '48 hours') as since),
  aired as (
    select t.song_id, max(p.starts_at) as at
    from public.radio_plays p
    join public.radio_tracks t on t.id = p.track_id and t.status = 'active' and t.on_radio and public.radio_track_cleared(t)
    where p.kind = 'song' and p.channel_id = p_channel and p.starts_at >= (select since from span) and p.ends_at <= now()
    group by t.song_id
  ), ranked as (
    select a.song_id, a.at, s.title, s.owner_id, s.cover_url, s.made_with, s.model_version, s.ai_level, pr.handle::text as handle, pr.display_name,
      (select count(*) from public.song_likes l where l.song_id = s.id) as likes,
      (select count(*) from public.song_likes l where l.song_id = s.id and l.created_at > now() - interval '14 days') as fresh
    from aired a join public.songs s on s.id = a.song_id and s.hidden_at is null
    join public.profiles pr on pr.id = s.owner_id
    where not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = s.owner_id)
  ), spread as (
    select r.*, row_number() over (partition by r.owner_id order by r.fresh desc, r.likes desc, r.at desc, r.song_id) as nth from ranked r
  )
  select jsonb_build_object(
    'since', (select since from span),
    'aired', (select count(*) from ranked),
    'songs', coalesce((select jsonb_agg(jsonb_build_object('song_id', x.song_id, 'title', x.title, 'handle', x.handle, 'display_name', x.display_name,
        'cover_url', x.cover_url, 'made_with', x.made_with, 'model_version', x.model_version, 'ai_level', x.ai_level, 'at', x.at, 'likes', x.likes) order by x.pos)
      from (select s.*, row_number() over (order by ((s.nth - 1) / 2), s.fresh desc, s.likes desc, s.at desc, s.song_id) as pos from spread s
            order by pos limit greatest(1, least(coalesce(p_limit, 6), 12))) x), '[]'::jsonb));
$$;
revoke all on function public.radio_missed(text, timestamptz, int) from public;
grant execute on function public.radio_missed(text, timestamptz, int) to anon, authenticated;

-- ================================================================ 3. days that only add up
-- The days someone took part, counted from what they already did here. A missed day takes nothing away. Only for
-- the person themselves.
create or replace function public.my_days() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_tz text := public.radio_tz(); v_today date := (now() at time zone public.radio_tz())::date; v_days date[]; v_guess date[];
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select coalesce(array_agg(distinct (i.guessed_at at time zone v_tz)::date), '{}') into v_guess
  from game_private.items i where i.player = v_uid and i.guessed_at is not null;
  select coalesce(array_agg(distinct d order by d), '{}') into v_days from (
    select unnest(v_guess) as d
    union select (l.created_at at time zone v_tz)::date from public.song_likes l where l.user_id = v_uid
    union select (h.given_at at time zone v_tz)::date from public.heat_votes h where h.user_id = v_uid
    union select (c.created_at at time zone v_tz)::date from public.comments c where c.author_id = v_uid
    union select (p.created_at at time zone v_tz)::date from public.posts p where p.author_id = v_uid
    union select (s.created_at at time zone v_tz)::date from public.songs s where s.owner_id = v_uid
    union select (r.sent_at at time zone v_tz)::date from public.swap_reviews r where r.reviewer_id = v_uid and r.sent_at is not null
  ) q;
  return jsonb_build_object(
    'total', cardinality(v_days),
    'guess_days', cardinality(v_guess),
    'today', v_today = any (v_days),
    'month', (select count(*) from unnest(v_days) d where d >= date_trunc('month', v_today)::date),
    'week', (select jsonb_agg(jsonb_build_object('day', to_char(g, 'YYYY-MM-DD'), 'on', g::date = any (v_days)) order by g) from generate_series(v_today - 6, v_today, interval '1 day') g),
    'next', (select min(m) from unnest(array[3, 7, 14, 30, 50, 75, 100, 150, 200, 300, 365, 500, 730, 1000]) m where m > cardinality(v_days)));
end $$;
revoke all on function public.my_days() from public, anon;
grant execute on function public.my_days() to authenticated;

-- ================================================================ 4. a listening history of your own
create table if not exists public.listening_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  on_since timestamptz
);
comment on table public.listening_prefs is 'Who turned on their own listening history. on_since null = off.';
create table if not exists public.listening_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  song_id uuid not null references public.songs(id) on delete cascade,
  channel_id text not null default '',
  plays integer not null default 0 check (plays >= 0),
  seconds integer not null default 0 check (seconds >= 0),
  primary key (user_id, day, song_id, channel_id)
);
comment on table public.listening_days is 'One person''s own listening, added up per day, song and radio channel (empty = played on its own). Kept only while they have it on; only they can read it.';
create index if not exists listening_days_song on public.listening_days (song_id);
alter table public.listening_prefs enable row level security;
alter table public.listening_days enable row level security;
revoke all on public.listening_prefs, public.listening_days from public, anon, authenticated;
-- No policies on purpose: every read and write goes through the functions below.

create or replace function public.history_set(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  insert into public.listening_prefs (user_id, on_since) values (v_uid, case when p_on then now() end)
  on conflict (user_id) do update set on_since = case when p_on then coalesce(listening_prefs.on_since, now()) end;
  return coalesce(p_on, false);
end $$;

-- What a player heard: [{song, channel, seconds, at}], at most 200 at a time (the phone sends what it kept while its
-- screen was off). Nothing is written while the history is off, and no day can hold more than 24 hours.
create or replace function public.history_add(p_heard jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_since timestamptz; v_tz text := public.radio_tz(); r record; v_n int := 0; v_day date; v_left int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select on_since into v_since from public.listening_prefs where user_id = v_uid;
  if v_since is null or jsonb_typeof(p_heard) is distinct from 'array' then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:history:' || v_uid::text, 0));
  for r in
    select s.id as song, coalesce(c.id, '') as channel, least(greatest(coalesce((x->>'seconds')::numeric, 0), 0), 7200)::int as seconds,
      least(coalesce(to_timestamp((x->>'at')::numeric / 1000), now()), now()) as at
    from (select x from jsonb_array_elements(p_heard) x where jsonb_typeof(x) = 'object'
            and x->>'song' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and coalesce(x->>'seconds', '0') ~ '^[0-9]{1,6}(\.[0-9]+)?$' and coalesce(x->>'at', '1') ~ '^[0-9]{1,14}$' limit 200) q
    join public.songs s on s.id = (x->>'song')::uuid
    left join public.radio_channels c on c.id = x->>'channel'
  loop
    -- Heard before the switch was on, or too short to count.
    continue when r.at < v_since or r.at < now() - interval '14 days' or r.seconds < 10;
    v_day := (r.at at time zone v_tz)::date;
    select 86400 - coalesce(sum(d.seconds), 0) into v_left from public.listening_days d where d.user_id = v_uid and d.day = v_day;
    continue when v_left <= 0;
    insert into public.listening_days (user_id, day, song_id, channel_id, plays, seconds)
    values (v_uid, v_day, r.song, r.channel, 1, least(r.seconds, v_left))
    on conflict (user_id, day, song_id, channel_id) do update set plays = listening_days.plays + 1, seconds = listening_days.seconds + excluded.seconds;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.history_clear() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from public.listening_days where user_id = auth.uid();
end $$;

create or replace function public.history_mine(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_from date := (now() at time zone public.radio_tz())::date - greatest(1, least(coalesce(p_days, 30), 400)) + 1;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  return jsonb_build_object(
    'on_since', (select on_since from public.listening_prefs where user_id = v_uid),
    'kept', exists (select 1 from public.listening_days where user_id = v_uid),
    'minutes', (select coalesce(sum(seconds), 0) / 60 from public.listening_days where user_id = v_uid and day >= v_from),
    'songs', (select count(distinct song_id) from public.listening_days where user_id = v_uid and day >= v_from),
    'days', (select count(distinct day) from public.listening_days where user_id = v_uid and day >= v_from),
    'top_songs', coalesce((select jsonb_agg(jsonb_build_object('song_id', q.id, 'title', q.title, 'handle', q.handle, 'cover_url', q.cover_url, 'made_with', q.made_with,
        'model_version', q.model_version, 'ai_level', q.ai_level, 'plays', q.plays, 'minutes', q.seconds / 60) order by q.seconds desc, q.id)
      from (select s.id, s.title, s.cover_url, s.made_with, s.model_version, s.ai_level, p.handle::text as handle, sum(d.plays)::int as plays, sum(d.seconds) as seconds
            from public.listening_days d join public.songs s on s.id = d.song_id and s.hidden_at is null join public.profiles p on p.id = s.owner_id
            where d.user_id = v_uid and d.day >= v_from group by s.id, p.handle order by sum(d.seconds) desc, s.id limit 5) q), '[]'::jsonb),
    'top_channels', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'minutes', q.seconds / 60) order by q.seconds desc)
      from (select c.id, c.name, sum(d.seconds) as seconds from public.listening_days d join public.radio_channels c on c.id = d.channel_id
            where d.user_id = v_uid and d.day >= v_from group by c.id, c.name order by sum(d.seconds) desc limit 3) q), '[]'::jsonb));
end $$;

do $$
declare f text;
begin
  foreach f in array array['history_set(boolean)', 'history_add(jsonb)', 'history_clear()', 'history_mine(integer)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
