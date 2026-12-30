-- Takes 20261227040000_onus_radio_hours.sql back out. Bookings, battles and release plans are deleted.
do $$
declare v_def text; r record;
begin
  for r in select * from (values
    ('public.radio_extend_channel(text, timestamptz)', '
    -- What is booked for this moment comes before the shuffle (20261227040000_onus_radio_hours.sql).
    continue when public.radio_booking_next(p_channel, v_end);
    v_room := public.radio_booking_room(p_channel, v_end);', ''),
    ('public.radio_extend_channel(text, timestamptz)', ',
               greatest(0, t.duration_ms + 12000 - v_room) / 60000 as over', ''),
    ('public.radio_extend_channel(text, timestamptz)', '
        coalesce(c.over, 0), -- a booking is close: a song that ends before it starts', ''),
    ('public.radio_extend_channel(text, timestamptz)', 'v_pick_id uuid; v_room int;', 'v_pick_id uuid;'),
    ('public.radio_channel_pool(text)', ' and not public.radio_held(s.id)', '')) x(fn, was, now) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.was in v_def) > 0 then execute replace(v_def, r.was, r.now); end if;
  end loop;
end $$;
drop function if exists public.radio_booking_next(text, timestamptz), public.radio_booking_room(text, timestamptz), public.radio_held(uuid), public.radio_booking_left(uuid), public.radio_specials(), public.radio_booth(),
  public.radio_booking_until(text, timestamptz), public.radio_free_hours(), public.radio_was_on(uuid), public.radio_book(text, uuid[], timestamptz), public.radio_unbook(uuid), public.radio_remind(uuid, boolean), public.radio_pickable(text),
  public.battle_list(), public.battle_vote(uuid, uuid), public.battle_enter(uuid), public.battle_leave(), public.battle_match(), public.battle_json(public.radio_bookings), public.radio_booking_json(public.radio_bookings, boolean),
  public.radio_song_json(uuid), public.radio_ready_track(uuid), public.release_create(text, date, uuid, jsonb), public.release_step_add(uuid, text, date), public.release_move(uuid, date);
alter table public.radio_plays drop column if exists booking_id;
drop table if exists public.release_steps, public.release_plans, public.battle_votes, public.battle_entries, public.radio_reminders, public.radio_booking_songs, public.radio_bookings;
delete from public.radio_host_lines where kind in ('first_play', 'takeover_open', 'takeover', 'battle_open', 'battle_next');
delete from public.notifications where kind in ('radio_soon', 'battle_on');
