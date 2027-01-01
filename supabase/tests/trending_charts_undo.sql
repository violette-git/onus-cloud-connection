-- Takes 20261230060000_onus_trending_charts.sql back out: the Top 100 works as before, the extra charts are gone.
-- Roll the website and the app back first.
begin;
drop function if exists public.charts(text, text, int);
drop function if exists public.charts_menu();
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
drop function if exists trending_private.pick(text, text, uuid);
drop function if exists trending_private.total(timestamptz, timestamptz);
drop function if exists trending_private.bank();
drop function if exists trending_private.day_points();
drop function if exists trending_private.all_votes(timestamptz, timestamptz);
drop function if exists trending_private.need();
drop table if exists trending_private.scores, trending_private.shelves, trending_private.shelf_songs;
alter table trending_private.song_days drop column if exists points;
alter table trending_private.state drop column if exists banked;
revoke all on all functions in schema trending_private from public, anon, authenticated;
update trending_private.state set again_at = null where true;
commit;
