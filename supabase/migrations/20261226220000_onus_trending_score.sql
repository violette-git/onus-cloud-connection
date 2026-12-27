-- ONUS trending, the new score (Dec 26 2026): more signals, fairness, one chart for Home (first 20) and Explore (100).
--
-- 1. trending_private: notes of listens (never who), a small copy of the chart, one chart a day, and daily totals.
-- 2. note_signal(kind, song): a signed-in person played a song, heard it to the end, came by a shared link, or
--    followed the artist from it. Signed-out listeners are not counted: nobody can be held to a limit there.
--    The station's own schedule is not counted either: the station picked that song, not the listener.
-- 3. rebuild(): the score. hot_songs() serves the copy and has it made again when it is older than 20 seconds.
-- 4. chart_next(): what fills a list that has fewer ranked songs than room.
-- 5. admin_trending_guard(): what the fairness rules left out, for the owner console.
--
-- Privacy: a listening note holds a song, a day and a one-way code made from the person, the song and a secret
-- kept here, so the same person has another code on every song. No client can read the notes, they are deleted
-- after 14 days, and only totals for a song ever leave this schema. The browser sends none when usage counts are off.
--
-- To add a signal: one line in rebuild()'s "votes" (a table) or "notes" (a note_signal kind), and the words in
-- src/lib/trending.ts. Safe to run twice. Undo: supabase/tests/trending_score_undo.sql

create schema if not exists trending_private;
revoke all on schema trending_private from public, anon, authenticated;

create table if not exists trending_private.state (
  id boolean primary key default true check (id),
  secret bytea not null,
  built_at timestamptz,
  built_day date,
  -- Not made again before this: 20 seconds, or 30 times as long as making it took once the site is big.
  again_at timestamptz,
  links_at timestamptz,
  active int not null default 0, -- people signed in here in the last 14 days
  -- Two settings: what a fresh start is worth, and from how many active people a song needs 3 of them to chart.
  fresh numeric not null default 0.5,
  crowd_from int not null default 10
);
insert into trending_private.state (secret) values (extensions.gen_random_bytes(32)) on conflict (id) do nothing;

create table if not exists trending_private.notes (
  song_id uuid not null references public.songs(id) on delete cascade,
  listener bytea not null,
  kind text not null check (kind in ('play','finish','share','follow')),
  day date not null,
  new_account boolean not null default false,
  from_chart boolean not null default false, -- pressed on the chart itself: counts half
  started timestamptz, -- play only, today only: a finish has to come a while later
  primary key (song_id, listener, kind, day)
);
create index if not exists trending_notes_day_idx on trending_private.notes (day);

-- Totals a day, kept for the monthly and all time charts. Nobody is in here.
create table if not exists trending_private.song_days (
  song_id uuid not null references public.songs(id) on delete cascade,
  day date not null,
  plays int not null default 0, finishes int not null default 0, shares int not null default 0, follows int not null default 0,
  primary key (song_id, day)
);

-- Accounts that used the same browser count as one person.
create table if not exists trending_private.links (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  person uuid not null
);

create table if not exists trending_private.chart (
  rank int primary key,
  song_id uuid not null references public.songs(id) on delete cascade,
  score numeric not null,
  play_count int not null,
  finish_count int not null
);
-- The chart as it stood at the end of each day (US Central), for "since yesterday" and past weeks.
create table if not exists trending_private.chart_days (
  day date not null,
  rank int not null,
  song_id uuid not null references public.songs(id) on delete cascade,
  score numeric not null,
  primary key (day, rank)
);

alter table trending_private.state enable row level security;
alter table trending_private.notes enable row level security;
alter table trending_private.song_days enable row level security;
alter table trending_private.links enable row level security;
alter table trending_private.chart enable row level security;
alter table trending_private.chart_days enable row level security;
revoke all on all tables in schema trending_private from public, anon, authenticated;

create or replace function trending_private.person(p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select l.person from trending_private.links l where l.user_id = p_user), p_user);
$$;
create or replace function trending_private.code(p_person uuid, p_song uuid) returns bytea
language sql stable security definer set search_path = '' as $$
  select extensions.hmac(convert_to(p_person::text || ':' || p_song::text, 'UTF8'), (select st.secret from trending_private.state st), 'sha256');
$$;

create or replace function public.note_signal(p_kind text, p_song uuid, p_from_chart boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_owner uuid; v_person uuid; v_code bytea; v_new boolean;
  v_day date := (now() at time zone 'utc')::date; v_n int;
begin
  if v_uid is null or p_song is null or p_kind not in ('play','finish','share','follow') then return; end if;
  select s.owner_id into v_owner from public.songs s where s.id = p_song and s.hidden_at is null;
  select p.created_at > now() - interval '1 day' into v_new from public.profiles p where p.id = v_uid;
  if v_owner is null or v_new is null then return; end if;
  v_person := trending_private.person(v_uid);
  if v_person = trending_private.person(v_owner) then return; end if; -- nobody moves their own song
  v_code := trending_private.code(v_person, p_song);

  if p_kind = 'finish' then
    -- Only after a play noted here, and no sooner than most of it could have been heard. Three minutes in is
    -- enough for any song, so a long one is not held back by its length.
    if not exists (
      select 1 from trending_private.notes n join public.radio_tracks t on t.song_id = n.song_id and t.status = 'active'
      where n.song_id = p_song and n.listener = v_code and n.kind = 'play' and n.day >= v_day - 1
        and n.started <= now() - make_interval(secs => least(t.duration_ms * 0.75 / 1000.0, 170))) then return; end if;
  elsif p_kind = 'share' then
    if exists (select 1 from trending_private.notes n where n.song_id = p_song and n.listener = v_code and n.kind = 'share') then return; end if;
  elsif p_kind = 'follow' then
    -- A follow made just now, and once for the artist, whichever song it came from.
    if not exists (select 1 from public.follows f where f.follower_id = v_uid and f.followee_id = v_owner and f.created_at > now() - interval '10 minutes')
      or exists (select 1 from public.songs s join trending_private.notes n on n.song_id = s.id and n.kind = 'follow'
                 where s.owner_id = v_owner and n.listener = trending_private.code(v_person, s.id)) then return; end if;
  end if;

  insert into trending_private.notes (song_id, listener, kind, day, new_account, from_chart, started)
  values (p_song, v_code, p_kind, v_day, v_new, coalesce(p_from_chart, false), case when p_kind = 'play' then now() end)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 1 then
    insert into trending_private.song_days as d (song_id, day, plays, finishes, shares, follows)
    values (p_song, v_day, (p_kind = 'play')::int, (p_kind = 'finish')::int, (p_kind = 'share')::int, (p_kind = 'follow')::int)
    on conflict (song_id, day) do update set plays = d.plays + excluded.plays, finishes = d.finishes + excluded.finishes,
      shares = d.shares + excluded.shares, follows = d.follows + excluded.follows;
  end if;
end $$;
revoke all on function public.note_signal(text, uuid, boolean) from public, anon;
grant execute on function public.note_signal(text, uuid, boolean) to authenticated;

-- Every public vote of the last 14 days on a song people can see: who, what and when. The owner check uses it too.
-- Weights: like 1, dislike -1, comment 2, emoji reaction 0.5, heat 10, in a playlist 3; a like or a reaction given
-- while the song is on the radio counts twice.
create or replace function trending_private.votes()
returns table (song_id uuid, user_id uuid, kind text, w numeric, at timestamptz)
language sql stable security definer set search_path = '' as $$
  with raw as (
    select l.song_id, l.user_id, 'like' as kind, 1.0 as w, l.created_at as at from public.song_likes l
    union all select d.song_id, d.user_id, 'dislike', -1.0, d.created_at from public.song_dislikes d
    union all select c.song_id, c.author_id, 'comment', 2.0, min(c.created_at) from public.comments c
      where c.song_id is not null and c.hidden_at is null group by c.song_id, c.author_id
    union all select r.target_id, r.user_id, 'reaction', 0.5, min(r.created_at) from public.reactions r where r.target_type = 'song' group by r.target_id, r.user_id
    union all select h.song_id, h.user_id, 'heat', 10.0, h.given_at from public.heat_votes h
    union all select ps.song_id, pl.owner_id, 'playlist', 3.0, min(ps.added_at) from public.playlist_songs ps
      join public.playlists pl on pl.id = ps.playlist_id group by ps.song_id, pl.owner_id
  ), recent as (
    select * from raw where raw.at > now() - interval '14 days'
  )
  select * from recent
  union all
  select r.song_id, r.user_id, 'radio ' || r.kind, r.w, r.at from recent r
  where r.kind in ('like', 'reaction') and exists (
    select 1 from public.radio_tracks t join public.radio_plays p on p.track_id = t.id and p.kind = 'song'
    where t.song_id = r.song_id and r.at >= p.starts_at and r.at < p.ends_at + interval '20 seconds');
$$;

create or replace function trending_private.rebuild() returns void
language plpgsql volatile security definer set search_path = '' set enable_nestloop = off set jit = off as $$
declare
  st trending_private.state; v_today date := (now() at time zone 'utc')::date;
  v_day date := (now() at time zone 'America/Chicago')::date;
begin
  select * into st from trending_private.state for update;
  if st.again_at > now() then return; end if;

  -- Which accounts are one person: looked at every 10 minutes.
  if st.links_at is null or st.links_at < now() - interval '10 minutes' then
    -- Every "where true" here is needed: the site's own connection refuses a delete or update without a where.
    delete from trending_private.links where true;
    insert into trending_private.links (user_id, person)
    with recursive seen as (
      select distinct a.anon_id, a.user_id from public.analytics_events a join public.profiles p on p.id = a.user_id
      where a.user_id is not null and a.at > now() - interval '30 days'
    ), pair as (
      select distinct a.user_id as u, b.user_id as v from seen a join seen b on b.anon_id = a.anon_id and b.user_id <> a.user_id
    ), reach as (
      select u, v from pair union select r.u, p.v from reach r join pair p on p.u = r.v
    )
    select r.u, least(r.u::text, min(r.v::text))::uuid from reach r group by r.u;
    delete from trending_private.notes where day < v_today - 14;
    update trending_private.notes set started = null where started is not null and day < v_today - 1;
    update trending_private.state set links_at = now(), active = (
      select count(distinct a.user_id) from public.analytics_events a where a.user_id is not null and a.at > now() - interval '14 days')
      where true returning * into st;
  end if;

  -- The first build of a new day keeps yesterday's last chart.
  if st.built_day < v_day then
    insert into trending_private.chart_days (day, rank, song_id, score)
    select st.built_day, c.rank, c.song_id, c.score from trending_private.chart c on conflict do nothing;
  end if;

  delete from trending_private.chart where true;
  insert into trending_private.chart (rank, song_id, score, play_count, finish_count)
  with who as (
    select p.id, coalesce(l.person, p.id) as person, p.created_at from public.profiles p left join trending_private.links l on l.user_id = p.id
  ), live as (
    select s.id, s.created_at, s.genres, w.person as artist, s.owner_id from public.songs s join who w on w.id = s.owner_id where s.hidden_at is null
  ), air as (
    -- Songs the radio plays more than the usual get less from a like given on the radio, so airtime is no head start.
    select t.song_id, least(1, avg(count(*)) over () / count(*)) as f from public.radio_plays p join public.radio_tracks t on t.id = p.track_id
    where p.kind = 'song' and p.starts_at > now() - interval '14 days' and p.starts_at < now() group by t.song_id
  ), v as (
    -- One vote of each kind for each person, none on their own song.
    select distinct on (x.song_id, x.kind, w.person) x.song_id, extensions.hmac(convert_to(w.person::text || ':' || x.song_id::text, 'UTF8'), st.secret, 'sha256') as who, -- the same as code()
      x.w * case when x.kind like 'radio %' then coalesce(a.f, 1) else 1 end as w, x.at,
      w.created_at > x.at - interval '1 day' as is_new
    from trending_private.votes() x join who w on w.id = x.user_id join live l on l.id = x.song_id and l.artist <> w.person left join air a on a.song_id = x.song_id
    order by x.song_id, x.kind, w.person, x.at desc
  ), heard as (
    -- One person's listening: a play a day 0.25 (0.5 when heard to the end), 0.25 more for coming back another day, 1.5 at most.
    select n.song_id, n.listener, bool_or(n.new_account) as is_new, bool_or(n.kind = 'finish') as finished, max(n.day) as last_day,
      count(distinct n.day) as days
    from trending_private.notes n where n.kind in ('play', 'finish') and n.day > v_today - 14 group by n.song_id, n.listener
  ), heard_days as (
    select n.song_id, n.listener, n.day,
      case when bool_or(n.kind = 'finish') then 0.5 else 0.25 end * case when bool_or(n.from_chart) then 0.5 else 1 end as w
    from trending_private.notes n where n.kind in ('play', 'finish') and n.day > v_today - 14 group by n.song_id, n.listener, n.day
  ), pts as (
    select v.song_id, v.who, v.is_new, v.w as raw, v.at, (v.at at time zone 'utc')::date >= v_today - 1 as recent,
      v.w * power(0.5, extract(epoch from now() - v.at) / 259200.0) * case when v.is_new then 0.5 else 1 end as p
    from v
    union all
    select h.song_id, h.listener, h.is_new, null, null, false,
      least(1.5, sum(d.w * power(0.5, (v_today - d.day) / 3.0)) + case when h.days > 1 then 0.25 * power(0.5, (v_today - h.last_day) / 3.0) else 0 end)
        * case when h.is_new then 0.5 else 1 end
    from heard h join heard_days d on d.song_id = h.song_id and d.listener = h.listener
    group by h.song_id, h.listener, h.is_new, h.days, h.last_day
    union all
    select d.song_id, d.listener, false, d.w, d.day::timestamp at time zone 'utc', d.day >= v_today - 1, 0 from heard_days d
    union all
    select n.song_id, n.listener, n.new_account, case n.kind when 'follow' then 2.0 else 1.0 end, n.day::timestamp at time zone 'utc', n.day >= v_today - 1,
      case n.kind when 'follow' then 2.0 else 1.0 end * power(0.5, (v_today - n.day) / 3.0) * case when n.new_account then 0.5 else 1 end
    from trending_private.notes n where n.kind in ('share', 'follow') and n.day > v_today - 14
  ), song as (
    select l.id, l.artist, l.created_at, l.genres,
      -- Votes from accounts made that same day: past 5 points together, each further point counts a quarter.
      coalesce(sum(x.p) filter (where not x.is_new), 0) + (select least(n, 5) + greatest(n - 5, 0) * 0.25 from (select coalesce(sum(x.p) filter (where x.is_new), 0) as n) q) as base,
      coalesce(sum(x.raw) filter (where x.recent and x.raw > 0), 0) as lately,
      coalesce(sum(x.raw) filter (where not x.recent and x.raw > 0), 0)
        / greatest(1, least(6, extract(epoch from now() - l.created_at) / 172800.0 - 1)) as usual,
      count(distinct x.who) filter (where x.recent and x.raw > 0) as people,
      count(distinct x.who) filter (where x.raw > 0) as crowd,
      -- A song's fresh start: its first love in 14 days, or its upload while nobody has found it. A song that sat
      -- unheard for a year starts exactly like one from today; the upload date takes nothing off anywhere.
      coalesce(min(x.at) filter (where x.raw > 0), l.created_at) as fresh_from,
      coalesce(max(f.n), 0) as followers
    from live l left join pts x on x.song_id = l.id
    left join (select fo.followee_id, count(*) as n from public.follows fo group by fo.followee_id) f on f.followee_id = l.owner_id
    group by l.id, l.artist, l.created_at, l.genres
  ), genre as (
    -- Songs compete with their own genre's usual numbers, once 10 songs of a genre have points: up to half more or a third less.
    select g.genre, greatest(0.667, least(1.5, sqrt((select avg(b.base) from song b where b.base > 0) / avg(s.base)))) as f
    from song s cross join lateral unnest(s.genres) as g(genre) where s.base > 0 group by g.genre having count(*) >= 10
  ), song_genre as (
    select s.id, avg(g.f) as f from song s cross join lateral unnest(s.genres) as x(genre) join genre g on g.genre = x.genre group by s.id
  ), scored as (
    select s.id, s.artist, s.fresh_from as created_at, s.crowd,
      s.base
        * case when s.base > 0 then
            (1 + 0.5 * greatest(0, 1 - s.followers / 100.0)) -- small artists: up to half more, gone at 100 followers
            * (1 + case when s.people >= 3 and s.lately >= 2 * greatest(s.usual, 1) then least(0.5, 0.25 * (s.lately / greatest(s.usual, 1) - 1)) else 0 end) -- growing faster than usual
            * coalesce(sg.f, 1)
          else 1 end
        -- A fresh start is worth half a like, gone after 48 hours.
        + case when s.base >= 0 then st.fresh * greatest(0, 1 - extract(epoch from now() - s.fresh_from) / 172800.0) else 0 end as score
    from song s left join song_genre sg on sg.id = s.id
  ), mine as (
    -- An artist's own songs, best first: 2 in the top 20, 10 in the top 100.
    select z.*, row_number() over (partition by z.artist order by z.score desc, z.created_at desc, z.id) as nth from scored z
    -- 3 different people before a song can chart, once 10 people use the site. Until then one is enough.
    where z.score > 0.0005 and z.crowd >= case when st.active >= st.crowd_from then 3 else 1 end
  ), top as (
    select m.*, m.nth <= 2 and row_number() over (partition by m.nth <= 2 order by m.score desc, m.created_at desc, m.id) <= 20 as first20 from mine m
  ), placed as (
    -- With too few artists to fill the chart, the songs over the limit follow after everyone else's.
    select t.*, row_number() over (order by case when t.first20 then 0 when t.nth <= 10 then 1 else 2 end, t.score desc, t.created_at desc, t.id) as rank from top t
  )
  select p.rank, p.id, round(p.score::numeric, 3),
    coalesce(h.n, 0), coalesce(h.done, 0)
  from placed p left join (select he.song_id, count(*) as n, count(*) filter (where he.finished) as done from heard he group by he.song_id) h on h.song_id = p.id
  where p.rank <= 100;

  update trending_private.state set built_at = now(), built_day = v_day, again_at = now() + greatest(interval '20 seconds', 30 * (clock_timestamp() - now())) where true;
end $$;

drop function if exists public.hot_songs(int, int);
-- The chart, best first. p_days is no longer used (one chart for the whole site) and stays for older callers.
create function public.hot_songs(p_limit int default 20, p_days int default 14)
returns table (song_id uuid, score numeric, like_count int, dislike_count int, comment_count int, heat_count int, play_count int, finish_count int)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce((select st.again_at <= now() from trending_private.state st), true)
    and pg_try_advisory_xact_lock(hashtext('onus trending')) then
    begin
      perform trending_private.rebuild();
    exception when others then
      raise warning 'trending rebuild: %', sqlerrm; -- the last good chart stays up
    end;
  end if;
  return query
    select c.song_id, c.score, st.like_count, st.dislike_count, st.comment_count, st.heat_count, c.play_count, c.finish_count
    from trending_private.chart c
    join public.songs s on s.id = c.song_id and s.hidden_at is null
    join public.song_conversation_stats st on st.song_id = c.song_id
    order by c.rank limit greatest(1, least(coalesce(p_limit, 20), 100));
end $$;
grant execute on function public.hot_songs(int, int) to anon, authenticated, service_role;

-- What follows the ranked songs when there are fewer than the list has room for: never only the newest. First the
-- songs closest to charting, then by turns a new one and one that has hardly been heard, whatever its age, artists
-- in turn too. The order changes every day.
create or replace function public.chart_next(p_limit int default 20) returns table (song_id uuid)
language sql stable security definer set search_path = '' set enable_nestloop = off as $$
  with day as (select (now() at time zone 'America/Chicago')::date::text as d),
  love as (
    select n.song_id from trending_private.notes n where n.kind in ('play', 'finish')
    union select v.song_id from trending_private.votes() v join public.songs so on so.id = v.song_id where v.w > 0 and v.user_id <> so.owner_id
  ), plays as (
    select d.song_id, sum(d.plays) as n from trending_private.song_days d group by d.song_id
  ), rest as (
    select s.id, s.owner_id, s.created_at > now() - interval '7 days' as is_new, l.song_id is not null as started, coalesce(p.n, 0) as heard,
      md5(s.id::text || (select d from day)) as shuffle
    from public.songs s left join love l on l.song_id = s.id left join plays p on p.song_id = s.id
    where s.hidden_at is null and not exists (select 1 from trending_private.chart c where c.song_id = s.id)
  ), turns as (
    select r.*, row_number() over (partition by r.started, r.is_new, r.owner_id order by r.heard, r.shuffle) as turn from rest r
  ), lined as (
    select t.*, row_number() over (partition by t.started, t.is_new order by t.turn, t.shuffle) as line from turns t
  )
  select l.id from lined l order by l.started desc, l.line, l.is_new limit greatest(0, least(coalesce(p_limit, 20), 100));
$$;
revoke all on function public.chart_next(int) from public;
grant execute on function public.chart_next(int) to anon, authenticated, service_role;

-- For the owner console: what the fairness rules changed, from votes everyone can see. Listening is never in here.
create or replace function public.admin_trending_guard() returns json
language plpgsql stable security definer set search_path = '' as $$
declare v json;
begin
  perform public.admin_need('analytics');
  with who as (select p.id, p.handle::text as handle, p.created_at, trending_private.person(p.id) as person from public.profiles p),
  x as (
    select t.*, w.handle, w.person, w.created_at > t.at - interval '1 day' as is_new, s.title, o.handle as artist, o.id as owner_id, o.person as artist_person,
      row_number() over (partition by t.song_id, t.kind, w.person order by t.at desc) as nth
    from trending_private.votes() t join who w on w.id = t.user_id join public.songs s on s.id = t.song_id join who o on o.id = s.owner_id
    where t.kind not like 'radio %'
  )
  select json_build_object(
    'linked', (select coalesce(json_agg(q.h), '[]') from (select json_agg(w.handle order by w.handle) as h from who w group by w.person having count(*) > 1) q),
    'left_out', (select coalesce(json_agg(q order by q.at desc), '[]') from (
      select x.song_id, x.title, x.artist, x.handle, x.kind, x.at, case when x.person = x.artist_person then 'artist' else 'twice' end as reason
      from x where x.user_id <> x.owner_id and (x.person = x.artist_person or x.nth > 1) order by x.at desc limit 100) q),
    'bursts', (select coalesce(json_agg(q), '[]') from (
      select x.song_id, x.title, x.artist, count(distinct x.person)::int as accounts from x where x.is_new and x.person <> x.artist_person
      group by 1, 2, 3 having sum(x.w) * 0.5 > 5 limit 50) q)
  ) into v;
  return v;
end $$;
revoke all on function public.admin_trending_guard() from public, anon;
grant execute on function public.admin_trending_guard() to authenticated;
revoke all on all functions in schema trending_private from public, anon, authenticated;
