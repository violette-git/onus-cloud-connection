\set ON_ERROR_STOP 1
create function pg_temp.be(n int) returns void language sql as $$ select set_config('request.uid', '00000000-0000-4000-8000-' || lpad(n::text, 12, '0'), false) $$;
create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function pg_temp.refused(p_sql text, p_like text, p_what text) returns void language plpgsql as $$ begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'FAILED: % said "%"', p_what, sqlerrm; end if; raise notice 'ok: %', p_what; return; end;
  raise exception 'FAILED: % went through', p_what; end $$;
create function pg_temp.w(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.s(n int) returns uuid language sql as $$ select ('70000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.l(n int) returns uuid language sql as $$ select ('80000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into public.profiles (id, handle, display_name) select pg_temp.w(n), 'tool' || n, 'Tool ' || n from generate_series(701, 712) n;
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(1), pg_temp.w(701), 'mine one', now() - interval '3 day'), (pg_temp.s(2), pg_temp.w(701), 'mine two', now() - interval '2 day'), (pg_temp.s(3), pg_temp.w(701), 'mine three', now() - interval '1 day'), (pg_temp.s(4), pg_temp.w(702), 'theirs', now());
insert into public.radio_tracks (song_id, r2_key, duration_ms, paid_download_confirmed_at, stream_license_at) values (pg_temp.s(1), 'k1', 100000, now(), now()), (pg_temp.s(2), 'k2', 90000, now(), now()), (pg_temp.s(3), 'k3', 1, now(), null);

-- 1. albums
insert into public.playlists (id, owner_id, title, kind, released_on, cover_song_id) values (pg_temp.l(1), pg_temp.w(701), 'Album', 'album', '2026-12-01', pg_temp.s(1));
insert into public.playlist_songs values (pg_temp.l(1), pg_temp.s(1), 1), (pg_temp.l(1), pg_temp.s(2), 2);
select pg_temp.refused($$insert into public.playlist_songs values (pg_temp.l(1), pg_temp.s(4), 3)$$, 'An album holds your own%', 'no songs of others on an album');
select pg_temp.refused($$update public.playlist_songs set song_id = pg_temp.s(4) where playlist_id = pg_temp.l(1) and position = 1$$, 'An album holds your own%', 'nor swapped in');
insert into public.playlists (id, owner_id, title) values (pg_temp.l(2), pg_temp.w(701), 'List'); insert into public.playlist_songs values (pg_temp.l(2), pg_temp.s(4), 1);
select pg_temp.refused($$update public.playlists set kind = 'album' where id = pg_temp.l(2)$$, '%Take the others out first', 'a mixed playlist cannot turn into an album');
select pg_temp.refused($$update public.playlists set cover_song_id = pg_temp.s(4) where id = pg_temp.l(1)$$, 'Pick the cover%', 'the cover is your own');
update public.playlists set released_on = '2026-01-01' where id = pg_temp.l(2);
select pg_temp.ok((select released_on is null and kind = 'playlist' from public.playlists where id = pg_temp.l(2)), 'a playlist has no release day');
delete from public.songs where id = pg_temp.s(3);
select pg_temp.ok((select count(*) = 2 from public.playlist_songs where playlist_id = pg_temp.l(1)), 'the album stays');

-- 2. press kit
select pg_temp.be(701);
select pg_temp.ok((public.press_kit('tool701')->>'mine')::boolean and not (public.press_kit('tool701')->>'live')::boolean, 'its artist sees it before it is on');
select public.press_kit_save(false, ' One line ', 'About', 'me@example.com', array[pg_temp.s(2), pg_temp.s(4), pg_temp.s(1)]);
select pg_temp.be(702); select pg_temp.ok(public.press_kit('tool701') is null, 'nobody else does');
select pg_temp.be(701); select public.press_kit_save(true, ' One line ', 'About', 'me@example.com', array[pg_temp.s(2), pg_temp.s(4), pg_temp.s(1)]);
select pg_temp.be(702);
select pg_temp.ok(public.press_kit('TOOL701')->>'one_line' = 'One line' and public.press_kit('tool701')->'songs'->0->>'title' = 'mine two' and jsonb_array_length(public.press_kit('tool701')->'songs') = 2, 'on: the picked songs in order, not someone else''s');
select pg_temp.ok(public.press_kit('tool701')->>'aired' is null, 'a small radio count stays out');
insert into public.blocks values (pg_temp.w(701), pg_temp.w(703)); select pg_temp.be(703);
select pg_temp.ok(public.press_kit('tool701') is null, 'not someone they blocked');
select pg_temp.be(701); select public.press_kit_save(true, null, null, null, null);
select pg_temp.ok(jsonb_array_length(public.press_kit('tool701')->'songs') = 2 and public.press_kit('tool701')->'songs'->0->>'title' = 'mine two', 'nothing picked: the newest');
select pg_temp.refused($$select public.press_kit_save(true, repeat('x', 141), null, null, null)$$, '%press_kits_one_line_check%', 'one line is one line');

-- 3. versions
select pg_temp.refused($$select public.version_start(pg_temp.s(1), pg_temp.s(4))$$, 'Both versions have to be your own%', 'only your own');
select pg_temp.refused($$select public.version_start(pg_temp.s(1), pg_temp.s(1))$$, 'Pick two%', 'two different ones');
insert into public.songs (id, owner_id, title) values (pg_temp.s(5), pg_temp.w(701), 'no file');
select pg_temp.refused($$select public.version_start(pg_temp.s(1), pg_temp.s(5))$$, '%need an audio file%', 'both need a file');
create temp table t as select public.version_start(pg_temp.s(1), pg_temp.s(2)) id;
select pg_temp.refused('select public.version_vote((select id from t), ''a'')', 'This one is yours', 'not your own vote');
select pg_temp.be(702);
select pg_temp.ok(public.version_get((select id from t))::text !~ 'mine (one|two)' and public.version_get((select id from t))->'sides'->0->>'song' is null, 'no names before a pick');
select pg_temp.ok(jsonb_array_length(public.version_list()->'open') = 1 and public.version_list()::text !~ 'mine (one|two)', 'nor in the list');
select pg_temp.refused('select public.version_vote((select id from t), ''c'')', 'Pick a version', 'a or b');
select pg_temp.refused('select public.version_vote((select id from t), ''a'', array[''rude''])', '%version_votes_why_check%', 'reasons come from the list');
select pg_temp.ok(public.version_vote((select id from t), 'a', array['beat', 'mix'])->>'pick' = 'a', 'a pick goes in');
select pg_temp.ok(public.version_get((select id from t))::text ~ 'mine one' and public.version_get((select id from t))->>'result' is null, 'after a pick the names show, the score not yet');
select pg_temp.ok(public.version_vote((select id from t), 'b')->>'pick' = 'a', 'a pick is for good');
do $$ begin for n in 704..707 loop perform pg_temp.be(n); perform public.version_vote((select id from t), case when n = 704 then 'b' else 'a' end); end loop; end $$;
select pg_temp.ok(public.version_get((select id from t))->'result' = '{"a": 4, "b": 1}' and public.version_get((select id from t))->>'why' is null, 'from five picks on everyone sees the share');
select pg_temp.ok((select count(distinct public.version_flip((select id from t), pg_temp.w(n))) = 2 from generate_series(701, 712) n), 'the first side differs between people');
select pg_temp.be(703); select pg_temp.ok(public.version_get((select id from t)) is null and jsonb_array_length(public.version_list()->'open') = 0, 'not for someone they blocked');
select pg_temp.refused('select public.version_close((select id from t))', 'This test is not running', 'only its artist closes it');
select pg_temp.be(701);
select pg_temp.ok(public.version_get((select id from t))->'why' = '{"a:beat": 1, "a:mix": 1}' and public.version_get((select id from t))->>'votes' = '5', 'the artist sees why');
select public.version_start(pg_temp.s(1), pg_temp.s(2)), public.version_start(pg_temp.s(2), pg_temp.s(1));
select pg_temp.refused('select public.version_start(pg_temp.s(1), pg_temp.s(2))', 'You have three running%', 'three at a time');
select pg_temp.ok(not (public.version_close((select id from t))->>'open')::boolean, 'closed');
select pg_temp.be(708); select pg_temp.refused('select public.version_vote((select id from t), ''a'')', 'This test is over', 'no picks after that');
select set_config('request.uid', '', false); select pg_temp.ok(public.version_get((select id from t)) is not null, 'signed out people can look');

-- 4. numbers
insert into public.analytics_events (kind, song_id, props) select 'song_play', pg_temp.s(1), '{"player":"file"}' from generate_series(1, 7);
insert into public.analytics_events (kind, song_id, props) select 'song_play', pg_temp.s(2), '{"player":"embed"}' from generate_series(1, 3);
insert into public.analytics_events (kind, song_id, at) select 'song_play', pg_temp.s(1), now() - interval '20 days' from generate_series(1, 9);
insert into public.analytics_events (kind, song_id) select 'song_play', pg_temp.s(4) from generate_series(1, 50);
insert into public.song_likes (song_id, user_id) values (pg_temp.s(1), pg_temp.w(702));
insert into public.playlists (id, owner_id, title) values (pg_temp.l(3), pg_temp.w(702), 'Fan'); insert into public.playlist_songs values (pg_temp.l(3), pg_temp.s(1), 1);
insert into public.radio_plays (kind, track_id, channel_id, starts_at, ends_at) select 'song', t.id, 'onus', now() - interval '1 hour', now() from public.radio_tracks t where t.song_id = pg_temp.s(1);
insert into public.radio_plays (kind, track_id, channel_id, starts_at, ends_at) select 'song', t.id, 'onus', now() + interval '1 hour', now() + interval '2 hour' from public.radio_tracks t where t.song_id = pg_temp.s(1);
select pg_temp.be(701);
select pg_temp.ok(public.my_stats(7)->>'plays' = '10' and public.my_stats(30)->>'plays' = '19', 'your own songs only, in the days asked for');
select pg_temp.ok(public.my_stats(7)->'where' = '{"onus": 7, "other": 0, "sites": -1}', 'one to four is only a few');
select pg_temp.ok((select x->>'plays' = '-1' and x->>'title' = 'mine two' from jsonb_array_elements(public.my_stats(7)->'songs') x where x->>'id' = pg_temp.s(2)::text), 'for a song too');
select pg_temp.ok(public.my_stats(7)->>'aired' = '1' and public.my_stats(7)->>'likes' = '1' and public.my_stats(7)->>'kept' = '1', 'spins so far, likes, and lists of other people');
select pg_temp.ok(jsonb_array_length(public.my_stats(7)->'by_day') = 7 and public.my_stats(7)->'by_day'->6->>'n' = '10' and public.my_stats(12345)->>'days' = '30', 'a bar for each day');
select set_config('request.uid', '', false); select pg_temp.refused('select public.my_stats(7)', 'Sign in first', 'only signed in');
set role authenticated;
select pg_temp.refused('select * from public.version_votes', 'permission denied%', 'nobody reads the picks');
select pg_temp.refused('select * from public.press_kits', 'permission denied%', 'or the kits');
reset role; set role anon;
select pg_temp.refused('select public.version_vote(gen_random_uuid(), ''a'')', 'permission denied%', 'signed out people cannot pick');
reset role;
