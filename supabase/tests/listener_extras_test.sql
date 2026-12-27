\set ON_ERROR_STOP 1
create function pg_temp.be(n int) returns void language sql as $$ select set_config('request.uid', '00000000-0000-4000-8000-' || lpad(n::text, 12, '0'), false) $$;
create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function pg_temp.refused(p_sql text, p_like text, p_what text) returns void language plpgsql as $$ begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'FAILED: % said "%"', p_what, sqlerrm; end if; raise notice 'ok: %', p_what; return; end;
  raise exception 'FAILED: % went through', p_what; end $$;
create function pg_temp.song(n int) returns uuid language sql as $$ select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.ms(t timestamptz) returns bigint language sql as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

-- 1. moments
insert into public.comments (id, author_id, song_id, body, at_ms) values (gen_random_uuid(), pg_temp.who(1), pg_temp.song(1), 'here', 61000);
select pg_temp.refused($$insert into public.comments (author_id, song_id, parent_id, body, at_ms) values (pg_temp.who(1), pg_temp.song(1), gen_random_uuid(), 'x', 5)$$, '%comments_at_ms_check%', 'a reply has no moment of its own');
select pg_temp.refused($$insert into public.comments (author_id, post_id, body, at_ms) values (pg_temp.who(1), gen_random_uuid(), 'x', 5)$$, '%comments_at_ms_check%', 'a post has no moments');
select pg_temp.refused($$insert into public.comments (author_id, song_id, body, at_ms) values (pg_temp.who(1), pg_temp.song(1), 'x', -1)$$, '%comments_at_ms_check%', 'not before the start');

-- 2. missed: artist 1 has three songs, artist 2 one, artist 3 one that is hidden
insert into public.songs (id, owner_id, title) values (pg_temp.song(4), pg_temp.who(1), 'a2'), (pg_temp.song(5), pg_temp.who(1), 'a3'), (pg_temp.song(6), pg_temp.who(4), 'uncleared');
insert into public.radio_tracks (id, song_id, r2_key, paid_download_confirmed_at, stream_license_at) select ('20000000-0000-4000-8000-00000000010' || n)::uuid, pg_temp.song(n), 'k' || n, now(), case when n = 6 then null else now() end from unnest(array[3, 4, 5, 6]) n;
update public.radio_tracks set stream_license_at = now() where song_id = pg_temp.song(2);
insert into public.radio_plays (kind, track_id, channel_id, starts_at, ends_at)
  select 'song', t.id, 'onus', now() - interval '3 hours', now() - interval '3 hours' + interval '3 min' from public.radio_tracks t;
insert into public.radio_plays (kind, track_id, channel_id, starts_at, ends_at) select 'song', t.id, 'heavy', now() - interval '3 days', now() - interval '3 days' from public.radio_tracks t;
insert into public.radio_plays (kind, track_id, channel_id, starts_at, ends_at) select 'song', t.id, 'rush', now() - interval '1 min', now() + interval '2 min' from public.radio_tracks t limit 1;
insert into public.song_likes (song_id, user_id, created_at) values (pg_temp.song(1), pg_temp.who(9), now()), (pg_temp.song(4), pg_temp.who(9), now()), (pg_temp.song(5), pg_temp.who(9), now()), (pg_temp.song(5), pg_temp.who(8), now());
select pg_temp.ok((select string_agg(x->>'title', ',' order by n) from jsonb_array_elements(public.radio_missed('onus', now() - interval '5 hours')->'songs') with ordinality q(x, n)) = 'a3,a second,b first,a2'
  or (select string_agg(x->>'title', ',' order by n) from jsonb_array_elements(public.radio_missed('onus', now() - interval '5 hours')->'songs') with ordinality q(x, n)) = 'a3,a2,b first,a second', 'the best first, two per artist before a third, hidden and uncleared songs left out');
select pg_temp.ok((public.radio_missed('onus', now() - interval '1 hour')->>'aired')::int = 0, 'only since the time asked for');
select pg_temp.ok((public.radio_missed('heavy', now() - interval '30 days')->>'aired')::int = 0, 'two days back at most');
select pg_temp.ok((public.radio_missed('rush', now() - interval '1 hour')->>'aired')::int = 0, 'the song on now is not missed');
select pg_temp.be(7); insert into public.blocks values (pg_temp.who(7), pg_temp.who(2));
select pg_temp.ok(public.radio_missed('onus', now() - interval '5 hours')::text not like '%b first%', 'not someone you blocked');

-- 3. days
insert into public.profiles (id, handle) values (pg_temp.who(500), 'daysperson'); select pg_temp.be(500);
select pg_temp.ok(public.my_days()->>'total' = '0' and public.my_days()->>'next' = '3', 'nothing yet, three is next');
insert into public.song_likes (song_id, user_id, created_at) values (pg_temp.song(1), pg_temp.who(500), now() - interval '40 days'), (pg_temp.song(2), pg_temp.who(500), now() - interval '40 days');
insert into public.comments (author_id, song_id, body, created_at) values (pg_temp.who(500), pg_temp.song(1), 'hi', now() - interval '10 days');
insert into game_private.items (player, guessed_at) values (pg_temp.who(500), now()), (pg_temp.who(500), null);
select pg_temp.ok(public.my_days()->>'total' = '3' and public.my_days()->>'guess_days' = '1' and public.my_days()->>'next' = '7' and (public.my_days()->>'today')::boolean, 'three days with long gaps are still three days');
select pg_temp.ok(jsonb_array_length(public.my_days()->'week') = 7 and (public.my_days()->'week'->6->>'on')::boolean and not (public.my_days()->'week'->5->>'on')::boolean, 'the week ends today');

-- 4. history
create function pg_temp.heard(n int, sec int, t timestamptz, ch text default null) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('song', pg_temp.song(n), 'seconds', sec, 'at', pg_temp.ms(t), 'channel', ch)) $$;
select pg_temp.ok(public.history_add(pg_temp.heard(1, 100, now())) = 0 and not exists (select 1 from public.listening_days), 'off: nothing is written');
select public.history_set(true);
select pg_temp.ok(public.history_add(pg_temp.heard(1, 100, now() - interval '1 hour')) = 0, 'nothing from before it was on');
select pg_temp.ok(public.history_add(pg_temp.heard(1, 100, now() + interval '1 second')) = 1 and public.history_add(pg_temp.heard(1, 80, now() + interval '1 second')) = 1, 'on: counted');
select pg_temp.ok((select plays = 2 and seconds = 180 from public.listening_days), 'one row a day per song');
select pg_temp.ok(public.history_add(pg_temp.heard(2, 200, now() + interval '1 second', 'onus')) = 1 and public.history_add(pg_temp.heard(2, 5, now() + interval '1 second', 'onus')) = 0, 'under ten seconds is not listening');
select pg_temp.ok(public.history_add('[{"song":"no","seconds":"x"},{"song":3},7,{"song":"10000000-0000-4000-8000-000000000001","seconds":"99; drop"}]') = 0 and public.history_add('"x"') = 0 and public.history_add(null) = 0, 'junk is left out');
select pg_temp.ok(public.history_mine()->'top_songs'->0->>'title' = 'b first' and public.history_mine()->'top_channels'->0->>'id' = 'onus' and public.history_mine()->>'minutes' = '6' and public.history_mine()->>'songs' = '2', 'their own summary');
do $$ begin for i in 1..20 loop perform public.history_add(pg_temp.heard(1, 7200, now() + interval '1 second')); end loop; end $$;
select pg_temp.ok((select sum(seconds) = 86400 from public.listening_days), 'a day has 24 hours');
select public.history_set(false); select pg_temp.ok(public.history_add(pg_temp.heard(1, 100, now())) = 0 and (public.history_mine()->>'kept')::boolean, 'off again: it stops and keeps what was there');
select public.history_clear(); select pg_temp.ok(not (public.history_mine()->>'kept')::boolean, 'and the delete button empties it');
set role authenticated;
select pg_temp.refused('select * from public.listening_days', 'permission denied%', 'nobody reads the table');
reset role; set role anon;
select pg_temp.refused('select public.my_days()', 'permission denied%', 'signed out: no days');
select pg_temp.refused($$select public.history_add('[]')$$, 'permission denied%', 'signed out: no history');
select pg_temp.ok(public.radio_missed('onus', now()) is not null, 'signed out: what you missed works');
reset role;
