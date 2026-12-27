\set a '00000000-0000-4000-8000-00000000000a'
\set b '00000000-0000-4000-8000-00000000000b'
\set c '00000000-0000-4000-8000-00000000000c'
\set d '00000000-0000-4000-8000-00000000000d'
\set e '00000000-0000-4000-8000-00000000000e'
\set f '00000000-0000-4000-8000-00000000000f'
\set s1 '00000000-0000-4000-8000-000000000101'
\set s2 '00000000-0000-4000-8000-000000000102'
\set p1 '00000000-0000-4000-8000-000000000201'
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.try(q text) returns text language plpgsql as $$ begin execute q; return 'fine'; exception when others then return sqlerrm; end $$;
create function pg_temp.say(who uuid, words text, song uuid default null, post uuid default null, parent uuid default null) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); begin insert into public.comments (id, author_id, body, song_id, post_id, parent_id) values (v, who, words, song, post, parent); return v; end $$;
grant execute on all functions in schema pg_temp to public;

-- ---------------------------------------------------------------- songs
set role authenticated;
select set_config('request.uid', :'a', false);
select pg_temp.want((select array_agg(handle order by handle) from public.song_friends(:'s1')) = array['Bob_99', 'eve'], 'ann can send to bob (they follow each other) and eve (who wrote), not to cat or dan');
select pg_temp.want((select handle from public.song_friends() limit 1) = 'eve', 'the person she talked to last comes first');
select pg_temp.want((select friend from public.song_friends() where handle = 'Bob_99') and not (select friend from public.song_friends() where handle = 'eve'), 'and it says who is a friend');
select pg_temp.want(public.send_song(:'s2', array[:'b', :'b', :'e', :'c']::uuid[], '  listen to this  ') @> jsonb_build_object('refused', jsonb_build_array(jsonb_build_object('id', :'c', 'why', 'You can send songs to people who follow you back.'))), 'cat, who doesn''t follow back, is refused with the reason');
select pg_temp.want((select count(*) from public.messages where has_song and song_id = :'s2' and body = 'listen to this') = 2, 'bob and eve got it once each, words trimmed');
select pg_temp.want((select bool_and(sent) from public.song_friends(:'s2')) and not (select bool_or(sent) from public.song_friends(:'s1')), 'and the list marks who has it');
select pg_temp.want(public.send_song(:'s2', array[:'b']::uuid[]) #>> '{refused,0,why}' = 'You already sent them this song today.', 'the same song twice is refused');
select pg_temp.want(public.send_song(:'s1', array[:'b']::uuid[]) -> 'sent' = jsonb_build_array(:'b'), 'a song needs no words');
select pg_temp.want(pg_temp.try(format('insert into public.messages (sender_id, recipient_id, body) values (%L, %L, '''')', :'a', :'b')) like '%messages_body_check%', 'an empty message without a song is still refused');
select pg_temp.want(pg_temp.try(format('insert into public.messages (sender_id, recipient_id, body, has_song) values (%L, %L, '''', true)', :'a', :'b')) like '%messages_body_check%', 'nor can it pretend to have one');
select pg_temp.want(pg_temp.try(format('insert into public.messages (sender_id, recipient_id, body, song_id) values (%L, %L, ''x'', %L)', :'a', :'d', :'s1')) like 'You can send songs to people%', 'the rule holds without send_song too');
select pg_temp.want(pg_temp.try(format('insert into public.messages (sender_id, recipient_id, body, song_id) values (%L, %L, ''x'', %L)', :'b', :'a', :'s1')) like '%row-level security%', 'nobody sends as someone else');
select pg_temp.want(pg_temp.try(format('insert into public.messages (sender_id, recipient_id, body) values (%L, %L, ''hello cat'')', :'a', :'c')) = 'fine', 'plain words still go to anyone');
select pg_temp.want(pg_temp.try('select public.song_send_no(null, null)') like 'permission denied%' and pg_temp.try('select public.may_tag(null, null)') like 'permission denied%', 'the inner functions can''t be called');
select set_config('request.uid', :'d', false);
select pg_temp.want((select count(*) from public.messages) = 0, 'dan sees none of it');
select set_config('request.uid', :'c', false);
select pg_temp.want((select count(*) from public.messages where has_song) = 0, 'nor does cat, whose song it is');
select pg_temp.want(public.send_song(:'s1', array[:'a']::uuid[]) -> 'sent' = jsonb_build_array(:'a'), 'cat can answer ann, who wrote, with a song');
select set_config('request.uid', :'b', false);
select pg_temp.want((select count(*) from public.messages where has_song) = 2, 'bob sees his two');
insert into public.social_prefs (songs_from) values ('off');
select set_config('request.uid', :'a', false);
select pg_temp.want((select count(*) from public.social_prefs) = 0, 'ann can''t read bob''s choices');
select pg_temp.want(not exists (select 1 from public.song_friends() where handle = 'Bob_99'), 'with songs off, bob is not on the list');
select pg_temp.want(pg_temp.try(format('insert into public.social_prefs (user_id, songs_from) values (%L, ''off'')', :'c')) like '%row-level security%', 'nobody sets it for someone else');
reset role; delete from public.messages where sender_id = :'a' and recipient_id = :'b'; set role authenticated;
select pg_temp.want(public.send_song(:'s2', array[:'b']::uuid[]) #>> '{refused,0,why}' = 'This person isn''t taking songs right now.', 'and a song to him is refused');
reset role; update public.social_prefs set songs_from = 'friends'; insert into public.blocks (blocker_id, blocked_id) values (:'b', :'a'); set role authenticated;
select pg_temp.want(public.send_song(:'s2', array[:'b']::uuid[]) #>> '{refused,0,why}' = 'This person isn''t taking messages from you.' and not exists (select 1 from public.song_friends() where handle = 'Bob_99'), 'blocked: no song, and not on the list');
reset role; delete from public.blocks; update public.songs set hidden_at = now() where id = :'s2'; set role authenticated;
select pg_temp.want(public.send_song(:'s2', array[:'b']::uuid[]) #>> '{refused,0,why}' = 'That song isn''t on ONUS right now.', 'a hidden song can''t be sent');
reset role; update public.songs set hidden_at = null;
insert into public.songs (owner_id, title) select :'c'::uuid, 'many ' || i from generate_series(1, 40) i;
set role authenticated;
select pg_temp.want((select count(*) from (select public.send_song(s.id, array[:'b']::uuid[]) r from public.songs s where s.title like 'many%') q where jsonb_array_length(q.r -> 'sent') = 1) = 10, '10 songs an hour to one person');
reset role; insert into public.messages (sender_id, recipient_id, body) values (:'d', :'a', 'x'), (:'f', :'a', 'x'); delete from public.messages where sender_id = :'a' and recipient_id = :'e'; set role authenticated;
select pg_temp.want((select sum(jsonb_array_length(public.send_song(s.id, array[:'d', :'f', :'e']::uuid[]) -> 'sent')) from (select id from public.songs where title like 'many%' limit 12) s) = 20, 'and 30 an hour in all');
select pg_temp.want(pg_temp.try(format('select public.send_song(%L, array(select gen_random_uuid() from generate_series(1, 11)))', :'s1')) = 'Pick 10 people at most', '10 people at a time');
select pg_temp.want(pg_temp.try(format('select public.send_song(%L, array[%L]::uuid[], repeat(''x'', 501))', :'s1', :'b')) like 'Keep the words%', '500 characters at most');
reset role; delete from public.messages where sender_id = :'a'; set role authenticated;
insert into public.messages (sender_id, recipient_id, body, song_id, created_at) values (:'a', :'b', '', (select id from public.songs where title = 'many 1'), now() - interval '9 days');
select pg_temp.want((select count(*) from public.messages where sender_id = :'a' and created_at > now() - interval '1 minute') = 1, 'nobody backdates a song to get past the counts');
reset role; delete from public.songs where title like 'many%';
select pg_temp.want((select count(*) from public.messages where has_song and song_id is null) > 0, 'a deleted song leaves the message, which still says it had one');
set role anon; select set_config('request.uid', '', false);
select pg_temp.want((select count(*) from public.messages) = 0 and pg_temp.try('select * from public.song_friends()') like 'permission denied%' and pg_temp.try('select public.send_song(null, null)') like 'permission denied%'
  and pg_temp.try('select * from public.social_prefs') like 'permission denied%' and pg_temp.try('select * from public.tag_people()') like 'permission denied%', 'signed out: nothing at all');
reset role;

-- ---------------------------------------------------------------- tags
delete from public.notifications;
set role authenticated; select set_config('request.uid', :'d', false);
select pg_temp.say(:'d', 'hey @BOB_99, hear this. write me at dan@cat.com or suno.com/@eve @nobody @fa @dan @bob_99_x', :'s2') as c1 \gset
select pg_temp.want((select array_agg(p.handle::text || '=' || t.handle) from public.comment_tags t join public.profiles p on p.id = t.user_id where t.comment_id = :'c1') = array['Bob_99=BOB_99'], 'only the real tag counts: no mail address, link, stranger, short name or yourself');
reset role;
select pg_temp.want((select array_agg(kind || ' ' || user_id::text order by kind) from public.notifications) = array['comment ' || :'c', 'tag ' || :'b'], 'cat hears of a comment, bob of a tag');
select pg_temp.want((select comment_id = :'c1' and song_id = :'s2' and actor_id = :'d' from public.notifications where kind = 'tag'), 'the alert knows the comment');
set role authenticated;
select pg_temp.say(:'d', '@bob_99 again', :'s2') as c2 \gset
reset role;
select pg_temp.want((select count(*) from public.notifications where kind = 'tag') = 1 and (select count(*) from public.comment_tags) = 2, 'a second tag on the same song links, without a second alert while the first waits');
select pg_temp.want((select count(*) from public.notifications n where n.user_id = :'c' and kind = 'comment') = 2, 'plain alerts work as before');
delete from public.notifications;
set role authenticated;
select pg_temp.say(:'d', '@cat look', :'s2') as c3 \gset
select set_config('request.uid', :'a', false);
select pg_temp.say(:'a', '(@dan) yes. @bob_99!', null, :'p1') as c4 \gset
select set_config('request.uid', :'b', false);
select pg_temp.say(:'b', '@ann thanks @eve', null, :'p1', :'c4') as c5 \gset
reset role;
select pg_temp.want((select string_agg(kind || ':' || p.handle::text, ' ' order by kind, p.handle::text) from public.notifications n join public.profiles p on p.id = n.user_id) = 'comment:cat comment:cat comment:cat reply:ann tag:Bob_99 tag:dan tag:eve', 'the artist, the author and the person answered are told once, not twice');
select pg_temp.want((select count(*) from public.comment_tags where comment_id in (:'c3', :'c5')) = 3, 'and their names are links all the same');
update public.profiles set handle = 'bobby' where id = :'b';
select pg_temp.want((select p.handle::text || ' ' || t.handle from public.comment_tags t join public.profiles p on p.id = t.user_id where t.comment_id = :'c4' and p.id = :'b') = 'bobby bob_99', 'a new handle keeps the tag');
update public.comments set hidden_at = now() where id = :'c4';
set role anon; select set_config('request.uid', '', false);
select pg_temp.want((select count(*) from public.comment_tags where comment_id = :'c4') = 0 and (select count(*) from public.comment_tags where comment_id = :'c5') = 2, 'a hidden comment hides its tags, others can be read signed out');
select pg_temp.want(pg_temp.try('delete from public.comment_tags') like 'permission denied%', 'signed out: nothing can be removed');
set role authenticated; select set_config('request.uid', :'e', false);
select pg_temp.want(pg_temp.try(format('insert into public.comment_tags values (%L, %L, ''x'')', :'c5', :'f')) like 'permission denied%', 'tags are only written by the comment itself');
delete from public.comment_tags;
reset role;
select pg_temp.want((select count(*) from public.comment_tags where user_id = :'e') = 0 and (select count(*) from public.comment_tags where comment_id = :'c5') = 1, 'eve can take her own tag off, and nobody else''s');
delete from public.comments where id = :'c4';
select pg_temp.want(not exists (select 1 from public.notifications where kind = 'tag' and user_id = :'d'), 'a deleted comment takes its alert along');

-- who may tag whom
delete from public.notifications; delete from public.comments;
insert into public.social_prefs (user_id, tags_from) values (:'a', 'following'), (:'e', 'off') on conflict (user_id) do update set tags_from = excluded.tags_from;
insert into public.blocks (blocker_id, blocked_id) values (:'f', :'c'), (:'c', :'d');
set role authenticated; select set_config('request.uid', :'d', false);
select pg_temp.say(:'d', '@ann @eve @cat', :'s1') as c6 \gset
select pg_temp.want((select count(*) from public.comment_tags) = 0, 'ann (only people she follows), eve (off) and cat (blocked dan) are not tagged by dan');
select pg_temp.want(not exists (select 1 from public.tag_people('ann') where handle = 'ann') and not exists (select 1 from public.tag_people('eve')) and not exists (select 1 from public.tag_people('cat')), 'nor offered to him');
select pg_temp.want((select array_agg(handle) from public.tag_people('ANN')) is null and (select handle from public.tag_people('bob')) = 'bobby', 'the search takes any case');
select pg_temp.want((select count(*) from public.tag_people('%')) = 0 and (select count(*) from public.tag_people('_')) = 0, 'and has no wildcards');
select set_config('request.uid', :'c', false);
select pg_temp.say(:'c', '@ann @fay', :'s2') as c7 \gset
select pg_temp.want((select count(*) from public.comment_tags) = 1, 'ann follows cat, so cat can tag her. fay blocked cat');
select pg_temp.want((select array_agg(handle) from public.tag_people('', :'s2')) = array['ann'] or (select count(*) from public.tag_people('', :'s2')) = 0, 'with nothing typed: people in the talk');
select set_config('request.uid', :'a', false);
select pg_temp.want((select handle from public.tag_people('', :'s2') limit 1) = 'cat' and (select handle from public.tag_people('annd')) = 'dan', 'the artist is offered first, and last names are found');
reset role;

-- no flood
insert into public.profiles (id, handle) select gen_random_uuid(), 'crowd_' || i from generate_series(1, 12) i;
set role authenticated; select set_config('request.uid', :'c', false);
select pg_temp.say(:'c', (select string_agg('@crowd_' || i, ' ') from generate_series(1, 12) i), :'s2') as c8 \gset
select pg_temp.want((select array_agg(handle order by length(handle), handle) from public.comment_tags where comment_id = :'c8') = array['crowd_1', 'crowd_2', 'crowd_3', 'crowd_4', 'crowd_5'], 'the first five people in a comment');
reset role; delete from public.notifications;
insert into public.songs (owner_id, title) select :'c'::uuid, 'talk ' || i from generate_series(1, 9) i;
set role authenticated;
select count(pg_temp.say(:'c', '@ann here too', s.id)) from public.songs s where s.title like 'talk%';
reset role;
select pg_temp.want((select count(*) from public.notifications where kind = 'tag') = 5, 'five alerts an hour from one person to another at most');
delete from public.profiles where id = :'a';
select pg_temp.want(not exists (select 1 from public.comment_tags where user_id = :'a') and not exists (select 1 from public.social_prefs where user_id = :'a'), 'a deleted account leaves no tag and no choice behind');
