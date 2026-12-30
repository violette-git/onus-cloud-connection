-- Checks for 20261230121000_onus_radio_countdown.sql, run by scripts/new-radio-countdown-db-test.sh on a throwaway database.
\set QUIET on
set client_min_messages = notice;
create function public.t_ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
delete from public.radio_plays; delete from public.radio_bookings;
-- Twelve ranked songs of the station; number 4 has no file on the radio, number 6 is 15 minutes long.
insert into trending_private.chart (rank, song_id) select row_number() over (order by s.title), s.id from public.songs s where public.radio_ready_track(s.id) is not null order by s.title limit 12;
update public.radio_tracks set on_radio = false where song_id = (select song_id from trending_private.chart where rank = 4);
alter table public.radio_tracks drop constraint if exists radio_tracks_duration_ms_check;
update public.radio_tracks set duration_ms = 900000 where song_id = (select song_id from trending_private.chart where rank = 6);
select ((now() at time zone public.radio_tz())::date + 1 + time '18:00') at time zone public.radio_tz() as seven \gset
create function public.t_order(p_from timestamptz) returns text language sql as $$
  select string_agg(coalesce(c.rank::text, '-'), ' ' order by p.starts_at) from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.radio_bookings b on b.id = p.booking_id and b.kind = 'countdown' and b.starts_at = p_from
  left join trending_private.chart c on c.song_id = t.song_id where p.kind = 'song' $$;
select public.t_ok(not exists (select 1 from public.radio_free_hours() h where extract(hour from h at time zone public.radio_tz()) in (18, 20)), '6 PM and 8 PM are not for booking');
-- The clock runs from 5 PM to 7:10 PM.
do $$ declare t timestamptz := ((now() at time zone public.radio_tz())::date + 1 + time '17:00') at time zone public.radio_tz(); begin
  for i in 0..13 loop perform public.radio_extend_channel('onus', t + i * interval '10 minutes'); end loop; end $$;
select public.t_ok(public.t_order(:'seven') = '10 9 8 7 5 3 2 1', 'from number 10 to number 1, without the ones that can not play');
select public.t_ok((select abs(extract(epoch from min(p.starts_at) - :'seven'::timestamptz)) < 240 from public.radio_plays p where p.booking_id is not null), 'it starts at 6 PM, give or take a song');
select public.t_ok((select max(p.ends_at) < :'seven'::timestamptz + interval '67 minutes' from public.radio_plays p where p.booking_id is not null), 'and ends about 7');
select public.t_ok((select string_agg(l.kind, ' ' order by p.starts_at) from public.radio_plays p join public.radio_host_lines l on l.id = p.host_line_id where p.booking_id is not null) = 'countdown_open countdown countdown countdown countdown countdown countdown countdown_one', 'the host opens, climbs and closes');
select public.t_ok((select bool_and(coalesce(p.host_generated, p.host_line) !~ '\{') and min(coalesce(p.host_generated, p.host_line)) filter (where p.host_line_id like 'countdown_open%') ~ 'number ten\.' from public.radio_plays p where p.booking_id is not null and p.kind = 'host'), 'every place is said, as a word');
select public.t_ok((select jsonb_agg(x -> 'songs') = '[[]]'::jsonb from jsonb_array_elements(jsonb_build_array(public.radio_specials() -> 'next' -> 0)) x) or jsonb_array_length(public.radio_specials() -> 'next') = 0, 'the songs stay a surprise');
-- Nobody listened until 6:52 PM: the bottom is left out, number 1 is not.
delete from public.radio_plays; delete from public.radio_bookings;
select public.radio_countdown_plan('onus', :'seven'::timestamptz - interval '30 minutes');
select public.t_ok(public.radio_specials() -> 'next' -> 0 ->> 'kind' = 'countdown' and public.radio_specials() -> 'next' -> 0 -> 'songs' = '[]'::jsonb and (public.radio_specials() -> 'next' -> 0 ->> 'count')::int = 8, 'it is announced, without its songs');
do $$ declare t timestamptz := ((now() at time zone public.radio_tz())::date + 1 + time '18:52') at time zone public.radio_tz(); begin
  for i in 0..4 loop perform public.radio_extend_channel('onus', t + i * interval '5 minutes'); end loop; end $$;
select public.t_ok(public.t_order(:'seven') ~ '^(\d+ )*1$' and public.t_order(:'seven') !~ '10', 'a late start leaves out the bottom, never number 1');
-- Too few songs, a cancelled one, someone's hour.
delete from public.radio_plays; delete from public.radio_bookings; delete from trending_private.chart where rank > 2;
select public.radio_countdown_plan('onus', :'seven'::timestamptz - interval '30 minutes');
select public.t_ok(not exists (select 1 from public.radio_bookings), 'fewer than 3 songs: no countdown');
insert into trending_private.chart (rank, song_id) select 2 + row_number() over (order by s.title), s.id from public.songs s where public.radio_ready_track(s.id) is not null and s.id not in (select song_id from trending_private.chart) order by s.title limit 5;
insert into public.radio_bookings (kind, starts_at, status) values ('countdown', :'seven', 'cancelled');
select public.radio_countdown_plan('onus', :'seven'::timestamptz - interval '30 minutes');
select public.t_ok((select count(*) = 1 from public.radio_bookings), 'one that was taken off stays off');
update public.radio_bookings set kind = 'takeover', status = 'booked', owner_id = '00000000-0000-4000-8000-000000000001';
select public.radio_countdown_plan('onus', :'seven'::timestamptz - interval '30 minutes');
select public.t_ok((select kind = 'takeover' from public.radio_bookings), 'an artist''s hour is left alone');
delete from public.radio_bookings;
-- Fair turns: run the station for a few rounds and look at the longest wait.
do $$ declare t timestamptz := date_trunc('day', now()) + interval '3 days'; begin for i in 1..260 loop perform public.radio_extend_channel('beats', t); t := t + interval '18 minutes'; end loop; end $$;
select public.t_ok((with n as (select count(*) as n from public.radio_channel_pool('beats')), p as (select track_id, row_number() over (order by starts_at) as i from public.radio_plays where channel_id = 'beats' and kind = 'song'),
  gap as (select max(p.i - coalesce(q.i, 0)) as g from p left join lateral (select max(x.i) as i from p x where x.track_id = p.track_id and x.i < p.i) q on true) select g <= 1.6 * n and (select count(distinct track_id) from p) = n from gap, n), 'every song gets its turn: nobody waits much longer than a round');
select public.t_ok(not has_function_privilege('authenticated', 'public.radio_countdown_plan(text, timestamptz)', 'execute'), 'only the station plans it');
delete from public.radio_plays; delete from public.radio_bookings; drop function public.t_order(timestamptz), public.t_ok(boolean, text);
