-- ONUS trending, part 4 (Dec 30 2026): reading people better, tags, collabs, hosts' picks, and why your own songs moved.
--
-- 1. What one person's vote is worth (taste, fans, circles). A like counts a quarter more from someone who loves that genre,
--    a little more from someone who finds songs early, and less from someone who likes everything (from 10 active people on).
--    Artists who only ever love each other's songs count half on each other (from 50 active people on; state.circles_from).
--    Read from votes everyone can see. Which songs one person played can still not be put together: the notes don't allow it.
-- 2. Comments count 1 to 3 by length and answers. A second song by the same artist lifts the first one (note kind 'deep').
--    Songs loved for weeks fade slower, more than two weeks at number 1 slowly make room, near ties swap daily.
-- 3. Collabs: everyone credited on a song is its artist. Nobody moves their own song, it takes one place from each, and each gets the note.
-- 4. Tags: 'split' (many likes and many dislikes) and 'back' (an old song that was quiet for a month and is loved again).
-- 5. Hosts' picks: each radio host lifts one song a week that few people have heard. Worth one like, and shown as the host's pick.
-- 6. first_finders: how many songs somebody loved a day or more before they reached the Top 20. A badge, from the day 3 people are needed to chart.
-- 7. my_chart(): an artist's own songs, their places by day and what moved them. Only totals. song_marks(): the tags for one song's page.
-- The upload date still takes nothing off anywhere.
-- Safe to run twice. Needs 20261230120000. Undo: supabase/tests/trending_nuance_undo.sql

-- ================================================================ 1. tables
alter table trending_private.state add column if not exists circles_from int not null default 50;
alter table trending_private.scores add column if not exists parts jsonb;
alter table trending_private.notes drop constraint if exists notes_kind_check;
alter table trending_private.notes add constraint notes_kind_check check (kind in ('play', 'finish', 'share', 'follow', 'deep'));
create table if not exists trending_private.tags (song_id uuid primary key references public.songs(id) on delete cascade, tags text[] not null);
create table if not exists trending_private.picks (
  week date not null, -- its Monday
  host text not null references public.radio_hosts(id), song_id uuid not null references public.songs(id) on delete cascade, primary key (week, host)
);
create table if not exists trending_private.found (song_id uuid primary key references public.songs(id) on delete cascade, at timestamptz not null default now()); -- first time in the Top 20
create table if not exists trending_private.finds (song_id uuid references public.songs(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (song_id, user_id));
alter table trending_private.tags enable row level security;
alter table trending_private.picks enable row level security;
alter table trending_private.found enable row level security;
alter table trending_private.finds enable row level security;
create table if not exists public.first_finders (user_id uuid primary key references public.profiles(id) on delete cascade, songs int not null, last_at timestamptz not null);
comment on table public.first_finders is 'How many songs someone loved before they reached the Top 20. Only the number: which songs stays in trending_private.finds. Written by trending only.';
alter table public.first_finders enable row level security;
drop policy if exists "first_finders read" on public.first_finders;
create policy "first_finders read" on public.first_finders for select using (true);
revoke insert, update, delete, truncate on public.first_finders from public, anon, authenticated;

-- Who made a song: its owner and everyone credited on it, each as one person.
create or replace view trending_private.crew as
  select q.song_id, coalesce(l.person, q.user_id) as person, q.user_id from (
    select s.id as song_id, s.owner_id as user_id from public.songs s union select c.song_id, c.person_id from public.song_credits c) q
  left join trending_private.links l on l.user_id = q.user_id;

-- ================================================================ 2. what a person's vote is worth
-- Genres that are 40% or more of what someone loves, once they love 5 songs.
create or replace function trending_private.taste() returns table (person uuid, genre text)
language sql stable security definer set search_path = '' as $$
  with loved as (
    select distinct trending_private.person(v.user_id) as person, v.song_id from trending_private.all_votes('-infinity', 'infinity') v where v.w > 0 and v.kind <> 'comment'
  ), mine as (
    select l.* from loved l where not exists (select 1 from trending_private.crew c where c.song_id = l.song_id and c.person = l.person)
  )
  select m.person, g.genre from mine m join public.songs s on s.id = m.song_id cross join lateral unnest(s.genres) g(genre)
  group by m.person, g.genre having count(*) >= 5 * 0.4 and count(*) >= 0.4 * (select count(*) from mine x where x.person = m.person) and (select count(*) from mine x where x.person = m.person) >= 5;
$$;
-- picky: 1 up to 30 liked songs in 14 days, then less and less, a third at the lowest. finder: up to a quarter more.
create or replace function trending_private.fans() returns table (person uuid, picky numeric, finder numeric)
language sql stable security definer set search_path = '' as $$
  with n as (
    select trending_private.person(v.user_id) as person, count(distinct v.song_id) as songs from trending_private.all_votes(now() - interval '14 days', 'infinity') v where v.kind in ('like', 'reaction') group by 1
  ), f as (
    select trending_private.person(x.user_id) as person, count(distinct x.song_id) as songs from trending_private.finds x group by 1
  )
  select coalesce(n.person, f.person), case when st.active >= st.crowd_from then greatest(0.33, least(1, sqrt(30.0 / greatest(coalesce(n.songs, 0), 1)))) else 1 end::numeric, (1 + least(0.25, 0.05 * coalesce(f.songs, 0)))::numeric
  from n full join f on f.person = n.person cross join trending_private.state st;
$$;
-- Two artists who loved 3 or more of each other's songs in 60 days, when 8 out of 10 songs that person loves go to such partners.
create or replace function trending_private.circles() returns table (person uuid, artist uuid)
language sql stable security definer set search_path = '' as $$
  with given as (
    select trending_private.person(v.user_id) as person, trending_private.person(s.owner_id) as artist, count(distinct v.song_id) as n
    from trending_private.all_votes(now() - interval '60 days', 'infinity') v join public.songs s on s.id = v.song_id
    where v.w > 0 and (select st.active >= st.circles_from from trending_private.state st) group by 1, 2
  ), pair as (
    select g.person, g.artist, g.n from given g join given b on b.person = g.artist and b.artist = g.person where g.person <> g.artist and g.n >= 3 and b.n >= 3
  )
  select p.person, p.artist from pair p
  where (select sum(x.n) from pair x where x.person = p.person) >= 0.8 * (select sum(g.n) from given g where g.person = p.person and g.artist <> g.person);
$$;

-- ================================================================ 3. picks, finders, tags, notes
create or replace function trending_private.host_picks() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_week date := date_trunc('week', now() at time zone 'America/Chicago')::date; h record; v_song uuid;
begin
  if (select count(*) from trending_private.picks p where p.week = v_week) >= (select count(*) from public.radio_hosts) or not coalesce((select s.enabled from public.radio_host_settings s limit 1), false) then return; end if;
  for h in select r.id, array(select distinct g from (
        select unnest(c.genres) as g from public.radio_host_cast k join public.radio_channels c on c.id = k.channel_id where k.host = r.id
        union select unnest(k.swap_genres) from public.radio_host_cast k where k.swap_host = r.id) x) as genres
      from public.radio_hosts r where not exists (select 1 from trending_private.picks p where p.week = v_week and p.host = r.id) order by r.sort loop
    v_song := null;
    -- From the music this host plays (a host without a channel picks from everything): a song that can be on the radio, not in
    -- the Top 20 and not picked in half a year. Artists take turns, songs someone loved go first, then the least heard.
    select s.id into v_song from public.songs s
    left join (select d.song_id, sum(d.plays) as n from trending_private.song_days d group by d.song_id) pl on pl.song_id = s.id
    where s.hidden_at is null and (h.genres = '{}' or s.genres && h.genres) and public.radio_ready_track(s.id) is not null and not public.radio_held(s.id)
      and not exists (select 1 from trending_private.chart c where c.song_id = s.id and c.rank <= 20)
      and not exists (select 1 from trending_private.picks p where p.song_id = s.id and p.week > v_week - 182)
    order by exists (select 1 from trending_private.picks p join public.songs o on o.id = p.song_id where p.week = v_week and o.owner_id = s.owner_id),
      exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id <> s.owner_id) desc, coalesce(pl.n, 0), md5(s.id::text || v_week::text) limit 1;
    if v_song is not null then insert into trending_private.picks (week, host, song_id) values (v_week, h.id, v_song) on conflict do nothing; end if;
  end loop;
end $$;

-- The first 5 people who loved a song, when that was a day or more before it reached the Top 20. Only once 3 people are needed to chart.
create or replace function trending_private.finders() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  if trending_private.need() < 3 then return; end if;
  with fresh as (
    insert into trending_private.found (song_id) select c.song_id from trending_private.chart c where c.rank <= 20 on conflict do nothing returning song_id
  ), early as (
    select v.song_id, trending_private.person(v.user_id) as person, min(v.at) as at, (array_agg(v.user_id order by v.at))[1] as user_id
    from trending_private.all_votes('-infinity', 'infinity') v join fresh f on f.song_id = v.song_id where v.w > 0 group by 1, 2
  ), line as (
    select e.*, row_number() over (partition by e.song_id order by e.at) as n from early e where not exists (select 1 from trending_private.crew c where c.song_id = e.song_id and c.person = e.person)
  )
  insert into trending_private.finds (song_id, user_id) select l.song_id, l.user_id from line l where l.n <= 5 and l.at < now() - interval '1 day' on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    insert into public.first_finders (user_id, songs, last_at) select f.user_id, count(*), max(f.at) from trending_private.finds f group by f.user_id
    on conflict (user_id) do update set songs = excluded.songs, last_at = excluded.last_at;
  end if;
end $$;

create or replace function trending_private.mark() returns void
language plpgsql volatile security definer set search_path = '' set enable_nestloop = off as $$
declare v_today date := (now() at time zone 'utc')::date;
begin
  delete from trending_private.tags where true;
  insert into trending_private.tags (song_id, tags)
  with v as (
    select distinct on (x.song_id, x.kind, p.person) x.song_id, x.kind, x.w, x.at, p.person from trending_private.all_votes('-infinity', 'infinity') x
    cross join lateral (select trending_private.person(x.user_id) as person) p
    where not exists (select 1 from trending_private.crew c where c.song_id = x.song_id and c.person = p.person) order by x.song_id, x.kind, p.person, x.at desc
  ), split as (
    select v.song_id from v group by v.song_id having least(count(*) filter (where v.kind = 'like'), count(*) filter (where v.kind = 'dislike')) >= 4
      and least(count(*) filter (where v.kind = 'like'), count(*) filter (where v.kind = 'dislike')) >= 0.6 * greatest(count(*) filter (where v.kind = 'like'), count(*) filter (where v.kind = 'dislike'))
  ), loved as (
    select v.song_id, (v.at at time zone 'utc')::date as day from v where v.w > 0 union select d.song_id, d.day from trending_private.song_days d where d.plays > 0
  ), back as (
    -- Loved or heard once, then nothing for a month, and now enough people for the chart.
    select l.song_id from loved l join trending_private.scores s on s.song_id = l.song_id and s.score > 0.0005 and s.crowd >= greatest(2, trending_private.need())
    group by l.song_id having bool_or(l.day < v_today - 44) and not bool_or(l.day between v_today - 44 and v_today - 15)
  )
  select q.song_id, array_agg(q.t order by q.t) from (select b.song_id, 'back' as t from back b union all select s.song_id, 'split' from split s) q group by q.song_id;
end $$;

-- What is shown with a song on any chart: its tags, the host whose pick it is this week, and the other artists on it.
create or replace function trending_private.marks(p_song uuid) returns table (tags text[], host text, crew text[])
language sql stable security definer set search_path = '' as $$
  select coalesce((select t.tags from trending_private.tags t where t.song_id = p_song), '{}'),
    (select min(h.name) from trending_private.picks p join public.radio_hosts h on h.id = p.host where p.song_id = p_song and p.week = date_trunc('week', now() at time zone 'America/Chicago')::date),
    array(select distinct pr.handle::text from public.song_credits c join public.songs s on s.id = c.song_id and s.owner_id <> c.person_id join public.profiles pr on pr.id = c.person_id where c.song_id = p_song order by 1 limit 4);
$$;

-- A note to everyone who made the song that came onto the chart.
create or replace function trending_private.tell() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  -- Still there: its 30 days start when it leaves.
  update trending_private.charted t set at = now() where t.at < now() - interval '1 day' and t.at > now() - interval '30 days' and exists (select 1 from trending_private.chart c where c.song_id = t.song_id);
  with fresh as (
    select c.song_id, w.user_id, row_number() over (partition by w.user_id order by c.rank) as n from trending_private.chart c join trending_private.crew w on w.song_id = c.song_id
    where not exists (select 1 from trending_private.charted t where t.song_id = c.song_id and t.at > now() - interval '30 days')
  ), kept as (
    insert into trending_private.charted (song_id) select distinct f.song_id from fresh f on conflict (song_id) do update set at = now()
  )
  insert into public.notifications (user_id, kind, song_id)
  select f.user_id, 'charted', f.song_id from fresh f
  where f.n = 1 and coalesce((select p.chart_notes from public.push_prefs p where p.user_id = f.user_id), true)
    and not exists (select 1 from public.notifications x where x.user_id = f.user_id and x.kind = 'charted' and x.created_at > now() - interval '20 hours');
end $$;

-- ================================================================ 4. the functions from before, with the new rules in them
drop function if exists public.charts(text, text, int);
drop function if exists public.hot_songs(int, int);
drop function if exists public.chart_next(int);
create or replace function trending_private.all_votes(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(song_id uuid, user_id uuid, kind text, w numeric, at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with raw as (
    select l.song_id, l.user_id, 'like' as kind, 1.0 as w, l.created_at as at from public.song_likes l
    union all select d.song_id, d.user_id, 'dislike', -1.0, d.created_at from public.song_dislikes d
    union all select c.song_id, c.author_id, 'comment', 
        -- 1 for a word or two, 2 for a sentence, 3 for a long one or when someone else answered it. A person's best one counts.
        max(1.0 + (q.len >= 15)::int + (q.len >= 80 or exists (select 1 from public.comments r where r.parent_id = c.id and r.author_id <> c.author_id and r.hidden_at is null))::int), min(c.created_at)
      from public.comments c cross join lateral (select length(regexp_replace(trim(coalesce(c.body, '')), '\s+', ' ', 'g')) as len) q
      where c.song_id is not null and c.hidden_at is null group by c.song_id, c.author_id
    union all select r.target_id, r.user_id, 'reaction', 0.5, min(r.created_at) from public.reactions r where r.target_type = 'song' group by r.target_id, r.user_id
    union all select h.song_id, h.user_id, 'heat', 10.0, h.given_at from public.heat_votes h
    union all select ps.song_id, pl.owner_id, 'playlist', 3.0, min(ps.added_at) from public.playlist_songs ps
      join public.playlists pl on pl.id = ps.playlist_id group by ps.song_id, pl.owner_id
  )
  select * from raw where raw.at >= p_from and raw.at < p_to;
$function$;

create or replace function trending_private.total(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(song_id uuid, s numeric, lovers integer, heard integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET enable_nestloop TO 'off'
AS $function$
  with who as (
    select p.id, coalesce(l.person, p.id) as person, p.created_at from public.profiles p left join trending_private.links l on l.user_id = p.id
  ), v as (
    select distinct on (x.song_id, x.kind, w.person) x.song_id, w.person, x.w, w.created_at > x.at - interval '1 day' as is_new
    from trending_private.all_votes(p_from, p_to) x join who w on w.id = x.user_id
    join public.songs so on so.id = x.song_id and so.hidden_at is null
    where not exists (select 1 from trending_private.crew c where c.song_id = x.song_id and c.person = w.person)
    order by x.song_id, x.kind, w.person, x.at desc
  ), votes as (
    select v.song_id, coalesce(sum(v.w) filter (where not v.is_new), 0) as old, coalesce(sum(v.w * 0.5) filter (where v.is_new), 0) as fresh,
      count(distinct v.person) filter (where v.w > 0) as lovers from v group by v.song_id
  ), days as (
    select d.song_id, sum(d.points + case when d.day > coalesce(st.banked, '2026-01-01') then coalesce(dp.points, 0) else 0 end) as p, sum(d.plays) as plays
    from trending_private.song_days d cross join trending_private.state st left join trending_private.day_points() dp on dp.song_id = d.song_id and dp.day = d.day
    where d.day >= (p_from at time zone 'America/Chicago')::date and (p_to = 'infinity' or d.day < (p_to at time zone 'America/Chicago')::date) group by d.song_id
  )
  select coalesce(v.song_id, d.song_id), coalesce(v.old, 0) + least(coalesce(v.fresh, 0), 5) + greatest(coalesce(v.fresh, 0) - 5, 0) * 0.25 + coalesce(d.p, 0),
    coalesce(v.lovers, 0)::int, greatest(coalesce(d.plays, 0), coalesce(v.lovers, 0))::int
  from votes v full join days d on d.song_id = v.song_id;
$function$;

create or replace function trending_private.reasons()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
 SET enable_nestloop TO 'off'
AS $function$
  with who as (
    select p.id, coalesce(l.person, p.id) as person from public.profiles p left join trending_private.links l on l.user_id = p.id
  ), every as (
    select x.*, w.person from trending_private.all_votes('-infinity', 'infinity') x join who w on w.id = x.user_id
    where x.w > 0 and not exists (select 1 from trending_private.crew c where c.song_id = x.song_id and c.person = w.person)
  ), today as (select (now() at time zone 'utc')::date as d),
  found as (
    select v.song_id, v.kind, count(*)::int as n, sum(v.w * power(0.5, extract(epoch from now() - v.at) / 259200.0)) as p
    from (select distinct on (e.song_id, e.kind, e.person) e.* from every e where e.at > now() - interval '14 days' order by e.song_id, e.kind, e.person, e.at desc) v group by v.song_id, v.kind
    union all
    select n.song_id, 'finish', count(distinct n.listener)::int, 0.5 * count(distinct n.listener) from trending_private.notes n, today t where n.kind = 'finish' and n.day >= t.d - 1 group by n.song_id having count(distinct n.listener) >= 3
    union all
    select b.song_id, 'back', count(*)::int, 0.75 * count(*) from (
      select n.song_id, n.listener from trending_private.notes n, today t where n.kind in ('play', 'finish') and n.day > t.d - 14 group by n.song_id, n.listener having count(distinct n.day) > 1) b
    group by b.song_id having count(*) >= 3
    union all
    select n.song_id, n.kind, count(distinct n.listener)::int, case n.kind when 'follow' then 2.0 else 1.0 end * count(distinct n.listener)
    from trending_private.notes n, today t where n.kind in ('share', 'follow') and n.day > t.d - 14 group by n.song_id, n.kind having count(distinct n.listener) >= 3
    union all
    -- Found again: at least three months old, and nobody had voted for it or played it before these two weeks.
    select so.id, 'again', floor(extract(epoch from now() - so.created_at) / 2629800)::int, 1000 from public.songs so join trending_private.scores c on c.song_id = so.id and c.crowd > 0, today t
    where so.created_at < now() - interval '90 days' and not exists (select 1 from every e where e.song_id = so.id and e.at <= now() - interval '14 days')
      and not exists (select 1 from trending_private.song_days d where d.song_id = so.id and d.plays > 0 and d.day <= t.d - 14)
  ), best as (select distinct on (f.song_id) f.* from found f order by f.song_id, f.p desc, f.kind)
  update trending_private.scores c set why = b.kind, why_n = b.n from best b where b.song_id = c.song_id;
$function$;

create or replace function trending_private.day_points()
 RETURNS TABLE(song_id uuid, day date, points numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with heard as (
    select n.song_id, n.listener, n.day, case when bool_or(n.kind = 'finish') then 0.5 else 0.25 end
      * case when bool_or(n.from_chart) then 0.5 else 1 end * case when bool_or(n.new_account) then 0.5 else 1 end as w
    from trending_private.notes n where n.kind in ('play', 'finish') group by n.song_id, n.listener, n.day
  ), run as (
    select h.*, coalesce(sum(h.w) over (partition by h.song_id, h.listener order by h.day rows between unbounded preceding and 1 preceding), 0) as before from heard h
  ), pts as (
    select r.song_id, r.day, least(r.w, greatest(0, 1.5 - r.before)) as p from run r
    union all
    select n.song_id, n.day, case n.kind when 'follow' then 2.0 when 'deep' then 0.5 else 1.0 end * case when n.new_account then 0.5 else 1 end
    from trending_private.notes n where n.kind in ('share', 'follow', 'deep')
  )
  select p.song_id, p.day, sum(p.p) from pts p group by p.song_id, p.day;
$function$;

create or replace function trending_private.pick(p_kind text, p_key text, p_user uuid)
 RETURNS TABLE(song_id uuid, s numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_need int := trending_private.need(); v_from timestamptz; v_day text := (now() at time zone 'America/Chicago')::date::text;
begin
  if p_kind = 'rising' then
    return query select c.song_id, c.rise from trending_private.scores c where c.rise > 0 and c.crowd >= v_need;
  elsif p_kind = 'genre' then
    return query select c.song_id, c.score from trending_private.scores c join public.songs so on so.id = c.song_id
      join public.radio_channels ch on ch.id = p_key and ch.enabled
      where c.score > 0.0005 and c.crowd >= v_need and case ch.pool when 'human_label' then so.ai_level = 'no_ai' else so.genres && ch.genres end;
  elsif p_kind = 'new_artists' then
    -- Artists whose first song came in the last 60 days, each with the best of their first 3 songs.
    return query select distinct on (f.owner_id) f.id, c.score from (
        select so.id, so.owner_id, row_number() over (partition by so.owner_id order by so.created_at, so.id) as nth, min(so.created_at) over (partition by so.owner_id) as first_at
        from public.songs so where so.hidden_at is null) f
      join trending_private.scores c on c.song_id = f.id and c.score > 0.0005 and c.crowd >= v_need
      where f.nth <= 3 and f.first_at > now() - interval '60 days' order by f.owner_id, c.score desc;
  elsif p_kind = 'gems' then
    -- Loved by few, heard by few: the most love for each listen, never a song already in the top 20.
    return query select t.song_id, t.lovers / (t.heard + 2.0) from trending_private.total('-infinity', 'infinity') t
      where t.s > 0 and t.lovers between least(v_need, 2) and 10 and t.heard <= 30
        and not exists (select 1 from trending_private.chart c where c.song_id = t.song_id and c.rank <= 20);
  elsif p_kind = 'all_time' then
    return query select t.song_id, t.s from trending_private.total('-infinity', 'infinity') t where t.s > 0 and (v_need = 1 or t.lovers >= v_need);
  elsif p_kind = 'month' and p_key ~ '^20\d\d-(0[1-9]|1[0-2])$' then
    v_from := (p_key || '-01')::timestamp at time zone 'America/Chicago';
    return query select t.song_id, t.s from trending_private.total(v_from, ((p_key || '-01')::timestamp + interval '1 month') at time zone 'America/Chicago') t
      where t.s > 0 and (v_need = 1 or t.lovers >= v_need);
  elsif p_kind = 'week' and p_key ~ '^20\d\d-\d\d-\d\d$' then
    return query select d.song_id, 1000.0 - d.rank from trending_private.chart_days d where d.day::text = p_key;
  elsif p_kind = 'following' and p_user is not null then
    -- What the people you follow liked, talked about or kept lately. Never what they played.
    return query select x.song_id, sum(x.p) from (
        select v.song_id, v.user_id, sum(v.w * power(0.5, extract(epoch from now() - v.at) / 259200.0)) as p
        from trending_private.all_votes(now() - interval '14 days', 'infinity') v
        join public.follows f on f.followee_id = v.user_id and f.follower_id = p_user join public.songs so on so.id = v.song_id and so.owner_id <> v.user_id and not exists (select 1 from trending_private.crew c where c.song_id = v.song_id and c.person = trending_private.person(v.user_id))
        group by v.song_id, v.user_id) x group by x.song_id having sum(x.p) > 0;
  elsif p_kind = 'second_look' then
    -- At least a week old and heard by few. Songs someone already loved come first; artists take turns; new order every day.
    return query with love as (
        select t.song_id, t.lovers, t.heard from trending_private.total('-infinity', 'infinity') t
      ), q as (
        select so.id, so.owner_id, coalesce(l.lovers, 0) > 0 as loved, md5(so.id::text || v_day || 'again') as shuffle from public.songs so left join love l on l.song_id = so.id
        where so.hidden_at is null and so.created_at < now() - interval '7 days' and coalesce(l.heard, 0) <= 30
          and not exists (select 1 from trending_private.chart c where c.song_id = so.id) and so.id not in (select n.song_id from public.chart_next(20) n)
      ), t as (
        select q.*, row_number() over (partition by q.owner_id order by q.loved desc, q.shuffle) as turn from q
      )
      select t.id, 1000.0 - row_number() over (order by t.turn, t.loved desc, t.shuffle) from t order by 2 desc limit 12;
  end if;
end $function$;

create or replace function public.note_signal(p_kind text, p_song uuid, p_from_chart boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid(); v_owner uuid; v_person uuid; v_code bytea; v_new boolean;
  v_day date := (now() at time zone 'utc')::date; v_n int;
begin
  if v_uid is null or p_song is null or p_kind not in ('play','finish','share','follow') then return; end if;
  select s.owner_id into v_owner from public.songs s where s.id = p_song and s.hidden_at is null;
  select p.created_at > now() - interval '1 day' into v_new from public.profiles p where p.id = v_uid;
  if v_owner is null or v_new is null then return; end if;
  v_person := trending_private.person(v_uid);
  if exists (select 1 from trending_private.crew c where c.song_id = p_song and c.person = v_person) then return; end if; -- nobody moves their own song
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
  if v_n = 1 and p_kind = 'play' then
    -- A second song by the same artist, today or yesterday, lifts the one this person started with. Once for that song in 14 days.
    insert into trending_private.notes (song_id, listener, kind, day, new_account)
    select f.song_id, f.listener, 'deep', v_day, v_new from (
      select n.song_id, n.listener from public.songs s join trending_private.notes n on n.song_id = s.id and n.kind = 'play' and n.day >= v_day - 1
      where s.owner_id = v_owner and s.id <> p_song and s.hidden_at is null and n.listener = trending_private.code(v_person, s.id) and n.started < now() - interval '1 minute'
      order by n.started limit 1) f
    where not exists (select 1 from trending_private.notes d where d.song_id = f.song_id and d.listener = f.listener and d.kind = 'deep') on conflict do nothing;
  end if;
  if v_n = 1 then
    insert into trending_private.song_days as d (song_id, day, plays, finishes, shares, follows)
    values (p_song, v_day, (p_kind = 'play')::int, (p_kind = 'finish')::int, (p_kind = 'share')::int, (p_kind = 'follow')::int)
    on conflict (song_id, day) do update set plays = d.plays + excluded.plays, finishes = d.finishes + excluded.finishes,
      shares = d.shares + excluded.shares, follows = d.follows + excluded.follows;
  end if;
end $function$;

create or replace function trending_private.after_build()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- The chart itself never waits for these.
  begin perform trending_private.host_picks(); exception when others then raise warning 'trending picks: %', sqlerrm; end;
  begin perform trending_private.finders(); exception when others then raise warning 'trending finders: %', sqlerrm; end;
  begin perform trending_private.mark(); exception when others then raise warning 'trending tags: %', sqlerrm; end;
  begin perform trending_private.reasons(); exception when others then raise warning 'trending reasons: %', sqlerrm; end;
  begin perform trending_private.tell(); exception when others then raise warning 'trending notes: %', sqlerrm; end;
end $function$;

create or replace function trending_private.rebuild()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET enable_nestloop TO 'off'
 SET jit TO 'off'
AS $function$
declare
  st trending_private.state; v_today date := (now() at time zone 'utc')::date;
  v_day date := (now() at time zone 'America/Chicago')::date;
  v_left numeric := 1 - extract(epoch from (now() at time zone 'utc')::time) / 86400.0;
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
    perform trending_private.bank();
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

  delete from trending_private.scores where true;
  insert into trending_private.scores (song_id, artist, score, rise, crowd, fresh_from, play_count, finish_count, parts)
  with who as (
    select p.id, coalesce(l.person, p.id) as person, p.created_at from public.profiles p left join trending_private.links l on l.user_id = p.id
  ), live as (
    select s.id, s.created_at, s.genres, w.person as artist, s.owner_id from public.songs s join who w on w.id = s.owner_id where s.hidden_at is null
  ), air as (
    -- Songs the radio plays more than the usual get less from a like given on the radio, so airtime is no head start.
    select t.song_id, least(1, avg(count(*)) over () / count(*)) as f from public.radio_plays p join public.radio_tracks t on t.id = p.track_id
    where p.kind = 'song' and p.starts_at > now() - interval '14 days' and p.starts_at < now() group by t.song_id
  ), taste as materialized (select * from trending_private.taste()), fan as materialized (select * from trending_private.fans()), ring as materialized (select * from trending_private.circles()),
  tune as (
    -- What one person's vote is worth here: a like counts more from someone who loves that genre, a little more from someone who
    -- finds songs early, and less from someone who likes everything. In a closed circle every vote counts half.
    select p.song_id, p.person, coalesce((select 1.25 from taste t where t.person = p.person and t.genre = any (l.genres) limit 1), 1) * coalesce(f.picky, 1) * coalesce(f.finder, 1) as liked,
      case when r.person is null then 1 else 0.5 end as ring
    from (select distinct x.song_id, w.person from trending_private.votes() x join who w on w.id = x.user_id) p join live l on l.id = p.song_id
      left join fan f on f.person = p.person left join ring r on r.person = p.person and r.artist = l.artist
  ), v as (
    -- One vote of each kind for each person, none on their own song.
    select distinct on (x.song_id, x.kind, w.person) x.song_id, x.kind, extensions.hmac(convert_to(w.person::text || ':' || x.song_id::text, 'UTF8'), st.secret, 'sha256') as who, -- the same as code()
      x.w * case when x.kind like 'radio %' then coalesce(a.f, 1) else 1 end
        * case when x.w > 0 then tu.ring * case when x.kind like '%like' or x.kind like '%reaction' then tu.liked else 1 end else 1 end as w, x.at,
      w.created_at > x.at - interval '1 day' as is_new
    from trending_private.votes() x join who w on w.id = x.user_id join live l on l.id = x.song_id join tune tu on tu.song_id = x.song_id and tu.person = w.person left join air a on a.song_id = x.song_id
    where not exists (select 1 from trending_private.crew c where c.song_id = x.song_id and c.person = w.person)
    order by x.song_id, x.kind, w.person, x.at desc
  ), heard as (
    -- One person's listening: a play a day 0.25 (0.5 when heard to the end), 0.25 more for coming back another day, 1.5 at most.
    select n.song_id, n.listener, bool_or(n.new_account) as is_new, bool_or(n.kind = 'finish') as finished, max(n.day) as last_day,
      count(distinct n.day) as days
    from trending_private.notes n where n.kind in ('play', 'finish') and n.day > v_today - 14 group by n.song_id, n.listener
  ), heard_days as (
    select n.song_id, n.listener, n.day,
      case when bool_or(n.kind = 'finish') then 0.5 else 0.25 end * case when bool_or(n.from_chart) then 0.5 else 1 end as w,
      case when bool_or(n.new_account) then 0.5 else 1 end as half
    from trending_private.notes n where n.kind in ('play', 'finish') and n.day > v_today - 14 group by n.song_id, n.listener, n.day
  ), steady as (
    -- Loved on 7 or more of the last 14 days by 3 or more people: fades slower, down to half in 5 days instead of 3.
    select q.song_id, 1 + 0.667 * least(1, (count(distinct q.d) - 6) / 6.0) as slow from (
      select v.song_id, v.who, (v.at at time zone 'utc')::date as d from v where v.w > 0
      union select n.song_id, n.listener, n.day from trending_private.notes n where n.kind in ('play', 'finish') and n.day > v_today - 14) q
    group by q.song_id having count(distinct q.d) >= 7 and count(distinct q.who) >= 3
  ), tired as (
    -- More than two weeks at number 1 in the last 45 days: 2% off for each further day, 40% at most.
    select d.song_id, greatest(0.6, 1 - 0.02 * greatest(0, count(*) - 14)) as f from trending_private.chart_days d where d.rank = 1 and d.day > v_day - 45 group by d.song_id
  ), pts as (
    select replace(v.kind, 'radio ', '') as k, v.song_id, v.who, v.is_new, v.w as raw, v.at, (v.at at time zone 'utc')::date >= v_today - 1 as recent,
      v.w * power(0.5, extract(epoch from now() - v.at) / (259200.0 * coalesce(sd.slow, 1))) * case when v.is_new then 0.5 else 1 end as p,
      -- What it got in the last 24 hours, for Rising. Notes only know their day, so yesterday's count for the part of it that still falls in.
      case when v.at > now() - interval '24 hours' then v.w * case when v.is_new then 0.5 else 1 end else 0 end as d1
    from v left join steady sd on sd.song_id = v.song_id
    union all
    select 'play', h.song_id, h.listener, h.is_new, null, null, false,
      least(1.5, sum(d.w * power(0.5, (v_today - d.day) / (3.0 * coalesce(sd.slow, 1)))) + case when h.days > 1 then 0.25 * power(0.5, (v_today - h.last_day) / (3.0 * coalesce(max(sd.slow), 1))) else 0 end)
        * case when h.is_new then 0.5 else 1 end, 0
    from heard h join heard_days d on d.song_id = h.song_id and d.listener = h.listener left join steady sd on sd.song_id = h.song_id
    group by h.song_id, h.listener, h.is_new, h.days, h.last_day
    union all
    select 'play', d.song_id, d.listener, false, d.w, d.day::timestamp at time zone 'utc', d.day >= v_today - 1, 0,
      d.w * d.half * case d.day when v_today then 1 when v_today - 1 then v_left else 0 end from heard_days d
    union all
    select n.kind, n.song_id, n.listener, n.new_account, case n.kind when 'follow' then 2.0 when 'deep' then 0.5 else 1.0 end, n.day::timestamp at time zone 'utc', n.day >= v_today - 1,
      case n.kind when 'follow' then 2.0 when 'deep' then 0.5 else 1.0 end * power(0.5, (v_today - n.day) / (3.0 * coalesce(sd.slow, 1))) * case when n.new_account then 0.5 else 1 end,
      case n.kind when 'follow' then 2.0 when 'deep' then 0.5 else 1.0 end * case when n.new_account then 0.5 else 1 end * case n.day when v_today then 1 when v_today - 1 then v_left else 0 end
    from trending_private.notes n left join steady sd on sd.song_id = n.song_id where n.kind in ('share', 'follow', 'deep') and n.day > v_today - 14
  ), song as (
    select l.id, l.artist, l.created_at, l.genres,
      -- Votes from accounts made that same day: past 5 points together, each further point counts a quarter.
      coalesce(sum(x.p) filter (where not x.is_new), 0) + (select least(n, 5) + greatest(n - 5, 0) * 0.25 from (select coalesce(sum(x.p) filter (where x.is_new), 0) as n) q) as base,
      coalesce(sum(x.raw) filter (where x.recent and x.raw > 0), 0) as lately,
      coalesce(sum(x.raw) filter (where not x.recent and x.raw > 0), 0)
        / greatest(1, least(6, extract(epoch from now() - l.created_at) / 172800.0 - 1)) as usual,
      coalesce(sum(x.d1), 0) as day1,
      greatest(0, coalesce(sum(x.raw) filter (where x.raw > 0), 0) - coalesce(sum(x.d1) filter (where x.d1 > 0), 0))
        / greatest(1, least(13, extract(epoch from now() - l.created_at) / 86400.0 - 1)) as a_day,
      count(distinct x.who) filter (where x.recent and x.raw > 0) as people,
      count(distinct x.who) filter (where x.raw > 0) as crowd,
      -- A song's fresh start: its first love in 14 days, or its upload while nobody has found it. A song that sat
      -- unheard for a year starts exactly like one from today; the upload date takes nothing off anywhere.
      coalesce(min(x.at) filter (where x.raw > 0), l.created_at) as fresh_from,
      coalesce(max(f.n), 0) as followers
    from live l left join pts x on x.song_id = l.id
    left join (select fo.followee_id, count(*) as n from public.follows fo group by fo.followee_id) f on f.followee_id = l.owner_id
    group by l.id, l.artist, l.created_at, l.genres
  ), bits as (
    select b.song_id, jsonb_object_agg(b.k, b.p) as parts from (select x.song_id, x.k, round(sum(x.p)::numeric, 3) as p from pts x group by x.song_id, x.k having abs(sum(x.p)) > 0.0005) b group by b.song_id
  ), genre as (
    -- Songs compete with their own genre's usual numbers, once 10 songs of a genre have points: up to half more or a third less.
    select g.genre, greatest(0.667, least(1.5, sqrt((select avg(b.base) from song b where b.base > 0) / avg(s.base)))) as f
    from song s cross join lateral unnest(s.genres) as g(genre) where s.base > 0 group by g.genre having count(*) >= 10
  ), song_genre as (
    select s.id, avg(g.f) as f from song s cross join lateral unnest(s.genres) as x(genre) join genre g on g.genre = x.genre group by s.id
  ), lift as (
    select s.id, 0.5 * greatest(0, 1 - s.followers / 100.0) as small, -- small artists: up to half more, gone at 100 followers
      case when s.people >= 3 and s.lately >= 2 * greatest(s.usual, 1) then least(0.5, 0.25 * (s.lately / greatest(s.usual, 1) - 1)) else 0 end as growing, -- growing faster than usual
      coalesce(t.f, 1) as tired, case when s.base >= 0 and exists (select 1 from trending_private.picks p where p.song_id = s.id and p.week = date_trunc('week', v_day)::date) then 1 else 0 end as host,
      -- A fresh start is worth half a like, gone after 48 hours.
      case when s.base >= 0 then st.fresh * greatest(0, 1 - extract(epoch from now() - s.fresh_from) / 172800.0) else 0 end as fresh
    from song s left join tired t on t.song_id = s.id
  ), scored as (
    select s.id, s.artist, s.fresh_from, s.crowd,
      -- Rising: how far the last 24 hours are above the song's own usual day.
      (s.day1 - s.a_day) / sqrt(1 + s.a_day) as rise,
      s.base
        * case when s.base > 0 then
            (1 + lf.small) * (1 + lf.growing) * coalesce(sg.f, 1) * lf.tired
          else 1 end
        + lf.fresh + lf.host as score, -- a host's pick of the week is worth one like
      coalesce(b.parts, '{}') || jsonb_strip_nulls(jsonb_build_object('new', nullif(round(lf.fresh::numeric, 3), 0), 'host', nullif(lf.host, 0),
        'x_small', nullif(round(lf.small::numeric, 2), 0), 'x_growing', nullif(round(lf.growing::numeric, 2), 0), 'x_tired', nullif(round(1 - lf.tired::numeric, 2), 0))) as parts
    from song s join lift lf on lf.id = s.id left join song_genre sg on sg.id = s.id left join bits b on b.song_id = s.id
  )
  select z.id, z.artist, round(z.score::numeric, 3), round(z.rise::numeric, 3), z.crowd, z.fresh_from, coalesce(h.n, 0), coalesce(h.done, 0), z.parts
  from scored z left join (select he.song_id, count(*) as n, count(*) filter (where he.finished) as done from heard he group by he.song_id) h on h.song_id = z.id
  where z.score > 0.0005 or z.rise > 0;

  delete from trending_private.chart where true;
  insert into trending_private.chart (rank, song_id, score, play_count, finish_count)
  with own as (
    select z.song_id, row_number() over (partition by c.person order by z.score desc, z.fresh_from desc, z.song_id) as n from trending_private.scores z
    join trending_private.crew c on c.song_id = z.song_id where z.score > 0.0005 and z.crowd >= trending_private.need()
  ), mine as (
    -- An artist's own songs, best first: 2 in the top 20, 10 in the top 100. A collab takes a place from each of its artists.
    -- Near ties swap places from day to day: the order looks at the score give or take 1.5%, by a number that is new every day.
    select z.*, z.score * (0.985 + 0.03 * ('x' || left(md5(z.song_id::text || v_day::text), 6))::bit(24)::int / 16777215.0) as by,
      (select max(o.n) from own o where o.song_id = z.song_id) as nth from trending_private.scores z
    -- 3 different people before a song can chart, once 10 people use the site. Until then one is enough.
    where z.score > 0.0005 and z.crowd >= trending_private.need()
  ), top as (
    select m.*, m.nth <= 2 and row_number() over (partition by m.nth <= 2 order by m.by desc, m.fresh_from desc, m.song_id) <= 20 as first20 from mine m
  ), placed as (
    -- With too few artists to fill the chart, the songs over the limit follow after everyone else's.
    select t.*, row_number() over (order by case when t.first20 then 0 when t.nth <= 10 then 1 else 2 end, t.by desc, t.fresh_from desc, t.song_id) as rank from top t
  )
  select p.rank, p.song_id, p.score, p.play_count, p.finish_count from placed p
  where p.rank <= 100;

  perform trending_private.after_build();
  update trending_private.state set built_at = now(), built_day = v_day, again_at = now() + greatest(interval '20 seconds', 30 * (clock_timestamp() - now())) where true;
end $function$;

create or replace function public.charts(p_kind text, p_key text DEFAULT ''::text, p_limit integer DEFAULT 100)
 RETURNS TABLE(song_id uuid, ranked boolean, score numeric, like_count integer, dislike_count integer, comment_count integer, heat_count integer, play_count integer, why text, why_n integer, tags text[], host text, crew text[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid(); v_key text := coalesce(p_key, ''); v_lim int := greatest(1, least(coalesce(p_limit, 100), 100));
  v_kept boolean := p_kind in ('all_time', 'month', 'gems', 'second_look'); v_day text := (now() at time zone 'America/Chicago')::date::text;
begin
  if p_kind is null or p_kind not in ('rising','genre','new_artists','gems','all_time','month','week','following','second_look') then return; end if;
  if p_kind <> 'month' and p_kind <> 'genre' and p_kind <> 'week' then v_key := ''; end if;
  -- Only months ONUS has seen, so nobody can fill the shelves with made-up ones.
  if p_kind = 'month' and not coalesce(v_key between (select to_char(min(so.created_at) at time zone 'America/Chicago', 'YYYY-MM') from public.songs so) and left(v_day, 7), false) then return; end if;
  perform 1 from public.hot_songs(1); -- makes the scores again when they are old
  if v_kept and not exists (select 1 from trending_private.shelves h where h.kind = p_kind and h.key = v_key and h.built_at > now() - interval '10 minutes')
    and pg_try_advisory_xact_lock(hashtext('onus shelf ' || p_kind || v_key)) then
    delete from trending_private.shelf_songs h where h.kind = p_kind and h.key = v_key;
    insert into trending_private.shelf_songs (kind, key, song_id, s) select p_kind, v_key, k.song_id, k.s from trending_private.pick(p_kind, v_key, null) k order by k.s desc limit 400;
    insert into trending_private.shelves values (p_kind, v_key, now()) on conflict (kind, key) do update set built_at = now();
  end if;
  return query
  with got as (
    select h.song_id as id, h.s from trending_private.shelf_songs h where v_kept and h.kind = p_kind and h.key = v_key
    union all select k.song_id, k.s from trending_private.pick(case when v_kept then '' else p_kind end, v_key, v_uid) k
  ), own as (
    select g.id, row_number() over (partition by c.person order by g.s desc, so.created_at desc, so.id) as n
    from got g join public.songs so on so.id = g.id and so.hidden_at is null join trending_private.crew c on c.song_id = g.id
  ), mine as (
    select g.id, g.s, so.created_at, max(o.n) as nth
    from got g join public.songs so on so.id = g.id and so.hidden_at is null join own o on o.id = g.id group by g.id, g.s, so.created_at
  ), top as (
    select m.*, m.nth <= 2 and row_number() over (partition by m.nth <= 2 order by m.s desc, m.created_at desc, m.id) <= 20 as first20 from mine m
  ), placed as (
    -- The same limit as the Top 100: an artist's 2 best in the first 20 and 10 in 100. A past week and Second look keep their order.
    select t.id, t.s, row_number() over (order by case when p_kind in ('week', 'second_look') or t.first20 then 0 when t.nth <= 10 then 1 else 2 end, t.s desc, t.created_at desc, t.id) as n from top t
  ), more as (
    -- What fills a short list: for a channel its hardly heard songs, for new artists the ones nobody found yet, for Following the newest from people you follow.
    select so.id, row_number() over (partition by so.owner_id
        order by case when p_kind = 'genre' then coalesce(pl.n, 0) else 0 end, case when p_kind = 'genre' then md5(so.id::text || v_day) end, so.created_at desc) as n
    from public.songs so left join (select d.song_id, sum(d.plays) as n from trending_private.song_days d group by d.song_id) pl on pl.song_id = so.id
    where p_kind in ('genre', 'new_artists', 'following') and so.hidden_at is null and not exists (select 1 from placed p where p.id = so.id)
      and case p_kind
        when 'genre' then exists (select 1 from public.radio_channels ch where ch.id = v_key and ch.enabled and case ch.pool when 'human_label' then so.ai_level = 'no_ai' else so.genres && ch.genres end)
        when 'new_artists' then not exists (select 1 from public.songs e where e.owner_id = so.owner_id and e.hidden_at is null and (e.created_at, e.id) < (so.created_at, so.id))
          and so.created_at > now() - interval '60 days' and not exists (select 1 from placed p join public.songs e on e.id = p.id where e.owner_id = so.owner_id)
        else v_uid is not null and exists (select 1 from public.follows f where f.follower_id = v_uid and f.followee_id = so.owner_id) end
  ), rows as (
    select p.id, p_kind <> 'second_look' as is_ranked, case when p_kind in ('genre', 'all_time', 'month', 'rising', 'following', 'new_artists') then round(p.s, 3) end as s, p.n from placed p
    union all select m.id, false, null, m.n + 1000000 from more m
  )
  select r.id, r.is_ranked, r.s, st.like_count, st.dislike_count, st.comment_count, st.heat_count, coalesce(c.play_count, 0), c.why, c.why_n, m.tags, m.host, m.crew
  from rows r join public.song_conversation_stats st on st.song_id = r.id left join trending_private.scores c on c.song_id = r.id cross join lateral trending_private.marks(r.id) m
  order by r.n, md5(r.id::text || v_day) limit v_lim;
end $function$;

create or replace function public.hot_songs(p_limit integer DEFAULT 20, p_days integer DEFAULT 14)
 RETURNS TABLE(song_id uuid, score numeric, like_count integer, dislike_count integer, comment_count integer, heat_count integer, play_count integer, finish_count integer, was integer, why text, why_n integer, tags text[], host text, crew text[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_day date := (now() at time zone 'America/Chicago')::date - 1; v_kept boolean;
begin
  if coalesce((select st.again_at <= now() from trending_private.state st), true)
    and pg_try_advisory_xact_lock(hashtext('onus trending')) then
    begin
      perform trending_private.rebuild();
    exception when others then
      raise warning 'trending rebuild: %', sqlerrm; -- the last good chart stays up
    end;
  end if;
  v_kept := exists (select 1 from trending_private.chart_days d where d.day = v_day);
  return query
    select c.song_id, c.score, st.like_count, st.dislike_count, st.comment_count, st.heat_count, c.play_count, c.finish_count,
      case when v_kept then coalesce(y.rank, 0)::int end, z.why, z.why_n, m.tags, m.host, m.crew
    from trending_private.chart c
    join public.songs s on s.id = c.song_id and s.hidden_at is null
    join public.song_conversation_stats st on st.song_id = c.song_id
    left join trending_private.scores z on z.song_id = c.song_id
    cross join lateral trending_private.marks(c.song_id) m
    left join trending_private.chart_days y on y.day = v_day and y.song_id = c.song_id
    order by c.rank limit greatest(1, least(coalesce(p_limit, 20), 100));
end $function$;

create or replace function public.chart_next(p_limit integer DEFAULT 20)
 RETURNS TABLE(song_id uuid, host text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET enable_nestloop TO 'off'
AS $function$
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
  -- This week's picks of the radio hosts come first, unless they rank already.
  select l.id, p.host from lined l left join (select x.song_id, min(h.name) as host from trending_private.picks x join public.radio_hosts h on h.id = x.host
    where x.week = date_trunc('week', now() at time zone 'America/Chicago')::date group by x.song_id) p on p.song_id = l.id
  order by p.host is null, l.started desc, l.line, l.is_new limit greatest(0, least(coalesce(p_limit, 20), 100));
$function$;

create or replace function public.admin_trending_guard()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v json;
begin
  perform public.admin_need('analytics');
  with who as (select p.id, p.handle::text as handle, p.created_at, trending_private.person(p.id) as person from public.profiles p),
  x as (
    select t.*, w.handle, w.person, w.created_at > t.at - interval '1 day' as is_new, s.title, o.handle as artist, o.id as owner_id, o.person as artist_person,
      exists (select 1 from trending_private.crew c where c.song_id = t.song_id and c.person = w.person) as own,
      row_number() over (partition by t.song_id, t.kind, w.person order by t.at desc) as nth
    from trending_private.votes() t join who w on w.id = t.user_id join public.songs s on s.id = t.song_id join who o on o.id = s.owner_id
    where t.kind not like 'radio %'
  )
  select json_build_object(
    'linked', (select coalesce(json_agg(q.h), '[]') from (select json_agg(w.handle order by w.handle) as h from who w group by w.person having count(*) > 1) q),
    'left_out', (select coalesce(json_agg(q order by q.at desc), '[]') from (
      select x.song_id, x.title, x.artist, x.handle, x.kind, x.at, case when x.own then 'artist' else 'twice' end as reason
      from x where x.user_id <> x.owner_id and (x.own or x.nth > 1) order by x.at desc limit 100) q),
    'bursts', (select coalesce(json_agg(q), '[]') from (
      select x.song_id, x.title, x.artist, count(distinct x.person)::int as accounts from x where x.is_new and not x.own
      group by 1, 2, 3 having sum(x.w) * 0.5 > 5 limit 50) q),
    -- Counted for less, never left out.
    'less', (select coalesce(json_agg(q), '[]') from (
      select w.handle, null::text as artist, 'many' as reason, round(f.picky, 2) as worth from trending_private.fans() f join who w on w.id = f.person where f.picky < 1
      union all select w.handle, a.handle, 'circle', 0.5 from trending_private.circles() r join who w on w.id = r.person join who a on a.id = r.artist order by 3, 1 limit 100) q)
  ) into v;
  return v;
end $function$;

revoke all on function public.charts(text, text, int), public.hot_songs(int, int), public.chart_next(int) from public;
grant execute on function public.charts(text, text, int), public.hot_songs(int, int), public.chart_next(int) to anon, authenticated, service_role;

-- ================================================================ 5. what people see
-- For a song's own page. Nothing in it says how the song is doing.
create or replace function public.song_marks(p_song uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('tags', m.tags, 'host', m.host) from trending_private.marks(p_song) m where exists (select 1 from public.songs s where s.id = p_song and s.hidden_at is null);
$$;
revoke all on function public.song_marks(uuid) from public;
grant execute on function public.song_marks(uuid) to anon, authenticated, service_role;

-- An artist's own songs on trending: place now and yesterday, best place, places by day, and what brings the points, in
-- shares of the whole rounded to 5%, so nobody's listening can be read from it.
create or replace function public.my_chart() returns json
language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := (now() at time zone 'America/Chicago')::date; v json;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  perform 1 from public.hot_songs(1); -- the chart as it is now
  select json_build_object('need', trending_private.need(), 'songs', coalesce(json_agg(q order by q.rank nulls last, q.score desc, q.id), '[]')) into v from (
    select s.id, s.title, s.cover_url, c.rank, coalesce(y.rank, 0) as was, round(z.score, 1) as score, z.score > 0.0005 and z.crowd < trending_private.need() as waits, m.tags, m.host, m.crew,
      least((select min(d.rank) from trending_private.chart_days d where d.song_id = s.id), c.rank) as best, (select count(*)::int from trending_private.chart_days d where d.song_id = s.id) as days_on,
      (select coalesce(json_agg(json_build_object('d', d.day, 'rank', d.rank) order by d.day), '[]') from trending_private.chart_days d where d.song_id = s.id and d.day > v_day - 31) as by_day,
      (select coalesce(json_agg(json_build_object('k', e.key, 'share', e.share) order by e.share desc, e.key), '[]') from (
        select p.key, (round(100 * p.value::numeric / nullif(sum(greatest(p.value::numeric, 0)) over (), 0) / 5) * 5)::int as share from jsonb_each_text(z.parts) p where p.key not like 'x\_%') e where e.share <> 0) as parts,
      array(select substr(k, 3) from jsonb_object_keys(z.parts) k where k like 'x\_%' order by 1) as lifts
    from trending_private.crew w join public.songs s on s.id = w.song_id and s.hidden_at is null join trending_private.scores z on z.song_id = s.id cross join lateral trending_private.marks(s.id) m
    left join trending_private.chart c on c.song_id = s.id left join trending_private.chart_days y on y.song_id = s.id and y.day = v_day - 1
    where w.user_id = v_uid order by c.rank nulls last, z.score desc limit 20) q;
  return v;
end $$;
revoke all on function public.my_chart() from public, anon;
grant execute on function public.my_chart() to authenticated;

-- The badge. The rest of the view stays as it is.
do $$
declare v_def text;
begin
  v_def := rtrim(pg_get_viewdef('public.profile_badges'::regclass, true), ';' || chr(10) || ' ');
  if position('first_finders' in v_def) = 0 then
    execute 'create or replace view public.profile_badges with (security_invoker = true) as ' || v_def ||
      ' union all select ff.user_id, ''first_finder'', ''First to find it'', null::uuid, null::text, ff.songs, null::uuid, ff.last_at from public.first_finders ff';
  end if;
end $$;

revoke all on all tables in schema trending_private from public, anon, authenticated;
revoke all on all functions in schema trending_private from public, anon, authenticated;
update trending_private.state set again_at = null where true;
