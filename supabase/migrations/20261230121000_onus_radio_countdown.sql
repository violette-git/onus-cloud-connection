-- The countdown on ONUS Radio, and fair turns for every song (Dec 30 2026).
--
-- 1. Every day at 6 PM station time the main station counts the Top 10 down to number 1. It is a booking like an artist's hour,
--    so the schedule, the hosts and "Remind me" work as they do there. Only songs that may play on the radio are in it, each with
--    its real place, and none over 12 minutes. With fewer than 3 of them there is no countdown that day.
--    6 PM can no longer be booked by an artist; an hour someone booked before this stays theirs.
-- 2. radio_extend_channel: among the songs it could play next, one that waited longer than a whole round of the station goes first.
-- Safe to run twice. Needs 20261227040000 and 20261226220000. Undo: supabase/tests/radio_countdown_undo.sql

alter table public.radio_booking_songs add column if not exists rank int; -- the place on the chart, for a countdown
alter table public.radio_bookings drop constraint if exists radio_bookings_kind_check;
alter table public.radio_bookings add constraint radio_bookings_kind_check check (kind in ('first_play', 'takeover', 'battle', 'countdown'));
alter table public.radio_bookings drop constraint if exists radio_bookings_owner;
alter table public.radio_bookings add constraint radio_bookings_owner check (owner_id is not null or kind in ('battle', 'countdown'));

do $$
declare v_def text; v_vals text[]; v_more text[] := array['countdown_open', 'countdown', 'countdown_one'];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.radio_host_lines'::regclass and c.conname = 'radio_host_lines_kind_check';
  if v_def is null then raise exception 'radio_host_lines_kind_check is missing'; end if;
  select array_agg(distinct w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read radio_host_lines_kind_check'; end if;
  if not v_more <@ v_vals then
    alter table public.radio_host_lines drop constraint radio_host_lines_kind_check;
    execute format('alter table public.radio_host_lines add constraint radio_host_lines_kind_check check (kind = any (%L::text[]))', (select array_agg(distinct w order by w) from unnest(v_vals || v_more) w));
  end if;
end $$;

-- {rank} is said as a word and always in a sentence without a song, so ten recordings cover every song.
insert into public.radio_host_lines (id, kind, line) values
  ('countdown_open_01', 'countdown_open', 'This is the countdown on {station}. These songs got the most love lately. We start at number {rank}. Here is {title}, by {handle}.'),
  ('countdown_open_02', 'countdown_open', 'It''s countdown time on {station}. You picked these with your likes and your plays. We start at number {rank}. It''s {title}, by {handle}.'),
  ('countdown_01', 'countdown', 'Number {rank}. It''s {title}, by {handle}.'),
  ('countdown_02', 'countdown', 'Now number {rank}. Here is {title}, by {handle}.'),
  ('countdown_03', 'countdown', 'We keep climbing. Number {rank}. This is {title}, from {handle}.'),
  ('countdown_one_01', 'countdown_one', 'This is it. The number one song on ONUS right now. It''s {title}, by {handle}.'),
  ('countdown_one_02', 'countdown_one', 'Nobody got more love than this one. Number one. Here is {title}, by {handle}.')
on conflict (id) do update set kind = excluded.kind, line = excluded.line;

create or replace function public.radio_booking_until(p_kind text, p_start timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$ select p_start + case p_kind when 'takeover' then interval '62 minutes' when 'countdown' then interval '66 minutes' else interval '45 minutes' end $$;

-- Books today's countdown, and keeps its songs up to date until its first one is planned.
create or replace function public.radio_countdown_plan(p_channel text, p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_start timestamptz := ((p_at at time zone public.radio_tz())::date + time '18:00') at time zone public.radio_tz(); b public.radio_bookings%rowtype; v_ranks int[]; v_songs uuid[]; v_room bigint;
begin
  if p_channel <> 'onus' or p_at >= v_start + interval '20 minutes' then return; end if;
  select x.* into b from public.radio_bookings x where x.channel_id = 'onus' and x.starts_at = v_start and (x.status = 'booked' or x.kind = 'countdown') order by (x.status = 'booked') desc limit 1;
  -- Someone else's hour, or a countdown that was taken off, or one that has begun.
  if b.id is not null and (b.kind <> 'countdown' or b.status <> 'booked' or exists (select 1 from public.radio_plays p where p.booking_id = b.id)) then return; end if;
  perform 1 from public.hot_songs(1); -- the chart as it is now
  v_room := (extract(epoch from (v_start + interval '58 minutes' - greatest(p_at, v_start))) * 1000)::bigint;
  -- From number 1 up, as many as the hour holds.
  select array_agg(q.rank order by q.rank desc), array_agg(q.song_id order by q.rank desc) into v_ranks, v_songs from (
    select c.rank, c.song_id, sum(t.duration_ms + 9000) over (order by c.rank) as ms from trending_private.chart c join public.radio_tracks t on t.id = public.radio_ready_track(c.song_id)
    where c.rank <= 10 and t.duration_ms <= 720000 and not public.radio_held(c.song_id)) q where q.ms <= v_room;
  if coalesce(cardinality(v_songs), 0) < 3 then
    delete from public.radio_bookings x where x.id = b.id;
    return;
  end if;
  if b.id is null then
    insert into public.radio_bookings (kind, starts_at) values ('countdown', v_start) on conflict do nothing returning * into b;
    if b.id is null then return; end if;
  end if;
  delete from public.radio_booking_songs x where x.booking_id = b.id;
  insert into public.radio_booking_songs (booking_id, pos, song_id, rank) select b.id, x.n, x.song, x.rank from unnest(v_songs, v_ranks) with ordinality x(song, rank, n);
exception when others then
  raise warning 'radio_countdown_plan: %', sqlerrm; -- the station never stops because of a countdown
end $$;

-- The next song of a countdown. When it runs late, places are left out from the bottom, so number 1 always plays.
create or replace function public.radio_countdown_pos(p_booking uuid, p_at timestamptz) returns int
language sql stable security definer set search_path = '' as $$
  select min(q.pos) from (
    select l.pos, sum(t.duration_ms + 9000) over (order by l.pos desc) as ms from public.radio_booking_left(p_booking) l join public.radio_tracks t on t.id = l.track_id
    where l.pos > coalesce((select max(x.pos) from public.radio_booking_songs x join public.radio_tracks xt on xt.song_id = x.song_id join public.radio_plays p on p.track_id = xt.id and p.booking_id = p_booking where x.booking_id = p_booking), 0)) q
  join public.radio_bookings b on b.id = p_booking where p_at + q.ms * interval '1 millisecond' <= b.starts_at + interval '66 minutes';
$$;

-- Edited in place so that everything else in them stays as it is.
do $$
declare v_def text; r record;
begin
  for r in select * from (values
    ('public.radio_booking_next(text, timestamptz)', 'v_first boolean; v_last text;', 'v_first boolean; v_last text; v_rank int;'),
    ('public.radio_booking_next(text, timestamptz)', '  select x.* into b from public.radio_bookings x', '  perform public.radio_countdown_plan(p_channel, p_at);
  select x.* into b from public.radio_bookings x'),
    ('public.radio_booking_next(text, timestamptz)', 'and exists (select 1 from public.radio_booking_left(x.id))', 'and exists (select 1 from public.radio_booking_left(x.id))
    and (x.kind <> ''countdown'' or public.radio_countdown_pos(x.id, p_at) is not null)'),
    ('public.radio_booking_next(text, timestamptz)', '  select l.pos into v_pos from public.radio_booking_left(b.id) l limit 1;', '  select l.pos into v_pos from public.radio_booking_left(b.id) l limit 1;
  if b.kind = ''countdown'' then
    v_pos := public.radio_countdown_pos(b.id, p_at);
    select x.rank into v_rank from public.radio_booking_songs x where x.booking_id = b.id and x.pos = v_pos;
  end if;'),
    ('public.radio_booking_next(text, timestamptz)', 'v_kind := case b.kind when ''first_play'' then ''first_play''', 'v_kind := case b.kind when ''countdown'' then case when v_first then ''countdown_open'' when v_rank = 1 then ''countdown_one'' else ''countdown'' end when ''first_play'' then ''first_play'''),
    ('public.radio_booking_next(text, timestamptz)', 'v_line := public.radio_render(replace(v_line, ''{station}'', v_station), v_title, v_handle, null, null);',
     'v_line := replace(v_line, ''{rank}'', coalesce((array[''one'', ''two'', ''three'', ''four'', ''five'', ''six'', ''seven'', ''eight'', ''nine'', ''ten''])[v_rank], ''''));
  v_line := public.radio_render(replace(v_line, ''{station}'', v_station), v_title, v_handle, null, null);'),
    ('public.radio_specials()', 'v_now.kind <> ''takeover''', 'v_now.kind not in (''takeover'', ''countdown'')'),
    ('public.radio_specials()', '(b, b.kind <> ''takeover'')', '(b, b.kind not in (''takeover'', ''countdown''))'),
    ('public.radio_free_hours()', 'g.h <> 20', 'g.h not in (18, 20)'),
    ('public.radio_extend_channel(text, timestamptz)', 'greatest(0, t.duration_ms + 12000 - v_room) / 60000 as over', 'greatest(0, t.duration_ms + 12000 - v_room) / 60000 as over,
               -- Whole rounds of the station since it last played. Not in 30 days, or never: more than any.
               coalesce(w.n / greatest(v_n, 1), 1000000) as due'),
    ('public.radio_extend_channel(text, timestamptz)', 'join public.songs s on s.id = t.song_id) c
      order by', 'join public.songs s on s.id = t.song_id
        left join (select q.track_id, min(q.n) as n from (select p.track_id, row_number() over (order by p.starts_at desc) as n
          from public.radio_plays p where p.kind = ''song'' and p.channel_id = p_channel) q group by q.track_id) w on w.track_id = pl.track_id) c
      order by'),
    ('public.radio_extend_channel(text, timestamptz)', 'c.fits desc, c.alike, random()', 'c.fits desc, c.alike, c.due desc, random()')) x(fn, was, now) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    continue when position(r.now in v_def) > 0;
    if (length(v_def) - length(replace(v_def, r.was, ''))) / length(r.was) <> 1 then raise exception '% changed: cannot find "%"', r.fn, r.was; end if;
    execute replace(v_def, r.was, r.now);
  end loop;
end $$;
revoke all on function public.radio_countdown_plan(text, timestamptz), public.radio_countdown_pos(uuid, timestamptz) from public, anon, authenticated;
