-- Checks for 20261226220000_onus_trending_score.sql, run by scripts/trending-score-db-test.sh.
create function pg_temp.p(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.s(n int) returns uuid language sql as $$ select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sig(who int, song int, kind text default 'play') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', case when who = 0 then '' else pg_temp.p(who)::text end, false);
  perform public.note_signal(kind, pg_temp.s(song));
  perform set_config('request.jwt.claim.sub', '', false);
end $$;
create function pg_temp.sc(n int) returns numeric language plpgsql as $$
begin
  update trending_private.state set built_at = null, links_at = null;
  return (select h.score from public.hot_songs(100, 14) h where h.song_id = pg_temp.s(n));
end $$;
create function pg_temp.want(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception '%: got %, wanted %', what, got, wanted; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.clean() returns void language sql as $$
  truncate public.song_likes, public.song_dislikes, public.heat_votes, public.comments, public.reactions, public.playlists, public.playlist_songs, public.follows,
    public.analytics_events, public.radio_plays, trending_private.notes, trending_private.links, trending_private.chart, trending_private.chart_days $$;

-- p1 makes songs 1 to 40 and has 100 followers, so the small artist lift is out of the way until its own check
insert into public.profiles (id, handle) select pg_temp.p(n), 'p' || n from generate_series(1, 400) n;
insert into public.profiles (id, handle, created_at) select pg_temp.p(n), 'new' || n, now() from generate_series(501, 540) n;
insert into public.songs (id, owner_id, title) select pg_temp.s(n), pg_temp.p(1), 'song ' || n from generate_series(1, 40) n;
create function pg_temp.fans() returns void language sql as $$ insert into public.follows select pg_temp.p(n), pg_temp.p(1), now() - interval '20 days' from generate_series(200, 299) n $$;
select pg_temp.fans();

-- the fresh start is off until its own checks, so every weight reads plainly
update trending_private.state set fresh = 0;
select pg_temp.want('nothing ranks before anyone does anything', pg_temp.sc(1), null::numeric);
\echo listening
do $$ begin perform pg_temp.sig(2, 1); end $$;
select pg_temp.want('one play', pg_temp.sc(1), 0.250);
do $$ begin for i in 1..30 loop perform pg_temp.sig(2, 1); end loop; end $$;
select pg_temp.want('thirty more the same day add nothing', pg_temp.sc(1), 0.250);
do $$ begin perform pg_temp.sig(1, 2); perform pg_temp.sig(0, 3); end $$;
select pg_temp.want('the artist''s own play does not count', pg_temp.sc(2), null::numeric);
select pg_temp.want('a signed-out play does not count', pg_temp.sc(3), null::numeric);
insert into public.radio_tracks (song_id, duration_ms) values (pg_temp.s(1), 200000), (pg_temp.s(4), 200000);
do $$ begin perform pg_temp.sig(2, 1, 'finish'); perform pg_temp.sig(3, 4, 'finish'); end $$;
select pg_temp.want('a finish right after pressing play does not count', pg_temp.sc(1), 0.250);
select pg_temp.want('a finish without a play does not count', pg_temp.sc(4), null::numeric);
update trending_private.notes set started = now() - interval '3 minutes';
do $$ begin perform pg_temp.sig(2, 1, 'finish'); end $$;
select pg_temp.want('heard to the end is worth double', pg_temp.sc(1), 0.500);
select pg_temp.want('and is counted as one person', (select play_count * 10 + finish_count from public.hot_songs(100, 14) where song_id = pg_temp.s(1)), 11);
insert into trending_private.notes (song_id, listener, kind, day) select pg_temp.s(5), '\x01', 'play', (now() at time zone 'utc')::date - n from generate_series(0, 1) n;
select pg_temp.want('coming back another day adds a bit', pg_temp.sc(5), round(0.25 + 0.25 * power(0.5, 1/3.0) + 0.25, 3)::numeric);
insert into trending_private.notes (song_id, listener, kind, day) select pg_temp.s(6), '\x01', 'finish', (now() at time zone 'utc')::date - n from generate_series(0, 13) n;
select pg_temp.want('one person every day for two weeks stops at 1.5', pg_temp.sc(6), 1.500);
do $$ begin for i in 10..29 loop perform pg_temp.sig(i, 7); end loop; end $$;
select pg_temp.want('twenty people once each beat one person all the time', pg_temp.sc(7) > pg_temp.sc(6), true);
do $$ begin perform pg_temp.sig(501, 8); end $$;
select pg_temp.want('an account from today counts half', pg_temp.sc(8), 0.125);
insert into trending_private.notes (song_id, listener, kind, day) values (pg_temp.s(8), '\x03', 'play', (now() at time zone 'utc')::date - 15);
select pg_temp.sc(8);
select pg_temp.want('notes older than 14 days are deleted', (select count(*)::int from trending_private.notes where day < (now() at time zone 'utc')::date - 14), 0);

\echo votes
select pg_temp.clean(); select pg_temp.fans();
insert into public.song_likes values (pg_temp.s(1), pg_temp.p(2)), (pg_temp.s(1), pg_temp.p(1));
select pg_temp.want('a like is 1, and the artist''s own is nothing', pg_temp.sc(1), 1.000);
insert into public.heat_votes values (pg_temp.p(2), pg_temp.s(2));
select pg_temp.want('heat is 10', pg_temp.sc(2), 10.000);
insert into public.playlists values (pg_temp.s(90), pg_temp.p(3)), (pg_temp.s(91), pg_temp.p(3)), (pg_temp.s(92), pg_temp.p(1));
insert into public.playlist_songs values (pg_temp.s(90), pg_temp.s(3)), (pg_temp.s(91), pg_temp.s(3)), (pg_temp.s(92), pg_temp.s(4));
select pg_temp.want('in two playlists of one person counts once', pg_temp.sc(3), 3.000);
select pg_temp.want('the artist''s own playlist does not count', pg_temp.sc(4), null::numeric);
insert into public.song_likes values (pg_temp.s(5), pg_temp.p(4));
insert into public.radio_tracks (id, song_id, duration_ms) values (pg_temp.s(95), pg_temp.s(5), 200000);
insert into public.radio_plays (kind, track_id, starts_at, ends_at) values ('song', pg_temp.s(95), now() - interval '1 minute', now() + interval '1 minute');
select pg_temp.want('a like while it is on the radio counts twice', pg_temp.sc(5), 2.000);
insert into public.comments (author_id, song_id) values (pg_temp.p(5), pg_temp.s(6)), (pg_temp.p(5), pg_temp.s(6));
insert into public.comments (author_id, song_id, hidden_at) values (pg_temp.p(6), pg_temp.s(6), now());
select pg_temp.want('comments count once a person, hidden ones not at all', pg_temp.sc(6), 2.000);
insert into public.reactions values ('song', pg_temp.s(7), pg_temp.p(5), 'a'), ('song', pg_temp.s(7), pg_temp.p(5), 'b');
select pg_temp.want('emoji count once a person', pg_temp.sc(7), 0.500);
insert into public.song_likes values (pg_temp.s(8), pg_temp.p(5), now() - interval '3 days');
select pg_temp.want('half after three days', pg_temp.sc(8), 0.500);
insert into public.song_dislikes values (pg_temp.s(9), pg_temp.p(5));
select pg_temp.want('a disliked song does not rank', pg_temp.sc(9), null::numeric);

\echo shares and follows
select pg_temp.clean(); select pg_temp.fans();
do $$ begin perform pg_temp.sig(3, 1, 'share'); perform pg_temp.sig(3, 1, 'share'); perform pg_temp.sig(1, 1, 'share'); end $$;
select pg_temp.want('someone a shared link brought in counts once', pg_temp.sc(1), 1.000);
do $$ begin perform pg_temp.sig(3, 2, 'follow'); end $$;
select pg_temp.want('a follow that did not happen is nothing', pg_temp.sc(2), null::numeric);
insert into public.follows values (pg_temp.p(3), pg_temp.p(1));
do $$ begin perform pg_temp.sig(3, 2, 'follow'); perform pg_temp.sig(3, 3, 'follow'); end $$;
select pg_temp.want('a follow from a song is 2', pg_temp.sc(2), 2.000);
select pg_temp.want('and once for the artist, not again from another song', pg_temp.sc(3), null::numeric);
select pg_temp.want('daily totals hold numbers only', (select plays * 1000 + finishes * 100 + shares * 10 + follows from trending_private.song_days where song_id = pg_temp.s(2)), 1);

\echo fairness
select pg_temp.clean();
insert into public.song_likes values (pg_temp.s(1), pg_temp.p(2));
select pg_temp.want('an artist with no followers gets half more', pg_temp.sc(1), 1.500);
insert into public.follows select pg_temp.p(n), pg_temp.p(1), now() - interval '9 days' from generate_series(200, 249) n;
select pg_temp.want('a quarter more at 50 followers', pg_temp.sc(1), 1.250);
insert into public.follows select pg_temp.p(n), pg_temp.p(1), now() - interval '9 days' from generate_series(250, 299) n;
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(50), pg_temp.p(1), 'brand new', now() - interval '24 hours'), (pg_temp.s(51), pg_temp.p(1), 'two days old', now() - interval '49 hours');
select pg_temp.want('a song nobody touched does not rank, new or not', coalesce(pg_temp.sc(50), pg_temp.sc(51)), null::numeric);
insert into public.song_likes select pg_temp.s(10), pg_temp.p(n) from generate_series(10, 12) n;
insert into public.song_likes select pg_temp.s(11), pg_temp.p(n), now() - interval '4 days' from generate_series(10, 60) n;
insert into public.song_likes select pg_temp.s(11), pg_temp.p(n) from generate_series(70, 72) n;
select pg_temp.want('three likes today on a quiet song: growing fast, half more', pg_temp.sc(10), 4.500);
select pg_temp.want('three likes today on a busy song: no lift', (pg_temp.sc(11) < 51 * power(0.5, 4/3.0) + 3.1), true);
insert into public.song_likes select pg_temp.s(12), pg_temp.p(n) from generate_series(501, 540) n;
insert into public.song_likes select pg_temp.s(13), pg_temp.p(n) from generate_series(501, 506) n;
select pg_temp.want('forty accounts made today: 20 points held to 8.75, half more for growth', pg_temp.sc(12), 13.125);
select pg_temp.want('six real newcomers keep every point', pg_temp.sc(13), 4.500);

-- p20 and p1 use one browser; p21 and p22 another
insert into public.analytics_events (kind, anon_id, user_id) values ('page_view', 'b1', pg_temp.p(20)), ('page_view', 'b1', pg_temp.p(1)), ('page_view', 'b2', pg_temp.p(21)), ('page_view', 'b2', pg_temp.p(22));
insert into public.song_likes values (pg_temp.s(14), pg_temp.p(20)), (pg_temp.s(15), pg_temp.p(21)), (pg_temp.s(15), pg_temp.p(22));
select pg_temp.want('a like from the artist''s other account does not count', pg_temp.sc(14), null::numeric);
select pg_temp.want('two accounts on one browser count as one person', pg_temp.sc(15), 1.000);
do $$ begin perform pg_temp.sig(20, 14); end $$;
select pg_temp.want('nor does its listening', pg_temp.sc(14), null::numeric);
do $$ begin perform public.admin_trending_guard(); raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: only admins see what was left out'; end $$;
select set_config('request.jwt.claim.sub', pg_temp.p(999)::text, false);
select pg_temp.want('the owner sees each vote left out', (select json_array_length(public.admin_trending_guard()->'left_out')), 4);
select pg_temp.want('and the burst', (select public.admin_trending_guard()->'bursts'->0->>'accounts'), '40');
select set_config('request.jwt.claim.sub', '', false);

\echo the artist limit
select pg_temp.clean();
insert into public.songs (id, owner_id, title) select pg_temp.s(1000 + a * 100 + n), pg_temp.p(a), 'a' || a || ' s' || n from generate_series(300, 330) a, generate_series(1, 12) n;
insert into public.song_likes select pg_temp.s(1000 + a * 100 + n), pg_temp.p(u) from generate_series(300, 330) a, generate_series(1, 12) n, generate_series(2, 1 + (331 - a) + (13 - n)) u;
select pg_temp.sc(1) is null;
select pg_temp.want('a full chart has 100 songs', (select count(*)::int from public.hot_songs(100, 14)), 100);
create temp table c as select h.*, row_number() over () as r, s.owner_id from public.hot_songs(100, 14) h join public.songs s on s.id = h.song_id;
select pg_temp.want('at most 2 songs by one artist in the top 20', (select max(n)::int from (select count(*) n from c where r <= 20 group by owner_id) q), 2);
select pg_temp.want('at most 10 in the top 100', (select max(n)::int from (select count(*) n from c group by owner_id) q), 10);
select pg_temp.want('and they are that artist''s most popular', (select array_agg(s.title order by c.r)::text from c join public.songs s on s.id = c.song_id where c.owner_id = pg_temp.p(300) and r <= 20), '{"a300 s1","a300 s2"}');
select pg_temp.want('Home''s 20 are Explore''s first 20', (select array_agg(song_id) from public.hot_songs(20, 14)) = (select array_agg(song_id order by r) from c where r <= 20), true);
delete from public.songs where owner_id not in (pg_temp.p(300), pg_temp.p(301));
select pg_temp.sc(1) is null;
select pg_temp.want('with two artists the chart still fills: 24 songs', (select count(*)::int from public.hot_songs(100, 14)), 24);
select pg_temp.want('and starts with two from each', (select max(n)::int from (select count(*) n from (select * from public.hot_songs(4, 14)) h join public.songs s on s.id = h.song_id group by s.owner_id) q), 2);
update public.songs set hidden_at = now() where id = (select song_id from public.hot_songs(1, 14));
select pg_temp.want('a hidden song is gone at once', (select count(*)::int from public.hot_songs(100, 14)), 23);

\echo genres, length, radio and chart fairness
select pg_temp.clean(); select pg_temp.fans(); delete from public.songs;
insert into public.songs (id, owner_id, title, genres) select pg_temp.s(n), pg_temp.p(1), 'big ' || n, '{Pop}' from generate_series(1, 12) n;
insert into public.songs (id, owner_id, title, genres) select pg_temp.s(n), pg_temp.p(1), 'small ' || n, '{Polka}' from generate_series(21, 32) n;
insert into public.song_likes select pg_temp.s(n), pg_temp.p(u), now() - interval '5 days' from generate_series(1, 12) n, generate_series(10, 49) u;
insert into public.song_likes select pg_temp.s(n), pg_temp.p(u), now() - interval '5 days' from generate_series(21, 32) n, generate_series(10, 13) u;
select pg_temp.want('ten times the crowd is worth less than five times the points', pg_temp.sc(1) / pg_temp.sc(21) between 4 and 5, true);
insert into public.songs (id, owner_id, title) values (pg_temp.s(40), pg_temp.p(1), 'twelve minutes'), (pg_temp.s(41), pg_temp.p(1), 'from the chart'), (pg_temp.s(42), pg_temp.p(1), 'all over the radio'), (pg_temp.s(43), pg_temp.p(1), 'sometimes on the radio');
insert into public.radio_tracks (id, song_id, duration_ms) values (pg_temp.s(140), pg_temp.s(40), 720000), (pg_temp.s(142), pg_temp.s(42), 1000), (pg_temp.s(143), pg_temp.s(43), 1000);
do $$ begin perform pg_temp.sig(2, 40); end $$;
update trending_private.notes set started = now() - interval '3 minutes';
do $$ begin perform pg_temp.sig(2, 40, 'finish'); end $$;
select pg_temp.want('three minutes into a long song counts like the end of a short one', pg_temp.sc(40), 0.500);
do $$ begin perform set_config('request.jwt.claim.sub', pg_temp.p(2)::text, false); perform public.note_signal('play', pg_temp.s(41), true); perform set_config('request.jwt.claim.sub', '', false); end $$;
select pg_temp.want('a play pressed on the chart counts half', pg_temp.sc(41), 0.125);
insert into public.radio_plays (kind, track_id, starts_at, ends_at) select 'song', pg_temp.s(142), now() - n * interval '1 hour', now() - n * interval '1 hour' + interval '3 minutes' from generate_series(1, 29) n;
insert into public.radio_plays (kind, track_id, starts_at, ends_at) values ('song', pg_temp.s(142), now() - interval '1 minute', now() + interval '1 minute'), ('song', pg_temp.s(143), now() - interval '1 minute', now() + interval '1 minute');
insert into public.song_likes values (pg_temp.s(42), pg_temp.p(2)), (pg_temp.s(43), pg_temp.p(2));
select pg_temp.want('a radio like for a song it plays all day is worth less', pg_temp.sc(42) < pg_temp.sc(43), true);

\echo songs that sat unheard
select pg_temp.clean(); select pg_temp.fans(); delete from public.songs; update trending_private.state set fresh = 0.5;
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(1), pg_temp.p(1), 'uploaded today', now() - interval '3 hours'), (pg_temp.s(2), pg_temp.p(1), 'silent for a year', now() - interval '1 year');
insert into public.song_likes select pg_temp.s(n), pg_temp.p(u), now() - interval '2 hours' from generate_series(1, 2) n, generate_series(10, 14) u;
do $$ begin for i in 10..14 loop perform pg_temp.sig(i, 1); perform pg_temp.sig(i, 2); end loop; end $$;
select pg_temp.want('a year of silence costs nothing: same love, same score', pg_temp.sc(2), pg_temp.sc(1));
insert into public.song_dislikes select pg_temp.s(2), pg_temp.p(u), now() - interval '300 days' from generate_series(20, 60) u;
select pg_temp.want('and forty dislikes from back then are forgotten', pg_temp.sc(2), pg_temp.sc(1));
insert into public.song_likes values (pg_temp.s(2), pg_temp.p(15));
select pg_temp.want('one like more and the old song leads', (select song_id from public.hot_songs(1, 14)) is not null and pg_temp.sc(2) > pg_temp.sc(1), true);
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(3), pg_temp.p(1), 'steady', now() - interval '1 year');
insert into public.song_likes select pg_temp.s(3), pg_temp.p(10 + n), now() - n * interval '1 day' from generate_series(0, 13) n;
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(4), pg_temp.p(1), 'steady, no fresh start', now() - interval '1 year');
select pg_temp.want('a song that never went quiet gets no fresh start', (select round(pg_temp.sc(3), 1)), (select round(sum(power(0.5, n / 3.0))::numeric, 1) from generate_series(0, 13) n));

\echo the crowd, and what fills the list
insert into public.analytics_events (kind, anon_id, user_id) select 'page_view', 'crowd' || n, pg_temp.p(n) from generate_series(100, 109) n;
delete from public.song_likes; delete from trending_private.notes;
insert into public.song_likes values (pg_temp.s(1), pg_temp.p(10)), (pg_temp.s(1), pg_temp.p(11)), (pg_temp.s(2), pg_temp.p(10)), (pg_temp.s(2), pg_temp.p(11)), (pg_temp.s(2), pg_temp.p(12));
select pg_temp.want('with 10 people here, two are not enough to chart', pg_temp.sc(1), null::numeric);
select pg_temp.want('three are', pg_temp.sc(2) > 3, true);
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(100 + n), pg_temp.p(1 + n % 2), 'new ' || n, now() - interval '1 day' from generate_series(1, 60) n;
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(200 + n), pg_temp.p(1 + n % 2), 'old ' || n, now() - interval '1 year' from generate_series(1, 60) n;
create temp table nx as select row_number() over () as r, n.song_id, s.title, s.owner_id, s.created_at < now() - interval '7 days' as old from public.chart_next(20) n join public.songs s on s.id = n.song_id;
select pg_temp.want('the song closest to charting comes first', (select title from nx where r = 1), 'uploaded today');
select pg_temp.want('half of the rest are old songs hardly anyone heard', (select count(*)::int from nx where r > 1 and old) between 9 and 10, true);
select pg_temp.want('artists take turns', (select count(*)::int from nx where r > 1 and owner_id = pg_temp.p(1)) between 8 and 11, true);
select pg_temp.want('ranked songs are not repeated there', (select count(*)::int from nx where song_id = pg_temp.s(2)), 0);
delete from public.songs where id in (select pg_temp.s(n) from generate_series(1, 4) n);
insert into public.songs (id, owner_id, title) select pg_temp.s(1000 + a * 100 + n), pg_temp.p(a), 'a' || a || ' s' || n from generate_series(300, 301) a, generate_series(1, 12) n;
insert into public.song_likes select pg_temp.s(1000 + a * 100 + n), pg_temp.p(u) from generate_series(300, 301) a, generate_series(1, 12) n, generate_series(2, 5) u;
select pg_temp.sc(1) is null;

\echo days and doors
truncate trending_private.chart_days;
update trending_private.state set built_day = built_day - 1, built_at = null;
select count(*) > 0 from public.hot_songs(20, 14);
select pg_temp.want('yesterday''s chart is kept', (select count(*)::int from trending_private.chart_days), 24);
do $$ begin perform pg_temp.sig(2, 1301); perform pg_temp.sig(2, 1302); end $$;
insert into public.songs (id, owner_id, title) values (pg_temp.s(70), pg_temp.p(1), 'x'), (pg_temp.s(71), pg_temp.p(1), 'y');
do $$ begin perform pg_temp.sig(2, 70); perform pg_temp.sig(2, 71); end $$;
select pg_temp.want('the same person has another code on another song', (select count(distinct listener)::int from trending_private.notes where song_id in (pg_temp.s(70), pg_temp.s(71))), 2);
select pg_temp.want('no code holds a person''s id', (select count(*)::int from trending_private.notes n join public.profiles p on position(uuid_send(p.id) in n.listener) > 0), 0);
set role anon;
select pg_temp.want('signed-out people can read the chart', (select count(*) > 0 from public.hot_songs(20, 14)), true);
do $$ begin perform 1 from trending_private.notes; raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: nobody signed out can read listening'; end $$;
do $$ begin perform public.note_signal('play', null); raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: nobody signed out can send listening'; end $$;
reset role; set role authenticated;
do $$ begin perform 1 from trending_private.notes; raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: nobody signed in can read listening'; end $$;
do $$ begin perform trending_private.rebuild(); raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: nobody can run the inside parts'; end $$;
reset role;
