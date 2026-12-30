-- Checks for 20261230120000_onus_trending_moves.sql, run after the charts' by scripts/trending-score-db-test.sh.
create function pg_temp.p(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.s(n int) returns uuid language sql as $$ select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.want(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin if got is distinct from wanted then raise exception '%: got %, wanted %', what, got, wanted; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.look() returns void language sql as $$ update trending_private.state set again_at = null, links_at = null; select 1 from public.hot_songs(1); $$;
create function pg_temp.sig(who int, song int, kind text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', pg_temp.p(who)::text, false); perform public.note_signal(kind, pg_temp.s(song)); perform set_config('request.jwt.claim.sub', '', false); end $$;
create function pg_temp.why(n int) returns text language sql as $$ select h.why || ' ' || h.why_n from public.hot_songs(100) h where h.song_id = pg_temp.s(n) $$;
create function pg_temp.was(n int) returns int language sql as $$ select h.was from public.hot_songs(100) h where h.song_id = pg_temp.s(n) $$;
create function pg_temp.notes(who int) returns text language sql as $$ select string_agg(ltrim(right(song_id::text, 12), '0'), ' ' order by created_at) from public.notifications where user_id = pg_temp.p(who) and kind = 'charted' $$;
\echo arrows, reasons and notes
truncate public.song_likes, public.song_dislikes, public.heat_votes, public.comments, public.reactions, public.playlists, public.playlist_songs, public.follows, public.analytics_events, public.radio_plays,
  trending_private.notes, trending_private.links, trending_private.chart, trending_private.chart_days, trending_private.song_days, trending_private.scores, trending_private.charted, trending_private.shelves, trending_private.shelf_songs, public.notifications;
delete from public.songs;
update trending_private.state set fresh = 0, banked = null;
insert into public.songs (id, owner_id, title, created_at) select pg_temp.s(n), pg_temp.p(case when n <= 3 then 1 else n end), 's' || n, now() - interval '30 days' from generate_series(1, 6) n;
insert into public.songs (id, owner_id, title, created_at) values (pg_temp.s(7), pg_temp.p(7), 'old', now() - interval '400 days');
insert into public.song_likes select pg_temp.s(1), pg_temp.p(n), now() from generate_series(10, 14) n;
insert into public.song_likes select pg_temp.s(2), pg_temp.p(n), now() from generate_series(10, 12) n;
insert into public.song_likes values (pg_temp.s(5), pg_temp.p(10), now()), (pg_temp.s(5), pg_temp.p(5), now()), (pg_temp.s(7), pg_temp.p(10), now());
insert into public.comments (author_id, song_id) values (pg_temp.p(10), pg_temp.s(5)), (pg_temp.p(11), pg_temp.s(5));
select pg_temp.look();
select pg_temp.want('why: likes, with how many people', pg_temp.why(1), 'like 5');
select pg_temp.want('why: what weighs most, and never the artist''s own', pg_temp.why(5), 'comment 2');
select pg_temp.want('why: an old song that was just found', pg_temp.why(7), 'again 13');
select pg_temp.want('no arrows without a chart from yesterday', pg_temp.was(1), null::int);
select pg_temp.want('one note for each artist a day, for the best song', pg_temp.notes(1), '1');
select pg_temp.want('and for the others', pg_temp.notes(7), '7');
select pg_temp.want('never as an alert on the phone', (select count(*)::int from public.push_log), 0);
insert into public.notifications (user_id, kind) values (pg_temp.p(1), 'follow');
select pg_temp.want('other notifications still are', (select count(*)::int from public.push_log), 1);
insert into trending_private.chart_days (day, rank, song_id, score) values ((now() at time zone 'America/Chicago')::date - 1, 1, pg_temp.s(2), 5), ((now() at time zone 'America/Chicago')::date - 1, 4, pg_temp.s(1), 1);
select pg_temp.want('yesterday''s place', pg_temp.was(1), 4);
select pg_temp.want('new since yesterday', pg_temp.was(5), 0);
-- Off and on again within 30 days: no second note. After 30 days away: one.
update public.notifications set created_at = now() - interval '2 days';
delete from public.song_likes where song_id = pg_temp.s(7); select pg_temp.look();
insert into public.song_likes values (pg_temp.s(7), pg_temp.p(10), now()); select pg_temp.look();
select pg_temp.want('back after a moment: no second note', pg_temp.notes(7), '7');
update trending_private.charted set at = now() - interval '31 days' where song_id = pg_temp.s(7); select pg_temp.look();
select pg_temp.want('back after a month: a note', pg_temp.notes(7), '7 7');
insert into public.push_prefs (user_id, chart_notes) values (pg_temp.p(6), false);
insert into public.song_likes values (pg_temp.s(6), pg_temp.p(10), now()); select pg_temp.look();
select pg_temp.want('switched off: none', pg_temp.notes(6), null::text);
-- Listening is only named from 3 people up.
select pg_temp.sig(n, 4, k) from generate_series(20, 21) n, unnest(array['play', 'finish']) k;
select pg_temp.look();
select pg_temp.want('two listeners are not named', pg_temp.why(4), null::text);
select pg_temp.want('the other charts say why too', (select c.why || ' ' || c.why_n from public.charts('all_time') c where c.song_id = pg_temp.s(1)), 'like 5');
select pg_temp.want('nobody reads the tables', has_table_privilege('authenticated', 'trending_private.charted', 'select') or has_function_privilege('anon', 'trending_private.tell()', 'execute'), false);
select pg_temp.want('hot_songs is open to everyone', has_function_privilege('anon', 'public.hot_songs(int, int)', 'execute') and has_function_privilege('anon', 'public.charts(text, text, int)', 'execute'), true);
