-- The edits go back in the opposite order, so every step is a function that works.
-- Takes 20261230121000_onus_radio_countdown.sql back out. Countdowns are deleted.
do $$
declare v_def text; v_vals text[]; r record;
begin
  for r in select * from (values
    ('public.radio_extend_channel(text, timestamptz)', 'c.fits desc, c.alike, random()', 'c.fits desc, c.alike, c.due desc, random()'),
    ('public.radio_extend_channel(text, timestamptz)', 'join public.songs s on s.id = t.song_id) c
      order by', 'join public.songs s on s.id = t.song_id
        left join (select q.track_id, min(q.n) as n from (select p.track_id, row_number() over (order by p.starts_at desc) as n
          from public.radio_plays p where p.kind = ''song'' and p.channel_id = p_channel) q group by q.track_id) w on w.track_id = pl.track_id) c
      order by'),
    ('public.radio_extend_channel(text, timestamptz)', 'greatest(0, t.duration_ms + 12000 - v_room) / 60000 as over', 'greatest(0, t.duration_ms + 12000 - v_room) / 60000 as over,
               -- Whole rounds of the station since it last played. Not in 30 days, or never: more than any.
               coalesce(w.n / greatest(v_n, 1), 1000000) as due'),
    ('public.radio_free_hours()', 'g.h <> 20', 'g.h not in (18, 20)'),
    ('public.radio_specials()', '(b, b.kind <> ''takeover'')', '(b, b.kind not in (''takeover'', ''countdown''))'),
    ('public.radio_specials()', 'v_now.kind <> ''takeover''', 'v_now.kind not in (''takeover'', ''countdown'')'),
    ('public.radio_booking_next(text, timestamptz)', 'v_line := public.radio_render(replace(v_line, ''{station}'', v_station), v_title, v_handle, null, null);',
     'v_line := replace(v_line, ''{rank}'', coalesce((array[''one'', ''two'', ''three'', ''four'', ''five'', ''six'', ''seven'', ''eight'', ''nine'', ''ten''])[v_rank], ''''));
  v_line := public.radio_render(replace(v_line, ''{station}'', v_station), v_title, v_handle, null, null);'),
    ('public.radio_booking_next(text, timestamptz)', 'v_kind := case b.kind when ''first_play'' then ''first_play''', 'v_kind := case b.kind when ''countdown'' then case when v_first then ''countdown_open'' when v_rank = 1 then ''countdown_one'' else ''countdown'' end when ''first_play'' then ''first_play'''),
    ('public.radio_booking_next(text, timestamptz)', '  select l.pos into v_pos from public.radio_booking_left(b.id) l limit 1;', '  select l.pos into v_pos from public.radio_booking_left(b.id) l limit 1;
  if b.kind = ''countdown'' then
    v_pos := public.radio_countdown_pos(b.id, p_at);
    select x.rank into v_rank from public.radio_booking_songs x where x.booking_id = b.id and x.pos = v_pos;
  end if;'),
    ('public.radio_booking_next(text, timestamptz)', 'and exists (select 1 from public.radio_booking_left(x.id))', 'and exists (select 1 from public.radio_booking_left(x.id))
    and (x.kind <> ''countdown'' or public.radio_countdown_pos(x.id, p_at) is not null)'),
    ('public.radio_booking_next(text, timestamptz)', '  select x.* into b from public.radio_bookings x', '  perform public.radio_countdown_plan(p_channel, p_at);
  select x.* into b from public.radio_bookings x'),
    ('public.radio_booking_next(text, timestamptz)', 'v_first boolean; v_last text;', 'v_first boolean; v_last text; v_rank int;')) x(fn, was, now) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.now in v_def) > 0 then execute replace(v_def, r.now, r.was); end if;
  end loop;
  delete from public.radio_plays p using public.radio_bookings b where b.id = p.booking_id and b.kind = 'countdown' and p.starts_at > now();
  delete from public.radio_bookings where kind = 'countdown';
  delete from public.radio_host_lines where kind in ('countdown_open', 'countdown', 'countdown_one');
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.radio_host_lines'::regclass and c.conname = 'radio_host_lines_kind_check';
  select array_agg(distinct w order by w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null and w not like 'countdown%';
  alter table public.radio_host_lines drop constraint radio_host_lines_kind_check;
  execute format('alter table public.radio_host_lines add constraint radio_host_lines_kind_check check (kind = any (%L::text[]))', v_vals);
end $$;
drop function public.radio_countdown_plan(text, timestamptz), public.radio_countdown_pos(uuid, timestamptz);
create or replace function public.radio_booking_until(p_kind text, p_start timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$ select p_start + case p_kind when 'takeover' then interval '62 minutes' else interval '45 minutes' end $$;
alter table public.radio_booking_songs drop column rank;
alter table public.radio_bookings drop constraint radio_bookings_kind_check;
alter table public.radio_bookings add constraint radio_bookings_kind_check check (kind in ('first_play', 'takeover', 'battle'));
alter table public.radio_bookings drop constraint radio_bookings_owner;
alter table public.radio_bookings add constraint radio_bookings_owner check (owner_id is not null or kind = 'battle');
