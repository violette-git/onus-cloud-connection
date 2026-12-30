-- ONUS trending, part 3 (Dec 30 2026): arrows, why a song is there, and a note to the artist when a song enters the Top 100.
--
-- hot_songs() says two things more: was = the place in yesterday's last chart (0 = not in it, null = no chart was kept that
-- day), and why + why_n = what brings the song the most right now, like ('finish', 12). charts() says why too.
-- Listening, shared links and follows are only named from 3 people up, so nobody can be picked out of a small number.
-- The note is an ordinary notification of the kind 'charted': at most one a day for an artist, and for a song only when it
-- was off the chart for 30 days. push_prefs.chart_notes turns it off. It never goes to a phone as an alert.
-- Safe to run twice. Needs 20261230060000 and 20261228010000. Undo: supabase/tests/trending_moves_undo.sql

alter table trending_private.scores add column if not exists why text, add column if not exists why_n int;
create table if not exists trending_private.charted (song_id uuid primary key references public.songs(id) on delete cascade, at timestamptz not null default now()); -- when a song was last seen on the chart
alter table trending_private.charted enable row level security;
revoke all on trending_private.charted from public, anon, authenticated;
insert into trending_private.charted (song_id) select c.song_id from trending_private.chart c on conflict do nothing; -- no notes about today's chart

alter table public.push_prefs add column if not exists chart_notes boolean not null default true;
comment on column public.push_prefs.chart_notes is 'A note inside ONUS when a song of yours enters the Top 100. Never an alert on the phone.';
create or replace trigger zz_push_call after insert on public.notifications for each row when (new.kind <> 'charted') execute function public.push_call();

do $$
declare v_def text; v_vals text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_def is null then raise exception 'notifications_kind_check is missing'; end if;
  -- Both ways Postgres prints the list: '{a,b}'::text[] and ARRAY['a'::text, 'b'::text]
  select array_agg(distinct w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read notifications_kind_check'; end if;
  if not 'charted' = any (v_vals) then
    alter table public.notifications drop constraint notifications_kind_check;
    execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', (select array_agg(w order by w) from unnest(v_vals || 'charted'::text) w));
  end if;
end $$;

-- What brings each song the most right now, with how many people. Same people, votes and fading as the score.
create or replace function trending_private.reasons() returns void
language sql volatile security definer set search_path = '' set enable_nestloop = off as $$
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
$$;

-- A note to the artist whose song came onto the chart.
create or replace function trending_private.tell() returns void
language plpgsql volatile security definer set search_path = '' as $$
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
end $$;

create or replace function trending_private.after_build() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  -- The chart itself never waits for these.
  begin perform trending_private.reasons(); exception when others then raise warning 'trending reasons: %', sqlerrm; end;
  begin perform trending_private.tell(); exception when others then raise warning 'trending notes: %', sqlerrm; end;
end $$;

-- rebuild() and charts(), edited in place so that everything else in them stays as it is.
do $$
declare v_def text;
  v_was text := '  update trending_private.state set built_at = now(), built_day = v_day'; v_now text := '  perform trending_private.after_build();' || chr(10) || '  update trending_private.state set built_at = now(), built_day = v_day';
begin
  v_def := pg_get_functiondef('trending_private.rebuild()'::regprocedure);
  if position('after_build' in v_def) = 0 then
    if position(v_was in v_def) = 0 then raise exception 'rebuild changed'; end if;
    execute replace(v_def, v_was, v_now);
  end if;
  v_def := pg_get_functiondef('public.charts(text, text, int)'::regprocedure);
  if position('why_n' in v_def) = 0 then
    if position('play_count integer)' in v_def) = 0 or position('coalesce(c.play_count, 0)' || chr(10) || '  from rows r' in v_def) = 0 then raise exception 'charts changed'; end if;
    drop function public.charts(text, text, int);
    execute replace(replace(v_def, 'play_count integer)', 'play_count integer, why text, why_n integer)'), 'coalesce(c.play_count, 0)' || chr(10) || '  from rows r', 'coalesce(c.play_count, 0), c.why, c.why_n' || chr(10) || '  from rows r');
  end if;
end $$;
revoke all on function public.charts(text, text, int) from public;
grant execute on function public.charts(text, text, int) to anon, authenticated, service_role;

drop function if exists public.hot_songs(int, int);
-- The chart, best first. p_days is no longer used (one chart for the whole site) and stays for older callers.
create function public.hot_songs(p_limit int default 20, p_days int default 14)
returns table (song_id uuid, score numeric, like_count int, dislike_count int, comment_count int, heat_count int, play_count int, finish_count int, was int, why text, why_n int)
language plpgsql volatile security definer set search_path = '' as $$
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
end $$;
revoke all on function public.hot_songs(int, int) from public;
grant execute on function public.hot_songs(int, int) to anon, authenticated, service_role;
revoke all on all functions in schema trending_private from public, anon, authenticated;
update trending_private.state set again_at = null where true; -- fills the reasons on the next look
