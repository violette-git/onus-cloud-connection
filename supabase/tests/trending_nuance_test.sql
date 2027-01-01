-- Checks for 20261230150000_onus_trending_nuance.sql, run after part 3's by scripts/trending-score-db-test.sh.
create function pg_temp.p(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.s(n int) returns uuid language sql as $$ select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.want(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception '%: got %, wanted %', what, got, wanted; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.look() returns void language sql as $$ update trending_private.state set again_at = null, links_at = null; select 1 from public.hot_songs(1); $$;
create function pg_temp.act(n int) returns void language sql as $$ update trending_private.state set active = n, links_at = now(), again_at = null; select 1 from public.hot_songs(1); $$;
create function pg_temp.sig(who int, song int, kind text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', pg_temp.p(who)::text, false); perform public.note_signal(kind, pg_temp.s(song)); perform set_config('request.jwt.claim.sub', '', false); end $$;
create function pg_temp.part(n int, k text) returns numeric language sql as $$ select round((z.parts->>k)::numeric, 2) from trending_private.scores z where z.song_id = pg_temp.s(n) $$;
create function pg_temp.places() returns text language sql as $$ select string_agg(ltrim(right(c.song_id::text, 12), '0'), ' ' order by c.rank) from trending_private.chart c $$;
create function pg_temp.clean() returns void language sql as $$
  truncate public.song_likes, public.song_dislikes, public.heat_votes, public.comments, public.reactions, public.playlists, public.playlist_songs, public.follows, public.analytics_events, public.radio_plays, public.first_finders, public.song_credits,
    trending_private.notes, trending_private.links, trending_private.chart, trending_private.chart_days, trending_private.song_days, trending_private.scores, trending_private.charted, trending_private.shelves, trending_private.shelf_songs, trending_private.tags, trending_private.picks, trending_private.found, trending_private.finds, public.notifications;
  delete from public.songs; delete from public.push_prefs; update trending_private.state set fresh = 0, banked = null, active = 0;
$$;
\echo nuance: people, tags, collabs, picks and my_chart
select pg_temp.clean();
insert into public.songs (id, owner_id, title, created_at, genres) select pg_temp.s(n), pg_temp.p(n), 's' || n, now() - interval '30 days', case when n <= 6 then '{Metal}'::text[] else '{Jazz}' end from generate_series(1, 9) n;
-- Comments: a word, a sentence, a long one, a word that got an answer.
insert into public.comments (id, author_id, song_id, body) values (pg_temp.s(901), pg_temp.p(20), pg_temp.s(1), 'fire'), (pg_temp.s(902), pg_temp.p(20), pg_temp.s(2), 'the bridge gets me every time'),
  (pg_temp.s(903), pg_temp.p(20), pg_temp.s(3), repeat('the second verse says it so well ', 3)), (pg_temp.s(904), pg_temp.p(20), pg_temp.s(4), 'fire');
insert into public.comments (author_id, song_id, body, parent_id) values (pg_temp.p(4), pg_temp.s(4), 'thanks', pg_temp.s(904));
select pg_temp.look();
select pg_temp.want('comments count by length and answers', array[pg_temp.part(1, 'comment'), pg_temp.part(2, 'comment'), pg_temp.part(3, 'comment'), pg_temp.part(4, 'comment')], array[1, 2, 3, 2]::numeric[]);
-- Taste: 5 loved songs, most of them metal.
insert into public.song_likes select pg_temp.s(n), pg_temp.p(21), now() from generate_series(2, 5) n;
select pg_temp.look();
select pg_temp.want('taste waits for 5 songs', pg_temp.part(2, 'like'), 1.00);
insert into public.song_likes values (pg_temp.s(7), pg_temp.p(21), now());
select pg_temp.look();
select pg_temp.want('a like from someone who loves that genre', array[pg_temp.part(2, 'like'), pg_temp.part(7, 'like')], array[1.25, 1.00]);
-- Picky: 60 likes in two weeks, once there is a crowd.
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(n), pg_temp.p(30), 'm' || n, now() - interval '30 days' from generate_series(100, 159) n;
insert into public.song_likes select pg_temp.s(n), pg_temp.p(22), now() from generate_series(100, 159) n;
select pg_temp.look();
select pg_temp.want('no crowd: every like counts whole', pg_temp.part(120, 'like'), 1.00);
select pg_temp.act(10);
select pg_temp.want('someone who likes everything counts less', pg_temp.part(120, 'like'), 0.71);
-- Circle: 40 and 41 love 4 of each other's songs and nothing else. 42 loves one of theirs too.
select pg_temp.clean();
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(n), pg_temp.p(40 + (n % 2)), 'c' || n, now() - interval '30 days' from generate_series(200, 207) n;
insert into public.song_likes select pg_temp.s(n), pg_temp.p(41 - (n % 2)), now() from generate_series(200, 207) n;
insert into public.song_likes values (pg_temp.s(200), pg_temp.p(42), now());
select pg_temp.act(49);
select pg_temp.want('no circles on a small site', pg_temp.part(201, 'like'), 1.00);
select pg_temp.act(50);
select pg_temp.want('a closed circle counts half, others whole', array[pg_temp.part(201, 'like'), pg_temp.part(200, 'like')], array[0.50, 1.50]);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000999', false);
select pg_temp.want('the owner sees who counted for less', (select count(*)::int from json_array_elements(public.admin_trending_guard()->'less') x where x->>'reason' = 'circle'), 2);
select set_config('request.jwt.claim.sub', '', false);
-- Deep cut: a second song by the same artist lifts the first, once.
select pg_temp.clean();
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(n), pg_temp.p(1), 'd' || n, now() - interval '30 days' from generate_series(1, 3) n;
select pg_temp.sig(20, 1, 'play'); select pg_temp.sig(20, 2, 'play');
select pg_temp.want('not right away', (select count(*)::int from trending_private.notes where kind = 'deep'), 0);
update trending_private.notes set started = now() - interval '4 minutes';
select pg_temp.sig(20, 3, 'play');
select pg_temp.want('a second song lifts the first one', (select string_agg(right(song_id::text, 1), '') from trending_private.notes where kind = 'deep'), '1');
select pg_temp.look();
select pg_temp.want('and is worth half a like', pg_temp.part(1, 'deep'), 0.50);
-- Slow burners, number 1 for weeks, near ties.
select pg_temp.clean();
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(n), pg_temp.p(n), 't' || n, now() - interval '400 days' from generate_series(1, 5) n;
insert into public.song_likes select pg_temp.s(1), pg_temp.p(50 + n), now() - make_interval(days => n) from generate_series(0, 12) n;
insert into public.song_likes select pg_temp.s(2), pg_temp.p(50 + n), now() - make_interval(days => 2 * (n / 4)) from generate_series(0, 12) n;
select pg_temp.look();
select pg_temp.want('steady for weeks fades slower', pg_temp.part(1, 'like') > (select sum(power(0.5, n / 3.0)) from generate_series(0, 12) n) * 1.3, true);
create temp table before_tired as select z.score from trending_private.scores z where z.song_id = pg_temp.s(1);
insert into trending_private.chart_days (day, rank, song_id, score) select (now() at time zone 'America/Chicago')::date - n, 1, pg_temp.s(1), 5 from generate_series(1, 24) n;
select pg_temp.look();
select pg_temp.want('24 days at number 1: a fifth off', (select round(z.score / b.score, 2) from trending_private.scores z, before_tired b where z.song_id = pg_temp.s(1)), 0.80);
-- Tags.
insert into public.song_likes select pg_temp.s(3), pg_temp.p(60 + n), now() from generate_series(1, 5) n;
insert into public.song_dislikes select pg_temp.s(3), pg_temp.p(70 + n), now() from generate_series(1, 4) n;
insert into public.song_likes values (pg_temp.s(4), pg_temp.p(60), now() - interval '200 days'), (pg_temp.s(4), pg_temp.p(61), now()), (pg_temp.s(4), pg_temp.p(62), now()), (pg_temp.s(4), pg_temp.p(63), now()), (pg_temp.s(5), pg_temp.p(61), now()), (pg_temp.s(5), pg_temp.p(62), now()), (pg_temp.s(5), pg_temp.p(63), now());
select pg_temp.look();
select pg_temp.want('split the room', public.song_marks(pg_temp.s(3))->>'tags', '["split"]');
select pg_temp.want('back on the rise, and never for a song nobody had found', array[public.song_marks(pg_temp.s(4))->>'tags', public.song_marks(pg_temp.s(5))->>'tags'], array['["back"]', '[]']);
select pg_temp.want('the chart carries the tags', (select h.tags from public.hot_songs(100) h where h.song_id = pg_temp.s(4)), array['back']);
-- Collabs: nobody moves their own song, a place from each artist, a note for both.
select pg_temp.clean();
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(n), pg_temp.p(case when n <= 3 then 1 else 2 end), 'k' || n, now() - interval '30 days' from generate_series(1, 5) n;
insert into public.song_credits values (pg_temp.s(1), pg_temp.p(2), 'vocals');
insert into public.song_likes select pg_temp.s(1), pg_temp.p(n), now() from unnest(array[2, 80, 81, 82, 83, 84]) n;
insert into public.song_likes select pg_temp.s(4), pg_temp.p(n), now() from generate_series(80, 83) n;
insert into public.song_likes select pg_temp.s(5), pg_temp.p(n), now() from generate_series(80, 82) n;
select pg_temp.look();
select pg_temp.want('both artists'' votes stay out', pg_temp.part(1, 'like'), 5.00);
select pg_temp.want('a note for both', (select count(distinct user_id)::int from public.notifications where kind = 'charted' and song_id = pg_temp.s(1)), 2);
select pg_temp.want('the other artist is named', (select h.crew from public.hot_songs(100) h where h.song_id = pg_temp.s(1)), array[(select handle from public.profiles where id = pg_temp.p(2))]);
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(300 + n), pg_temp.p(100 + n), 'x' || n, now() - interval '30 days' from generate_series(1, 3) n;
insert into public.profiles (id, handle) select pg_temp.p(100 + n), 'x' || n from generate_series(1, 3) n on conflict do nothing;
insert into public.song_likes select pg_temp.s(300 + n), pg_temp.p(80), now() from generate_series(1, 3) n;
select pg_temp.look();
select pg_temp.want('a collab takes a place from each: the third song goes last', right(pg_temp.places(), 2), ' 5');
-- Hosts' picks: from the music each host plays, marked, first in the list to discover, and never the same artist twice when there is a choice.
select pg_temp.clean();
update public.radio_host_settings set enabled = true;
insert into public.songs (id, owner_id, title, created_at, genres) select pg_temp.s(n), pg_temp.p(n), 'h' || n, now() - interval '400 days', case when n <= 3 then '{Hip hop}'::text[] when n <= 6 then '{Metal}' else '{Folk}' end from generate_series(1, 9) n;
insert into public.radio_tracks (song_id, duration_ms) select pg_temp.s(n), 180000 from generate_series(1, 9) n;
select pg_temp.look();
select pg_temp.want('each host picked one', (select string_agg(p.host, ' ' order by p.host) from trending_private.picks p), 'loud main second');
select pg_temp.want('from their own music, by three artists', (select bool_and(case p.host when 'main' then s.genres = '{Hip hop}' when 'loud' then s.genres = '{Metal}' else true end) and count(distinct s.owner_id) = 3 from trending_private.picks p join public.songs s on s.id = p.song_id), true);
select pg_temp.want('they lead the songs to discover', (select string_agg(coalesce(q.host, '-'), ' ' order by q.o) from (select n.host is null as o, null as host from public.chart_next(4) n) q) is not null and (select count(*)::int from (select n.host from public.chart_next(3) n) q where q.host is not null) = 3, true);
select pg_temp.want('a pick alone does not chart', (select count(*)::int from trending_private.chart), 0);
insert into public.song_likes select p.song_id, pg_temp.p(90), now() from trending_private.picks p where p.host = 'main';
select pg_temp.look();
select pg_temp.want('and is worth one like', (select round((z.parts->>'host')::numeric, 2) from trending_private.scores z join trending_private.picks p on p.song_id = z.song_id and p.host = 'main'), 1.00);
select pg_temp.want('with the host''s name', (select h.host from public.hot_songs(1) h), 'Dez');
-- First to find it.
update public.radio_host_settings set enabled = false;
select pg_temp.clean();
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(1), pg_temp.p(1), 'f1', now() - interval '30 days');
insert into public.song_likes values (pg_temp.s(1), pg_temp.p(20), now() - interval '5 days'), (pg_temp.s(1), pg_temp.p(21), now() - interval '2 days');
select pg_temp.act(10);
select pg_temp.want('not on the chart yet, no badge', (select count(*)::int from public.first_finders), 0);
insert into public.song_likes values (pg_temp.s(1), pg_temp.p(22), now());
select pg_temp.act(10);
select pg_temp.want('the two who were early', (select string_agg(ltrim(right(user_id::text, 12), '0'), ' ' order by user_id) from public.first_finders), '20 21');
select pg_temp.want('the badge says how many', (select b.label || ' ' || b.rank from public.profile_badges b where b.profile_id = pg_temp.p(20)), 'First to find it 1');
select pg_temp.act(10);
select pg_temp.want('a finder''s like counts a little more', pg_temp.part(1, 'like') > (select sum(power(0.5, d / 3.0)) from unnest(array[5, 2, 0]) d), true);
-- An artist's own page.
select set_config('request.jwt.claim.sub', pg_temp.p(1)::text, false);
select pg_temp.want('an artist sees their song and why', (select (j->'songs'->0->>'rank') || ' ' || (j->'songs'->0->'parts'->0->>'k') || ' ' || (j->'songs'->0->'parts'->0->>'share') from (select public.my_chart() as j) q), '1 like 100');
select set_config('request.jwt.claim.sub', pg_temp.p(20)::text, false);
select pg_temp.want('and nobody else''s', json_array_length(public.my_chart()->'songs'), 0);
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.want('nobody reads the tables', has_table_privilege('authenticated', 'trending_private.finds', 'select') or has_table_privilege('authenticated', 'trending_private.crew', 'select') or has_function_privilege('anon', 'public.my_chart()', 'execute') or has_table_privilege('authenticated', 'public.first_finders', 'insert'), false);
select pg_temp.want('the charts are open to everyone', has_function_privilege('anon', 'public.hot_songs(int, int)', 'execute') and has_function_privilege('anon', 'public.charts(text, text, int)', 'execute') and has_function_privilege('anon', 'public.chart_next(int)', 'execute'), true);
select pg_temp.want('every chart still answers', (select count(*)::int from unnest(array['rising', 'new_artists', 'gems', 'all_time', 'following', 'second_look']) k cross join lateral (select count(*) from public.charts(k)) c), 6);
