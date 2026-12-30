-- Puts trending back as it was before 20261230150000_onus_trending_nuance.sql (part 4). The website and app from before part 4 have to be back first.
-- The function texts are the ones the database held before it.
begin;
do $$
declare v_def text := pg_get_viewdef('public.profile_badges'::regclass, true); v_at int;
begin
  v_at := position('first_finder' in v_def);
  if v_at > 0 then
    v_def := left(v_def, v_at);
    -- Up to the last UNION ALL in front of it.
    v_def := left(v_def, length(v_def) - position(reverse('UNION ALL') in reverse(v_def)) - length('UNION ALL') + 1);
    execute 'create or replace view public.profile_badges with (security_invoker = true) as ' || v_def;
  end if;
end $$;
drop function if exists public.my_chart();
drop function if exists public.song_marks(uuid);
drop function if exists public.charts(text, text, int);
drop function if exists public.hot_songs(int, int);
drop function if exists public.chart_next(int);
delete from trending_private.notes where kind = 'deep';
alter table trending_private.notes drop constraint if exists notes_kind_check;
alter table trending_private.notes add constraint notes_kind_check check (kind in ('play','finish','share','follow'));

create or replace function trending_private.all_votes(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(song_id uuid, user_id uuid, kind text, w numeric, at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with raw as (
    select l.song_id, l.user_id, 'like' as kind, 1.0 as w, l.created_at as at from public.song_likes l
    union all select d.song_id, d.user_id, 'dislike', -1.0, d.created_at from public.song_dislikes d
    union all select c.song_id, c.author_id, 'comment', 2.0, min(c.created_at) from public.comments c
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
    join public.songs so on so.id = x.song_id and so.hidden_at is null join who a on a.id = so.owner_id and a.person <> w.person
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
    join public.songs so on so.id = x.song_id join who a on a.id = so.owner_id and a.person <> w.person where x.w > 0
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
    select n.song_id, n.day, case n.kind when 'follow' then 2.0 else 1.0 end * case when n.new_account then 0.5 else 1 end
    from trending_private.notes n where n.kind in ('share', 'follow')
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
        join public.follows f on f.followee_id = v.user_id and f.follower_id = p_user join public.songs so on so.id = v.song_id and so.owner_id <> v.user_id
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
end $function$;

create or replace function trending_private.after_build()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- The chart itself never waits for these.
  begin perform trending_private.reasons(); exception when others then raise warning 'trending reasons: %', sqlerrm; end;
  begin perform trending_private.tell(); exception when others then raise warning 'trending notes: %', sqlerrm; end;
end $function$;

create or replace function trending_private.tell()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Still there: its 30 days start when it leaves.
  update trending_private.charted t set at = now() where t.at < now() - interval '1 day' and t.at > now() - interval '30 days' and exists (select 1 from trending_private.chart c where c.song_id = t.song_id);
  with fresh as (
    select c.song_id, so.owner_id, row_number() over (partition by so.owner_id order by c.rank) as n from trending_private.chart c join public.songs so on so.id = c.song_id
    where not exists (select 1 from trending_private.charted t where t.song_id = c.song_id and t.at > now() - interval '30 days')
  ), kept as (
    insert into trending_private.charted (song_id) select f.song_id from fresh f on conflict (song_id) do update set at = now()
  )
  insert into public.notifications (user_id, kind, song_id)
  select f.owner_id, 'charted', f.song_id from fresh f
  where f.n = 1 and coalesce((select p.chart_notes from public.push_prefs p where p.user_id = f.owner_id), true)
    and not exists (select 1 from public.notifications x where x.user_id = f.owner_id and x.kind = 'charted' and x.created_at > now() - interval '20 hours');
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
  insert into trending_private.scores (song_id, artist, score, rise, crowd, fresh_from, play_count, finish_count)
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
      case when bool_or(n.kind = 'finish') then 0.5 else 0.25 end * case when bool_or(n.from_chart) then 0.5 else 1 end as w,
      case when bool_or(n.new_account) then 0.5 else 1 end as half
    from trending_private.notes n where n.kind in ('play', 'finish') and n.day > v_today - 14 group by n.song_id, n.listener, n.day
  ), pts as (
    select v.song_id, v.who, v.is_new, v.w as raw, v.at, (v.at at time zone 'utc')::date >= v_today - 1 as recent,
      v.w * power(0.5, extract(epoch from now() - v.at) / 259200.0) * case when v.is_new then 0.5 else 1 end as p,
      -- What it got in the last 24 hours, for Rising. Notes only know their day, so yesterday's count for the part of it that still falls in.
      case when v.at > now() - interval '24 hours' then v.w * case when v.is_new then 0.5 else 1 end else 0 end as d1
    from v
    union all
    select h.song_id, h.listener, h.is_new, null, null, false,
      least(1.5, sum(d.w * power(0.5, (v_today - d.day) / 3.0)) + case when h.days > 1 then 0.25 * power(0.5, (v_today - h.last_day) / 3.0) else 0 end)
        * case when h.is_new then 0.5 else 1 end, 0
    from heard h join heard_days d on d.song_id = h.song_id and d.listener = h.listener
    group by h.song_id, h.listener, h.is_new, h.days, h.last_day
    union all
    select d.song_id, d.listener, false, d.w, d.day::timestamp at time zone 'utc', d.day >= v_today - 1, 0,
      d.w * d.half * case d.day when v_today then 1 when v_today - 1 then v_left else 0 end from heard_days d
    union all
    select n.song_id, n.listener, n.new_account, case n.kind when 'follow' then 2.0 else 1.0 end, n.day::timestamp at time zone 'utc', n.day >= v_today - 1,
      case n.kind when 'follow' then 2.0 else 1.0 end * power(0.5, (v_today - n.day) / 3.0) * case when n.new_account then 0.5 else 1 end,
      case n.kind when 'follow' then 2.0 else 1.0 end * case when n.new_account then 0.5 else 1 end * case n.day when v_today then 1 when v_today - 1 then v_left else 0 end
    from trending_private.notes n where n.kind in ('share', 'follow') and n.day > v_today - 14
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
  ), genre as (
    -- Songs compete with their own genre's usual numbers, once 10 songs of a genre have points: up to half more or a third less.
    select g.genre, greatest(0.667, least(1.5, sqrt((select avg(b.base) from song b where b.base > 0) / avg(s.base)))) as f
    from song s cross join lateral unnest(s.genres) as g(genre) where s.base > 0 group by g.genre having count(*) >= 10
  ), song_genre as (
    select s.id, avg(g.f) as f from song s cross join lateral unnest(s.genres) as x(genre) join genre g on g.genre = x.genre group by s.id
  ), scored as (
    select s.id, s.artist, s.fresh_from, s.crowd,
      -- Rising: how far the last 24 hours are above the song's own usual day.
      (s.day1 - s.a_day) / sqrt(1 + s.a_day) as rise,
      s.base
        * case when s.base > 0 then
            (1 + 0.5 * greatest(0, 1 - s.followers / 100.0)) -- small artists: up to half more, gone at 100 followers
            * (1 + case when s.people >= 3 and s.lately >= 2 * greatest(s.usual, 1) then least(0.5, 0.25 * (s.lately / greatest(s.usual, 1) - 1)) else 0 end) -- growing faster than usual
            * coalesce(sg.f, 1)
          else 1 end
        -- A fresh start is worth half a like, gone after 48 hours.
        + case when s.base >= 0 then st.fresh * greatest(0, 1 - extract(epoch from now() - s.fresh_from) / 172800.0) else 0 end as score
    from song s left join song_genre sg on sg.id = s.id
  )
  select z.id, z.artist, round(z.score::numeric, 3), round(z.rise::numeric, 3), z.crowd, z.fresh_from, coalesce(h.n, 0), coalesce(h.done, 0)
  from scored z left join (select he.song_id, count(*) as n, count(*) filter (where he.finished) as done from heard he group by he.song_id) h on h.song_id = z.id
  where z.score > 0.0005 or z.rise > 0;

  delete from trending_private.chart where true;
  insert into trending_private.chart (rank, song_id, score, play_count, finish_count)
  with mine as (
    -- An artist's own songs, best first: 2 in the top 20, 10 in the top 100.
    select z.*, row_number() over (partition by z.artist order by z.score desc, z.fresh_from desc, z.song_id) as nth from trending_private.scores z
    -- 3 different people before a song can chart, once 10 people use the site. Until then one is enough.
    where z.score > 0.0005 and z.crowd >= trending_private.need()
  ), top as (
    select m.*, m.nth <= 2 and row_number() over (partition by m.nth <= 2 order by m.score desc, m.fresh_from desc, m.song_id) <= 20 as first20 from mine m
  ), placed as (
    -- With too few artists to fill the chart, the songs over the limit follow after everyone else's.
    select t.*, row_number() over (order by case when t.first20 then 0 when t.nth <= 10 then 1 else 2 end, t.score desc, t.fresh_from desc, t.song_id) as rank from top t
  )
  select p.rank, p.song_id, p.score, p.play_count, p.finish_count from placed p
  where p.rank <= 100;

  perform trending_private.after_build();
  update trending_private.state set built_at = now(), built_day = v_day, again_at = now() + greatest(interval '20 seconds', 30 * (clock_timestamp() - now())) where true;
end $function$;

create or replace function public.charts(p_kind text, p_key text DEFAULT ''::text, p_limit integer DEFAULT 100)
 RETURNS TABLE(song_id uuid, ranked boolean, score numeric, like_count integer, dislike_count integer, comment_count integer, heat_count integer, play_count integer, why text, why_n integer)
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
  ), mine as (
    select g.id, g.s, so.created_at, row_number() over (partition by coalesce(l.person, so.owner_id) order by g.s desc, so.created_at desc, so.id) as nth
    from got g join public.songs so on so.id = g.id and so.hidden_at is null left join trending_private.links l on l.user_id = so.owner_id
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
  select r.id, r.is_ranked, r.s, st.like_count, st.dislike_count, st.comment_count, st.heat_count, coalesce(c.play_count, 0), c.why, c.why_n
  from rows r join public.song_conversation_stats st on st.song_id = r.id left join trending_private.scores c on c.song_id = r.id
  order by r.n, md5(r.id::text || v_day) limit v_lim;
end $function$;

create or replace function public.hot_songs(p_limit integer DEFAULT 20, p_days integer DEFAULT 14)
 RETURNS TABLE(song_id uuid, score numeric, like_count integer, dislike_count integer, comment_count integer, heat_count integer, play_count integer, finish_count integer, was integer, why text, why_n integer)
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
      case when v_kept then coalesce(y.rank, 0)::int end, z.why, z.why_n
    from trending_private.chart c
    join public.songs s on s.id = c.song_id and s.hidden_at is null
    join public.song_conversation_stats st on st.song_id = c.song_id
    left join trending_private.scores z on z.song_id = c.song_id
    left join trending_private.chart_days y on y.day = v_day and y.song_id = c.song_id
    order by c.rank limit greatest(1, least(coalesce(p_limit, 20), 100));
end $function$;

create or replace function public.chart_next(p_limit integer DEFAULT 20)
 RETURNS TABLE(song_id uuid)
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
  select l.id from lined l order by l.started desc, l.line, l.is_new limit greatest(0, least(coalesce(p_limit, 20), 100));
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
end $function$;

drop function if exists trending_private.taste(), trending_private.fans(), trending_private.circles(), trending_private.host_picks(), trending_private.finders(), trending_private.mark(), trending_private.marks(uuid);
drop view if exists trending_private.crew;
drop table if exists public.first_finders, trending_private.tags, trending_private.picks, trending_private.found, trending_private.finds;
alter table trending_private.scores drop column if exists parts;
alter table trending_private.state drop column if exists circles_from;
revoke all on function public.charts(text, text, int), public.hot_songs(int, int), public.chart_next(int) from public;
grant execute on function public.charts(text, text, int), public.hot_songs(int, int), public.chart_next(int) to anon, authenticated, service_role;
revoke all on all functions in schema trending_private from public, anon, authenticated;
update trending_private.state set again_at = null where true;
commit;
