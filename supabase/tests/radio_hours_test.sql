-- Checks for 20261227040000_onus_radio_hours.sql, run by scripts/new-radio-hours-db-test.sh on a throwaway database.
\set QUIET on
set client_min_messages = notice;
create function public.t_ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function public.t_as(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false), set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p)::text end, false) $$;
create function public.t_no(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_like || '%' then raise exception 'FAILED: % said "%"', p_sql, sqlerrm; end if;
    raise notice 'ok: refused: %', sqlerrm; return;
  end;
  raise exception 'FAILED: went through: %', p_sql;
end $$;
\set a '''00000000-0000-4000-8000-000000000001'''
\set b '''00000000-0000-4000-8000-000000000002'''
insert into public.profiles (id, handle, display_name) values ('00000000-0000-4000-8000-000000000003', 'demo_c', 'Demo C');
-- Two artists with songs, a new song each.
create function public.t_new(p_owner uuid, p_title text, p_genres text[], p_ms int) returns uuid language plpgsql as $$
declare v uuid := public.t_song(p_title, p_genres, 'ai_core', p_ms);
begin update public.songs set owner_id = p_owner where id = v; update public.radio_tracks set uploader_id = p_owner where song_id = v; return v; end $$;
select public.t_new(:a, 'Brand New', '{Pop}', 200000) as fresh \gset
select public.t_new(:b, 'B side', '{Metal}', 180000) as bsong \gset
select public.t_new(:a, 'A side', '{Metal}', 190000) as asong \gset
delete from public.radio_plays;

select public.t_as(:a);
select public.t_ok((select count(*) from public.radio_free_hours()) between 170 and 195 and not exists (select 1 from public.radio_free_hours() h where extract(hour from h at time zone public.radio_tz()) = 20), 'hours for two weeks, never 8 PM');
select public.t_ok(public.radio_booth()->'fresh' @> jsonb_build_array(jsonb_build_object('id', :'fresh')), 'a new song can have a first play');
select h as slot from public.radio_free_hours() h order by h limit 1 \gset
select h as slot2 from public.radio_free_hours() h order by h offset 1 limit 1 \gset
select h as slot3 from public.radio_free_hours() h order by h offset 3 limit 1 \gset
select public.t_no(format('select public.radio_book(''first_play'', array[%L]::uuid[], %L)', :'bsong', :'slot'), 'your own songs');
select public.t_no(format('select public.radio_book(''first_play'', array[%L]::uuid[], %L)', :'fresh', now() + interval '10 minutes'), 'taken');
select public.radio_book('first_play', array[:'fresh']::uuid[], :'slot') as fp \gset
select public.t_ok(not exists (select 1 from public.radio_channel_pool('onus') where track_id = public.radio_ready_track(:'fresh')), 'it stays out of the shuffle until then');
select public.t_no(format('select public.radio_book(''first_play'', array[%L]::uuid[], %L)', :'asong', :'slot2'), 'first play booked');
select public.t_as(:b);
select public.t_no(format('select public.radio_book(''first_play'', array[%L]::uuid[], %L)', :'bsong', :'slot'), 'taken');
select public.t_no(format('select public.radio_unbook(%L)', :'fp'), 'gone');
select public.t_ok(public.radio_remind(:'fp', true), 'a listener asks to be told');
select public.t_ok((public.radio_specials()->'next'->0->'songs'->0->>'title') = 'Brand New' and (public.radio_specials()->'next'->0->>'reminded')::boolean, 'everyone sees it coming');
-- A takeover.
select public.t_no(format('select public.radio_book(''takeover'', array[%L]::uuid[], %L)', :'bsong', :'slot2'), '5 to 25');
select array_agg(id) as set_ from (select s.id from public.songs s where public.radio_ready_track(s.id) is not null and s.title ~ '^(Metal|Beat|Drift)' order by s.title limit 20) q \gset
select public.t_no(format('select public.radio_book(''takeover'', %L::uuid[], %L)', (select (:'set_'::uuid[])[1:6]), :'slot3'), 'half an hour');
select public.t_no(format('select public.radio_book(''takeover'', %L::uuid[], %L)', (select (:'set_'::uuid[])[1:5] || :'fresh'::uuid), :'slot3'), 'can not play');
select public.radio_book('takeover', (:'set_'::uuid[])[1:16], :'slot3') as tk \gset
select public.t_no(format('select public.radio_book(''takeover'', %L::uuid[], %L)', (select (:'set_'::uuid[])[1:16]), (:'slot3'::timestamptz + interval '7 days')), 'two weeks');
select public.t_ok(public.radio_specials()->'next'->1->>'kind' = 'takeover' and public.radio_specials()->'next'->1->'songs' = '[]'::jsonb and (public.radio_specials()->'next'->1->>'count')::int = 16, 'the songs of an hour stay a surprise');
select public.t_ok(jsonb_array_length(public.radio_pickable('beat')) = 6, 'songs are found by name');
select public.t_as(null);
select public.t_no('select public.radio_booth()', 'Sign in');

-- The schedule: run the clock from ten minutes before the first play to after it.
select public.radio_extend_channel('onus', :'slot'::timestamptz - interval '30 minutes');
select public.radio_extend_channel('onus', :'slot'::timestamptz - interval '10 minutes');
select public.radio_extend_channel('onus', :'slot'::timestamptz + interval '1 minute');
select public.t_ok((select abs(extract(epoch from (p.starts_at - :'slot'::timestamptz))) < 180 from public.radio_plays p where p.booking_id = :'fp' and p.kind = 'song'), 'the first play starts within three minutes of its hour');
select public.t_ok((select count(*) from public.radio_plays p where p.booking_id = :'fp') = 2, 'one line and one song');
select public.t_ok((select host_line from public.radio_plays p where p.booking_id = :'fp' and p.kind = 'host') like '%Brand New%' , 'the host says what it is');
select public.t_ok((select count(*) from public.notifications where kind = 'radio_soon' and user_id = :b) = 1 and (select count(*) from public.notifications where kind = 'radio_soon' and user_id = :a) = 1, 'who asked is told once, and so is the artist');
select public.t_ok(not exists (select 1 from (select ends_at, lead(starts_at) over (order by starts_at) nx from public.radio_plays where channel_id = 'onus') q where nx is not null and abs(extract(epoch from (nx - ends_at))) > 0.01), 'no hole and nothing on top of something');
-- The takeover, with the plan thrown away once in the middle.
do $$ declare t timestamptz; s timestamptz := (select starts_at from public.radio_bookings where kind = 'takeover'); begin
  for i in -4..15 loop
    t := s + make_interval(mins => i * 5);
    perform public.radio_extend_channel('onus', t);
    if i = 3 then delete from public.radio_plays where channel_id = 'onus' and starts_at > t; perform public.radio_extend_channel('onus', t); end if;
  end loop;
end $$;
select public.t_ok((select min(starts_at) between :'slot3'::timestamptz - interval '2 minutes' and :'slot3'::timestamptz + interval '3 minutes' from public.radio_plays where booking_id = :'tk'), 'the hour starts on time');
select public.t_ok((select max(ends_at) <= :'slot3'::timestamptz + interval '66 minutes' from public.radio_plays where booking_id = :'tk'), 'and ends on time');
select public.t_ok((select array_agg(t.song_id order by p.starts_at) = (:'set_'::uuid[])[1:count(*)::int] and count(*) > 12 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id where p.booking_id = :'tk' and p.kind = 'song'), 'its songs play in order, none twice, none lost');
select public.t_ok((select bool_and(coalesce(host_generated, host_line) !~ '[{}]') from public.radio_plays where kind = 'host'), 'every line is filled in');
select public.t_ok((select host_line like '%@demo_b%' from public.radio_plays where booking_id = :'tk' and kind = 'host' order by starts_at limit 1), 'and names whose hour it is');
delete from public.radio_plays;

-- Cancelling.
select public.t_as(:b);
select public.radio_unbook(:'tk');
select public.t_ok(jsonb_array_length(public.radio_booth()->'mine') = 0 and exists (select 1 from public.radio_free_hours() h where h = :'slot3'), 'a cancelled hour is free again');

-- Battles.
select public.t_as(:a);
select public.t_no(format('select public.battle_enter(%L)', :'bsong'), 'your own songs');
select public.t_ok(public.battle_enter(:'asong') is null, 'the first song waits');
select public.t_no(format('select public.battle_enter(%L)', :'asong'), 'waiting already');
select public.battle_leave();
select public.t_ok(public.radio_booth()->'waiting' = 'null'::jsonb, 'it can be taken back');
select public.battle_enter(:'asong');
select public.t_as(:b);
select public.battle_enter(:'bsong') as bt \gset
select public.t_ok((select extract(hour from starts_at at time zone public.radio_tz()) = 20 from public.radio_bookings where id = :'bt'), 'two songs meet at 8 PM');
select public.t_ok((select count(*) from public.notifications where kind = 'battle_on') = 2, 'both artists are told');
select public.t_as('00000000-0000-4000-8000-000000000003');
select public.t_ok(public.battle_list()->0->>'state' = 'soon', 'it is listed');
select public.t_no(format('select public.battle_vote(%L, %L)', :'bt', :'asong'), 'opens when');
update public.radio_bookings set starts_at = now() - interval '1 hour' where id = :'bt';
select public.t_no(format('select public.battle_vote(%L, %L)', :'bt', :'fresh'), 'one of the two');
select public.t_ok(public.battle_vote(:'bt', :'asong')->>'pick' = :'asong', 'a listener votes');
select public.t_ok(public.battle_vote(:'bt', :'bsong')->>'pick' = :'asong', 'one vote each, for good');
select public.t_ok(public.battle_list()->0->'shares' = 'null'::jsonb, 'one vote is not shown as a share');
select public.t_as(:a);
select public.t_no(format('select public.battle_vote(%L, %L)', :'bt', :'asong'), 'yours');
insert into public.profiles (id, handle) select ('00000000-0000-4000-8000-0000000001' || lpad(g::text, 2, '0'))::uuid, 'voter_' || g from generate_series(10, 14) g;
insert into public.battle_votes select :'bt', p.id, case when p.handle < 'voter_13' then :'asong'::uuid else :'bsong'::uuid end from public.profiles p where p.handle like 'voter_%';
update public.radio_bookings set starts_at = now() - interval '25 hours' where id = :'bt';
select public.t_ok(public.battle_list()->0->>'winner' = :'asong' and public.battle_list()->0->'shares' = '[67, 33]'::jsonb, 'after a day there is a winner');
select public.t_as('00000000-0000-4000-8000-000000000003');
select public.t_no(format('select public.battle_vote(%L, %L)', :'bt', :'asong'), 'over');

-- Release plans.
select public.t_as(:a);
select public.release_create('Demo plan', current_date + 30, null, '[{"key":"finish","label":"Finish the song","days":-14},{"key":"share","label":"Share it","days":0}]') as plan \gset
update public.release_steps set done_at = now() where key = 'finish';
select public.release_move(:'plan', current_date + 40);
select public.t_ok((select due_on = current_date + 40 from public.release_steps where key = 'share') and (select due_on = current_date + 16 from public.release_steps where key = 'finish'), 'a new day moves what is not done yet');
select public.t_as(:b);
set role authenticated;
select public.t_ok((select count(*) from public.release_plans) = 0 and (select count(*) from public.release_steps) = 0, 'nobody else sees a plan');
select public.t_no(format('select public.release_step_add(%L, ''x'', current_date)', :'plan'), 'gone');
select public.t_no('select * from public.radio_bookings', 'permission denied');
select public.t_no('select public.radio_booking_next(''onus'', now())', 'permission denied');
select public.t_as(:a);
select public.t_ok((select count(*) from public.release_steps) = 2, 'its owner does');
delete from public.release_plans;
reset role;
select public.t_as(null);
drop function public.t_new(uuid, text, text[], int);
drop function public.t_no(text, text); drop function public.t_as(uuid); drop function public.t_ok(boolean, text);
delete from public.radio_plays;
