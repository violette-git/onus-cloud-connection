-- ONUS tokens: what earns, what doesn't, the limits, and what happens when things go away.
create or replace function pg_temp.ok(p boolean, w text) returns void language plpgsql as $$ begin if p is distinct from true then raise exception 'FAILED: %', w; end if; raise notice 'ok: %', w; end $$;
create or replace function pg_temp.id(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.got(p int, k text) returns int language sql as $$ select coalesce(sum(amount), 0)::int from token_private.lines where user_id = pg_temp.id(p) and kind = k and gone_at is null $$;
create or replace function pg_temp.go() returns void language sql as $$ select token_private.settle() $$;
-- 1 artist, 2 fan, 3 the artist's second account, 4 brand new, 5 banned, 6 to 12 others
insert into public.profiles (id, handle, created_at) select pg_temp.id(n), 'p' || n, now() - case when n = 4 then interval '1 hour' else interval '40 days' end from generate_series(1, 12) n;
insert into trending_private.links values (pg_temp.id(1), pg_temp.id(1)), (pg_temp.id(3), pg_temp.id(1));
insert into public.user_bans (id, user_id) values (1, pg_temp.id(5));
select pg_temp.ok(public.tokens_of(pg_temp.id(1)) is null and public.token_rules() is null, 'nothing shows while the switch is off');
update public.feature_flags set enabled = true where key = 'tokens';
update token_private.settings set since = now() - interval '35 days', again_at = 'infinity';

-- Songs: 5 in one day count as 3, and the first is worth 10 more
insert into public.songs (id, owner_id, suno_song_id, created_at) select pg_temp.id(100 + n), pg_temp.id(1), 's' || n, now() - interval '20 days' + n * interval '1 second' from generate_series(1, 5) n;
insert into public.songs (id, owner_id) values (pg_temp.id(120), pg_temp.id(2));
-- Likes earn nothing. Three likes on three days still make a mark in Your days.
insert into public.song_likes select pg_temp.id(101), pg_temp.id(6), now() - n * interval '1 day' from generate_series(1, 3) n;
-- Comments: hearted by the artist; by the artist's own second account; by themselves; 6 more in a day
insert into public.comments (id, author_id, song_id) select pg_temp.id(200 + n), pg_temp.id(2), pg_temp.id(101) from generate_series(1, 7) n;
insert into public.comments (id, author_id, song_id) values (pg_temp.id(210), pg_temp.id(3), pg_temp.id(101)), (pg_temp.id(211), pg_temp.id(1), pg_temp.id(101)), (pg_temp.id(212), pg_temp.id(2), pg_temp.id(101)), (pg_temp.id(213), pg_temp.id(6), pg_temp.id(101)), (pg_temp.id(214), pg_temp.id(7), pg_temp.id(101));
insert into public.reactions (target_type, target_id, user_id, emoji) select 'comment', pg_temp.id(200 + n), pg_temp.id(1), '❤️' from generate_series(1, 7) n;
insert into public.reactions (target_type, target_id, user_id, emoji) values ('comment', pg_temp.id(210), pg_temp.id(1), '❤️'), ('comment', pg_temp.id(211), pg_temp.id(1), '❤️'), ('comment', pg_temp.id(213), pg_temp.id(1), '😂'), ('comment', pg_temp.id(214), pg_temp.id(8), '❤️');
-- A request made by 2, filled by 1, backed by 6, 7, the brand new 4, the banned 5 and the artist's second account 3
insert into public.song_requests values (pg_temp.id(300), pg_temp.id(2), pg_temp.id(1), 'delivered'), (pg_temp.id(301), pg_temp.id(2), pg_temp.id(1), 'delivered'), (pg_temp.id(302), pg_temp.id(3), pg_temp.id(1), 'delivered');
insert into public.pledges (request_id, user_id, created_at) select pg_temp.id(300), pg_temp.id(n), now() - interval '2 hours' from unnest(array[6, 7, 4, 5, 3]) n;
insert into public.deliveries (request_id, creator_id) values (pg_temp.id(300), pg_temp.id(1)), (pg_temp.id(302), pg_temp.id(1));
insert into public.deliveries (request_id, creator_id, created_at) values (pg_temp.id(301), pg_temp.id(1), now() + interval '1 microsecond' - interval '1 microsecond');
-- A challenge by the owner 1: 2 wins, the owner's second account comes second
insert into public.challenges values (pg_temp.id(400), pg_temp.id(1), 'closed', now(), now());
insert into public.challenge_entries (challenge_id, entrant_id, song_id, winner_rank) values (pg_temp.id(400), pg_temp.id(2), pg_temp.id(120), 1), (pg_temp.id(400), pg_temp.id(3), pg_temp.id(121), 2), (pg_temp.id(400), pg_temp.id(7), pg_temp.id(122), null);
-- 2 brought 8 (5 days in), 9 (one day) and 1 brought its own second account
insert into public.invited (profile_id, by_id) values (pg_temp.id(8), pg_temp.id(2)), (pg_temp.id(9), pg_temp.id(2)), (pg_temp.id(3), pg_temp.id(1));
insert into public.song_likes select pg_temp.id(101), pg_temp.id(8), now() - n * interval '1 day' from generate_series(1, 5) n;
insert into public.song_likes select pg_temp.id(101), pg_temp.id(3), now() - n * interval '1 day' from generate_series(1, 5) n;
insert into public.song_likes values (pg_temp.id(101), pg_temp.id(9), now());
-- Guess, votes, a party, a relay, a room, a swap, a battle, mentoring, a forum talk
insert into game_private.items (player, day, guessed_at) select pg_temp.id(10), now()::date, now() from generate_series(1, 9);
insert into game_private.items (player, day, guessed_at) select pg_temp.id(11), now()::date, now() from generate_series(1, 4);
insert into public.lineups (id, creator_id) select pg_temp.id(500 + n), pg_temp.id(1) from generate_series(1, 7) n;
insert into public.lineup_votes (lineup_id, voter_id) select pg_temp.id(500 + n), pg_temp.id(2) from generate_series(1, 7) n;
insert into public.lineup_votes (lineup_id, voter_id) select pg_temp.id(501), pg_temp.id(n) from unnest(array[6, 7, 8, 9, 3]) n;
insert into public.parties values (pg_temp.id(600), pg_temp.id(1), now() - interval '2 hours', now() - interval '1 hour'), (pg_temp.id(601), pg_temp.id(6), now() - interval '2 hours', now() - interval '1 hour');
insert into public.party_people select pg_temp.id(600), pg_temp.id(n), now() - interval '65 minutes' from unnest(array[1, 6, 7, 8]) n;
insert into public.party_people select pg_temp.id(601), pg_temp.id(n), now() - interval '119 minutes' from unnest(array[6, 7, 8]) n;
insert into public.relays values (pg_temp.id(700), 'revealed', now()), (pg_temp.id(701), 'revealed', now());
insert into public.relay_pieces select pg_temp.id(700), n, pg_temp.id(n + 5) from generate_series(1, 3) n;
insert into public.relay_pieces values (pg_temp.id(701), 1, pg_temp.id(1)), (pg_temp.id(701), 2, pg_temp.id(3)), (pg_temp.id(701), 3, pg_temp.id(9));
insert into public.collab_rooms values (pg_temp.id(800), pg_temp.id(1), pg_temp.id(101));
insert into public.collab_takes (room_id, author_id, role, status, decided_at) values (pg_temp.id(800), pg_temp.id(9), 'vocals', 'accepted', now()), (pg_temp.id(800), pg_temp.id(3), 'mix', 'accepted', now()), (pg_temp.id(800), pg_temp.id(10), 'mix', 'pending', null);
insert into public.swap_songs values (pg_temp.id(900), pg_temp.id(1)), (pg_temp.id(901), pg_temp.id(3));
insert into public.swap_reviews (swap_id, reviewer_id, sent_at, helpful_at) values (pg_temp.id(900), pg_temp.id(9), now(), now()), (pg_temp.id(901), pg_temp.id(1), now(), now()), (pg_temp.id(900), pg_temp.id(10), null, null);
insert into public.radio_bookings values (pg_temp.id(910), 'battle', null, now() - interval '30 hours', 'booked'), (pg_temp.id(911), 'battle', null, now() - interval '30 hours', 'booked');
insert into public.battle_votes (booking_id, voter_id, song_id) select pg_temp.id(910), pg_temp.id(n), case when n < 10 then pg_temp.id(120) else pg_temp.id(101) end from generate_series(6, 11) n;
insert into public.battle_votes (booking_id, voter_id, song_id) select pg_temp.id(911), pg_temp.id(n), case when n < 9 then pg_temp.id(120) else pg_temp.id(101) end from generate_series(6, 11) n;
insert into public.mentor_asks (mentor_id, asker_id, state, changed_at) values (pg_temp.id(10), pg_temp.id(11), 'on', now() - interval '8 days'), (pg_temp.id(10), pg_temp.id(12), 'done', now() - interval '8 days');
insert into public.forum_topics (id, author_id) values (pg_temp.id(920), pg_temp.id(12)), (pg_temp.id(921), pg_temp.id(1));
insert into public.forum_replies (topic_id, author_id) select pg_temp.id(920), pg_temp.id(n) from unnest(array[1, 2, 6]) n;
insert into public.forum_replies (topic_id, author_id) select pg_temp.id(921), pg_temp.id(n) from unnest(array[2, 6, 3, 4, 5, 1]) n;
select pg_temp.go();

select pg_temp.ok(pg_temp.got(1, 'song_add') = 9 and pg_temp.got(1, 'start_song') = 10, '5 songs in a day earn for 3, and the first song 10');
select pg_temp.ok(pg_temp.got(6, 'days') = 5 and (select count(*) from token_private.lines where user_id = pg_temp.id(6) and kind not in ('days', 'request_backed', 'vote', 'party_join', 'relay', 'start_comment')) = 0, 'likes earn nothing, a third day earns the mark');
select pg_temp.ok(pg_temp.got(2, 'comment_heart') = 10, 'hearted comments stop at 5 a day');
select pg_temp.ok(pg_temp.got(3, 'comment_heart') = 0 and pg_temp.got(1, 'comment_heart') = 0, 'no tokens between one person''s two accounts, or from yourself');
select pg_temp.ok(pg_temp.got(6, 'comment_heart') = 0 and pg_temp.got(7, 'comment_heart') = 0, 'another emoji, or a heart from someone else, is not the artist''s heart');
select pg_temp.ok(pg_temp.got(1, 'request_filled') = 14, 'a filled request: 10 and 2 for each of the 2 real backers, once a week for one requester');
select pg_temp.ok(pg_temp.got(6, 'request_backed') = 3 and pg_temp.got(3, 'request_backed') = 0, 'backers earn 3, not the artist''s second account');
select pg_temp.ok(pg_temp.got(2, 'challenge_place') = 50 and pg_temp.got(2, 'challenge_enter') = 10 and pg_temp.got(7, 'challenge_enter') = 10 and pg_temp.got(3, 'challenge_place') = 0, 'challenge: 10 to enter, 50 for first, nothing for the judge''s own account');
select pg_temp.ok(pg_temp.got(2, 'invite') = 25 and pg_temp.got(1, 'invite') = 0, 'bringing someone counts on their fifth day, never your own second account');
select pg_temp.ok(pg_temp.got(10, 'guess') = 3 and pg_temp.got(11, 'guess') = 0, 'five guesses in a day');
select pg_temp.ok(pg_temp.got(2, 'vote') = 5 and pg_temp.got(3, 'vote') = 0 and pg_temp.got(1, 'crowd') = 5, 'votes stop at 5 a day; 5 other people make a crowd');
select pg_temp.ok(pg_temp.got(1, 'party_host') = 10 and pg_temp.got(6, 'party_host') = 0 and pg_temp.got(7, 'party_join') = 2, 'a party needs 3 people who really came');
select pg_temp.ok(pg_temp.got(6, 'relay') = 5 and pg_temp.got(9, 'relay') = 5 and pg_temp.got(1, 'relay') = 0, 'a relay needs 2 other people');
select pg_temp.ok(pg_temp.got(9, 'collab_take') = 10 and pg_temp.got(3, 'collab_take') = 0 and pg_temp.got(1, 'collab_room') = 10, 'an accepted take and the finished room');
select pg_temp.ok(pg_temp.got(9, 'swap_review') = 5 and pg_temp.got(9, 'swap_thanks') = 5 and pg_temp.got(1, 'swap_review') = 0 and pg_temp.got(10, 'swap_review') = 0, 'reviews');
select pg_temp.ok(pg_temp.got(2, 'battle_win') = 20 and (select count(*) from token_private.lines where kind = 'battle_win') = 1, 'a battle won, and nothing for a tie');
select pg_temp.ok(pg_temp.got(10, 'mentor') = 10, 'a week of mentoring, once');
select pg_temp.ok(pg_temp.got(12, 'forum') = 5 and pg_temp.got(1, 'forum') = 0, 'a talk with 3 real other people in it');

-- Running it again changes nothing
create temp table before as select * from token_private.lines;
select pg_temp.go();
select pg_temp.ok((select count(*) from ((table before except table token_private.lines) union all (table token_private.lines except table before)) x) = 0, 'running again changes nothing');

-- Things that go away
delete from public.songs where id = pg_temp.id(103);
update public.songs set hidden_at = now() where id = pg_temp.id(102);
delete from public.comments where id = pg_temp.id(201);
delete from public.comments where id = pg_temp.id(212);
delete from public.challenge_entries where entrant_id = pg_temp.id(7);
select pg_temp.go();
select pg_temp.ok(pg_temp.got(7, 'challenge_enter') = 0, 'leaving a challenge gives the tokens back');
select pg_temp.ok(pg_temp.got(1, 'song_add') = 9 and (select count(*) from token_private.lines where user_id = pg_temp.id(1) and kind = 'song_add' and gone_at is not null) >= 1, 'a deleted or hidden song''s tokens go');
insert into public.songs (id, owner_id, suno_song_id) values (pg_temp.id(133), pg_temp.id(1), 's3');
select pg_temp.go();
select pg_temp.ok((select count(*) from token_private.lines where user_id = pg_temp.id(1) and source = 's3') = 1, 'the same song put up again is the same line, not a new one');
select pg_temp.ok(pg_temp.got(2, 'comment_heart') = 10, 'a deleted comment loses its tokens, another takes its place that day');
create temp table hearts as select count(*) n from token_private.lines where user_id = pg_temp.id(2) and kind = 'comment_heart' and gone_at is null;
delete from public.reactions where target_id in (select id from public.comments where song_id = pg_temp.id(101)); delete from public.comments where song_id = pg_temp.id(101); delete from public.songs where id = pg_temp.id(101);
select pg_temp.go();
select pg_temp.ok((select count(*) from token_private.lines where user_id = pg_temp.id(2) and kind = 'comment_heart' and gone_at is null) = (select n from hearts), 'when the artist deletes the song, the fan keeps what they earned there');
delete from public.invited where profile_id = pg_temp.id(8); delete from public.song_likes where user_id = pg_temp.id(8); delete from public.profiles where id = pg_temp.id(8);
select pg_temp.go();
select pg_temp.ok(pg_temp.got(2, 'invite') = 25, 'someone you brought leaves, you keep it');

-- Found out later that two accounts are one person
insert into trending_private.links values (pg_temp.id(9), pg_temp.id(1));
select pg_temp.go();
select pg_temp.ok(pg_temp.got(9, 'collab_take') = 0 and pg_temp.got(9, 'swap_thanks') = 0, 'accounts found to be one person lose what they gave each other');

-- Who can see what
set role anon;
select pg_temp.ok((public.tokens_of(pg_temp.id(2)) ->> 'total')::int > 0 and jsonb_array_length(public.token_rules()) = 36, 'anyone sees a total and the list of 36');
select pg_temp.ok(public.tokens_of(pg_temp.id(5)) is null, 'a banned person''s total is not shown');
do $$ begin perform public.my_tokens(); raise exception 'should not get here'; exception when insufficient_privilege then raise notice 'ok: strangers can''t ask for a list'; end $$;
do $$ begin perform 1 from token_private.lines; raise exception 'should not get here'; exception when insufficient_privilege then raise notice 'ok: nobody reads the lines'; end $$;
reset role; set role authenticated; select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(2))::text, false) \g /dev/null
select pg_temp.ok((public.my_tokens() ->> 'total')::int = (public.tokens_of(pg_temp.id(2)) ->> 'total')::int and jsonb_array_length(public.my_tokens() -> 'lines') > 5, 'my own list adds up');
do $$ begin perform public.admin_token_take(1, 'because'); raise exception 'should not get here'; exception when insufficient_privilege then raise notice 'ok: only admins take tokens back'; end $$;
set test.admin = 'yes';
select public.admin_token_take((select (x ->> 'id')::bigint from jsonb_array_elements(public.admin_tokens(pg_temp.id(2)) -> 'lines') x where x ->> 'title' = 'Bring someone to ONUS'), 'fake friend') \g /dev/null
reset role;
select pg_temp.go();
select pg_temp.ok(pg_temp.got(2, 'invite') = 0 and (select count(*) from public.admin_log_seen) = 1, 'an admin takes a line back, it stays gone and is written down');
-- It never fails the page that asked
update token_private.settings set again_at = '-infinity'; alter table public.follows rename to follows_x;
set client_min_messages = error;
select pg_temp.ok((public.tokens_of(pg_temp.id(2)) ->> 'total')::int > 0, 'a fault inside still answers with the last total');
set client_min_messages = notice;
\echo '  ok: a fault inside still answers with the last total'
alter table public.follows_x rename to follows;
