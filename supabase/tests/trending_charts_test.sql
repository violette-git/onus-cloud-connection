-- Checks for 20261230060000_onus_trending_charts.sql, run after the score's by scripts/trending-score-db-test.sh.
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
  update trending_private.state set again_at = null, links_at = null;
  return (select h.score from public.hot_songs(100, 14) h where h.song_id = pg_temp.s(n));
end $$;
create function pg_temp.want(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception '%: got %, wanted %', what, got, wanted; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.clean() returns void language sql as $$
  truncate public.song_likes, public.song_dislikes, public.heat_votes, public.comments, public.reactions, public.playlists, public.playlist_songs, public.follows,
    public.analytics_events, public.radio_plays, trending_private.notes, trending_private.links, trending_private.chart, trending_private.chart_days $$;

create function pg_temp.ch(k text, ky text default '', who int default 0) returns text language plpgsql as $$
declare v text;
begin
  update trending_private.state set again_at = null, links_at = null; delete from trending_private.shelves;
  perform set_config('request.jwt.claim.sub', case when who = 0 then '' else pg_temp.p(who)::text end, false);
  select string_agg(ltrim(right(c.song_id::text, 12), '0') || case when c.ranked then '' else '?' end, ' ') into v from public.charts(k, ky, 100) c;
  perform set_config('request.jwt.claim.sub', '', false);
  return v;
end $$;
\echo more charts
select pg_temp.clean(); truncate trending_private.song_days, trending_private.scores; delete from public.songs; delete from public.radio_tracks;
update trending_private.state set fresh = 0, banked = null;
update public.profiles set created_at = now() - interval '400 days' where handle like 'p%';
-- p1 is an old artist (songs 1 to 9), p2 and p3 are new ones
insert into public.songs (id, owner_id, title, genres, created_at) select pg_temp.s(n), pg_temp.p(1), 's' || n, case when n <= 4 then '{Rock}'::text[] else '{Hip hop}' end, now() - interval '300 days' + n * interval '1 day' from generate_series(1, 9) n;
insert into public.songs (id, owner_id, title, genres, created_at) select pg_temp.s(20 + n), pg_temp.p(2), 'n' || n, '{Pop}', now() - interval '10 days' + n * interval '1 hour' from generate_series(1, 5) n;
insert into public.songs (id, owner_id, title, genres, created_at, ai_level) values (pg_temp.s(31), pg_temp.p(3), 'm', '{Metal}', now() - interval '2 days', 'no_ai');
-- song 1: 6 likes ten days ago and one now; song 2: 3 likes today; song 3: 20 likes 100 days ago
insert into public.song_likes select pg_temp.s(1), pg_temp.p(n), now() - interval '10 days' from generate_series(10, 15) n;
insert into public.song_likes values (pg_temp.s(1), pg_temp.p(16), now());
insert into public.song_likes select pg_temp.s(2), pg_temp.p(n), now() from generate_series(10, 12) n;
insert into public.song_likes select pg_temp.s(3), pg_temp.p(n), now() - interval '100 days' from generate_series(10, 29) n;
insert into public.song_likes values (pg_temp.s(25), pg_temp.p(10), now()), (pg_temp.s(22), pg_temp.p(10), now() - interval '3 days');
select pg_temp.want('rising: the biggest jump over its own usual day comes first', left(pg_temp.ch('rising'), 2), '2 ');
select pg_temp.want('rising: a song that got nothing today is not there', pg_temp.ch('rising') ~ '(^| )(3|22)( |$)', false);
select pg_temp.want('a channel: its genres only, ranked, then hardly heard ones', pg_temp.ch('genre', 'heavy') ~ '^2 1 (3|4|31)\? (3|4|31)\? (3|4|31)\?$', true);
select pg_temp.want('the Human channel goes by the artist''s label', pg_temp.ch('genre', 'human'), '31?');
select pg_temp.want('a channel that does not exist has nothing', pg_temp.ch('genre', 'nope'), null::text);
select pg_temp.want('new artists: one place each, from the first 3 songs, then the undiscovered', pg_temp.ch('new_artists'), '22 31?');
select pg_temp.want('all time: old love counts in full', left(pg_temp.ch('all_time'), 4), '3 1 ');
select pg_temp.want('this month counts only this month', pg_temp.ch('month', to_char(now() at time zone 'America/Chicago', 'YYYY-MM')) ~ '(^| )3( |$)', false);
select pg_temp.want('the month of the old likes', pg_temp.ch('month', to_char((now() - interval '100 days') at time zone 'America/Chicago', 'YYYY-MM')), '3');
select pg_temp.want('a month before ONUS has nothing, and leaves nothing behind', pg_temp.ch('month', '2020-01'), null::text);
select pg_temp.want('no shelf for it', (select count(*)::int from trending_private.shelves where key = '2020-01'), 0);
select pg_temp.want('signed out, Following is empty', pg_temp.ch('following'), null::text);
insert into public.follows values (pg_temp.p(50), pg_temp.p(16), now()), (pg_temp.p(50), pg_temp.p(3), now());
select pg_temp.want('Following: what they liked, then their newest songs', pg_temp.ch('following', '', 50), '1 31?');
insert into trending_private.chart_days values (current_date - 8, 1, pg_temp.s(4), 3), (current_date - 8, 2, pg_temp.s(5), 2), (current_date - 8, 3, pg_temp.s(6), 1);
select pg_temp.want('a past week in its own order', pg_temp.ch('week', (current_date - 8)::text), '4 5 6');
select pg_temp.want('the menu lists it', (select json_array_length(public.charts_menu() -> 'weeks')) >= 1, true);
select pg_temp.want('and only channels that have songs', (select string_agg(x ->> 'name', ' ') from json_array_elements(public.charts_menu() -> 'channels') x), 'Heavy Beats Human');
-- gems: loved by few and heard by few, not on the chart now
insert into public.song_likes select pg_temp.s(8), pg_temp.p(n), now() - interval '40 days' from generate_series(60, 62) n;
insert into public.song_likes select pg_temp.s(9), pg_temp.p(n), now() - interval '40 days' from generate_series(60, 62) n;
insert into trending_private.song_days (song_id, day, plays) values (pg_temp.s(9), current_date - 30, 25);
select pg_temp.want('gems: more love for each listen comes first, no song loved by many', pg_temp.ch('gems'), '8 9');
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(100 + n), pg_temp.p(1 + n % 3), 'q' || n, now() - interval '200 days' from generate_series(1, 45) n;
insert into public.song_likes select pg_temp.s(100 + n), pg_temp.p(70), now() - interval '90 days' from generate_series(1, 45) n where n % 3 = 0;
delete from trending_private.shelves;
create temp table look as select row_number() over () as n, c.* from public.charts('second_look') c; -- a fresh shelf
select pg_temp.want('Second look: 12 songs, none ranked', (select count(*)::int * 10 + count(*) filter (where ranked)::int from look), 120);
select pg_temp.want('none from the chart or its list of the day', (select count(*)::int from look where song_id in (select song_id from trending_private.chart union select song_id from public.chart_next(20))), 0);
select pg_temp.want('loved ones first, artists by turns', (select count(distinct s.owner_id)::int from look l join public.songs s on s.id = l.song_id where l.n <= 3), 3);
-- banking: a year-old listening total stays when the notes are gone, and is never counted twice
select pg_temp.clean(); truncate trending_private.song_days; update trending_private.state set banked = null; delete from public.song_likes;
insert into trending_private.notes (song_id, listener, kind, day) select pg_temp.s(4), '\x01', 'finish', (now() at time zone 'utc')::date - n from generate_series(0, 9) n;
insert into trending_private.song_days (song_id, day, plays) select pg_temp.s(4), (now() at time zone 'utc')::date - n, 1 from generate_series(0, 9) n;
select pg_temp.ch('all_time');
select pg_temp.want('ten days of one listener bank 1.5, not 5', (select sum(points) from trending_private.song_days), 1.5);
select pg_temp.want('all time shows that once', (select score from public.charts('all_time') where song_id = pg_temp.s(4)), 1.500);
delete from trending_private.notes; select pg_temp.ch('all_time');
select pg_temp.want('and keeps it when the notes are gone', (select score from public.charts('all_time') where song_id = pg_temp.s(4)), 1.500);
set role anon;
do $$ begin perform 1 from trending_private.scores; raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: nobody can read the inside tables'; end $$;
do $$ begin perform trending_private.pick('following', '', null); raise exception 'open'; exception when insufficient_privilege then raise notice 'ok: nobody can ask for someone else''s Following'; end $$;
reset role;
