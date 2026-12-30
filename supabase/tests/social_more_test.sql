\set a '00000000-0000-4000-8000-00000000000a'
\set b '00000000-0000-4000-8000-00000000000b'
\set c '00000000-0000-4000-8000-00000000000c'
\set d '00000000-0000-4000-8000-00000000000d'
\set e '00000000-0000-4000-8000-00000000000e'
\set f '00000000-0000-4000-8000-00000000000f'
\set s1 '00000000-0000-4000-8000-000000000101'
\set s2 '00000000-0000-4000-8000-000000000102'
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.try(q text) returns text language plpgsql as $$ begin execute q; return 'fine'; exception when others then return sqlerrm; end $$;
create function pg_temp.feed(p_before timestamptz default null, p_n integer default 20) returns table (kind text, who text, n int, item jsonb) language sql as $$
  select i ->> 'kind', i #>> '{actor,handle}', (i ->> 'n')::int, i from jsonb_array_elements(public.home_feed_items(p_before, p_n) -> 'items') i $$;
grant execute on all functions in schema pg_temp to public;
-- ann (a) and bob (b) follow each other, ann follows cat (c), dan (d) follows ann. s1 is ann's song, s2 is cat's.

-- ---------------------------------------------------------------- reposts
set role authenticated;
select set_config('request.uid', :'a', false);
insert into public.posts (author_id, body, song_id, is_repost) values (:'a', '', :'s2', true);
select pg_temp.want((select count(*) from public.posts where is_repost) = 1, 'a repost needs no words');
select pg_temp.want(pg_temp.try(format('insert into public.posts (author_id, body, song_id, is_repost) values (%L, ''again'', %L, true)', :'a', :'s2')) = 'You already reposted this song.', 'one repost per person per song');
select pg_temp.want(pg_temp.try(format('insert into public.posts (author_id, body, song_id, is_repost) values (%L, ''mine'', %L, true)', :'a', :'s1')) like 'That''s your own song%', 'never your own song');
select pg_temp.want(pg_temp.try(format('insert into public.posts (author_id, body, is_repost) values (%L, ''x'', true)', :'a')) like 'That song isn''t on ONUS%', 'a repost needs a song');
select pg_temp.want(pg_temp.try(format('insert into public.posts (author_id, body) values (%L, '''')', :'a')) like '%posts_body_check%', 'a plain post still needs words');
reset role; select pg_temp.want(pg_temp.try(format('insert into public.posts (author_id, body, song_id, is_repost) values (%L, repeat(''x'', 501), %L, true)', :'b', :'s2')) like 'Keep the words%', 'and 500 characters at most'); set role authenticated;
update public.posts set is_repost = false, song_id = :'s1', body = '  so good  ' where is_repost;
select pg_temp.want((select is_repost and song_id = :'s2' and body = 'so good' from public.posts where author_id = :'a'), 'the words can change, the song and the kind can''t');
select pg_temp.want(public.repost_look(:'s2') ->> 'count' = '1' and public.repost_look(:'s2') #>> '{mine,body}' = 'so good' and public.repost_look(:'s1') ->> 'mine' is null, 'the box knows how many, and mine');
reset role;
select pg_temp.want((select count(*) from public.notifications where kind = 'repost' and user_id = :'c' and actor_id = :'a' and song_id = :'s2' and post_id is not null) = 1, 'the artist hears about it');
delete from public.posts; insert into public.posts (author_id, body, song_id, is_repost) values (:'a', 'two', :'s2', true);
select pg_temp.want((select count(*) from public.notifications where kind = 'repost') = 1, 'taking it back and again is quiet');
insert into public.blocks (blocker_id, blocked_id) values (:'c', :'b'); set role authenticated;
select set_config('request.uid', :'b', false);
select pg_temp.want(pg_temp.try(format('insert into public.posts (author_id, body, song_id, is_repost) values (%L, '''', %L, true)', :'b', :'s2')) like 'You can''t repost this artist%', 'not across a block');
reset role; delete from public.blocks; insert into public.songs (id, owner_id, title) values ('00000000-0000-4000-8000-000000000103', :'c', 'Going');
insert into public.posts (author_id, body, song_id, is_repost) values (:'a', '', '00000000-0000-4000-8000-000000000103', true); insert into public.posts (author_id, body, song_id) values (:'a', 'plain with it', '00000000-0000-4000-8000-000000000103');
delete from public.songs where title = 'Going';
select pg_temp.want((select count(*) from public.posts where author_id = :'a') = 2 and exists (select 1 from public.posts where body = 'plain with it' and song_id is null), 'a deleted song takes its reposts along, plain posts stay');
delete from public.posts;

-- ---------------------------------------------------------------- feed
delete from public.notifications;
update public.songs set created_at = now() - interval '200 days';
insert into public.songs (owner_id, title, created_at) select :'b', 'bob ' || i, date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago' - interval '2 days' + interval '1 hour' + i * interval '1 second' from generate_series(1, 37) i;
insert into public.songs (owner_id, title, created_at) values (:'c', 'cat new', now() - interval '3 hours'), (:'d', 'dan new', now() - interval '3 hours');
insert into public.posts (author_id, body, created_at) values (:'c', 'cat says', now() - interval '5 hours'), (:'d', 'dan says', now()), (:'a', 'ann says', now() - interval '6 hours');
insert into public.posts (author_id, body, song_id, is_repost, created_at) values (:'b', 'hear this', :'s2', true, now() - interval '30 minutes');
insert into public.song_likes (song_id, user_id, created_at) select id, :'b', now() - interval '4 days' + (title = 'One')::int * interval '1 second' from public.songs where title in ('One', 'cat new', 'bob 1');
insert into public.song_likes (song_id, user_id) values (:'s2', :'a');
insert into public.playlists (id, owner_id, title, created_at) values ('00000000-0000-4000-8000-000000000301', :'b', 'Bob''s mix', now() - interval '1 hour'), ('00000000-0000-4000-8000-000000000302', :'b', 'Empty one', now());
insert into public.playlist_songs (playlist_id, song_id, position) values ('00000000-0000-4000-8000-000000000301', :'s1', 1), ('00000000-0000-4000-8000-000000000301', :'s2', 2);
set role authenticated;
select set_config('request.uid', :'a', false);
select pg_temp.want((select string_agg(kind || ' ' || who, ', ') from pg_temp.feed()) = 'repost Bob_99, playlist Bob_99, songs cat, post cat, post ann, songs Bob_99, likes Bob_99', 'the feed holds posts, reposts, songs, likes and playlists of the people ann follows, newest first, and her own posts');
select pg_temp.want((select n = 37 and jsonb_array_length(item -> 'songs') = 3 and item #>> '{songs,0,song,title}' = 'bob 37' from pg_temp.feed() where kind = 'songs' and who = 'Bob_99'), '37 songs added in one day are one entry with the newest three');
select pg_temp.want((select n = 2 from pg_temp.feed() where kind = 'likes'), 'likes: not the liker''s own song');
select pg_temp.want((select item #>> '{song,song,title}' = 'Two' and item #>> '{song,song,owner,handle}' = 'cat' and (item #>> '{song,liked}')::boolean and item #>> '{song,stats,like_count}' = '1' and item #>> '{post,body}' = 'hear this' and item #>> '{stats,comment_count}' = '0' from pg_temp.feed() where kind = 'repost'), 'an entry carries the song, its artist, its counts and whether I like it');
select pg_temp.want((select n = 2 and item #>> '{playlist,title}' = 'Bob''s mix' and item #>> '{songs,0,song,title}' = 'One' from pg_temp.feed() where kind = 'playlist'), 'a playlist shows with its first songs, an empty one doesn''t');
select pg_temp.want(not exists (select 1 from pg_temp.feed() where item::text like '%hidden_%'), 'no moderation notes in it');
select pg_temp.want((select array_agg(x.kind) from pg_temp.feed((public.home_feed_items(null, 3) ->> 'next')::timestamptz, 3) x) = array['post', 'post', 'songs'], 'page two goes on where page one ended');
select pg_temp.want(public.home_feed_items(null, 20) ->> 'next' is null, 'and the end says so');
select set_config('request.uid', :'b', false);
select pg_temp.want((select count(*) from pg_temp.feed() where kind = 'likes') = 1, 'bob sees ann''s like');
insert into public.social_prefs (likes_in_feed) values (false);
select set_config('request.uid', :'a', false);
select pg_temp.want(not exists (select 1 from pg_temp.feed() where kind = 'likes'), 'bob keeps his likes out of the feed');
reset role; update public.songs set hidden_at = now() where id = :'s2'; set role authenticated;
select pg_temp.want(not exists (select 1 from pg_temp.feed() where kind = 'repost') and (select n = 1 from pg_temp.feed() where kind = 'playlist'), 'a hidden song leaves the feed everywhere');
reset role; update public.songs set hidden_at = null; insert into public.blocks (blocker_id, blocked_id) values (:'a', :'c'); set role authenticated;
select pg_temp.want((select count(*) from pg_temp.feed() where who = 'cat') = 0 and not exists (select 1 from pg_temp.feed() where kind = 'repost'), 'a blocked person is gone, also as the artist of a repost');
reset role; delete from public.blocks; set role anon; select set_config('request.uid', '', false);
select pg_temp.want(pg_temp.try('select public.home_feed_items()') like 'permission denied%', 'strangers get no feed');
reset role; delete from public.posts; delete from public.song_likes; delete from public.playlists; delete from public.songs where id not in (:'s1', :'s2'); delete from public.social_prefs;

-- ---------------------------------------------------------------- shared playlists
insert into public.follows (follower_id, followee_id) values (:'e', :'a'), (:'a', :'e'), (:'b', :'e'), (:'e', :'b') on conflict do nothing;
set role authenticated; select set_config('request.uid', :'a', false);
insert into public.playlists (id, owner_id, title) values ('00000000-0000-4000-8000-000000000303', :'a', 'Ours'), ('00000000-0000-4000-8000-000000000304', :'a', 'Album');
update public.playlists set kind = 'album' where title = 'Album';
\set l '00000000-0000-4000-8000-000000000303'
select pg_temp.want((select string_agg(handle, ',' order by handle) from public.playlist_friends(:'l')) = 'Bob_99,eve', 'ann can ask the people who follow her back');
select pg_temp.want(public.playlist_ask(:'l', array[:'b', :'c']::uuid[]) = jsonb_build_object('asked', jsonb_build_array(:'b'), 'refused', jsonb_build_array(jsonb_build_object('id', :'c', 'why', 'You can ask people who follow you back.'))), 'bob is asked, cat can''t be');
select pg_temp.want(public.playlist_ask(:'l', array[:'b']::uuid[]) #>> '{refused,0,why}' = 'They have your invite already.', 'not twice');
select pg_temp.want(pg_temp.try(format('select public.playlist_ask(%L, array[%L]::uuid[])', '00000000-0000-4000-8000-000000000304', :'b')) like 'An album holds%', 'albums stay one artist''s');
select set_config('request.uid', :'b', false);
select pg_temp.want((select state = 'asked' and owner_handle = 'ann' from public.my_playlists() where title = 'Ours') and (select count(*) from public.notifications where kind = 'playlist_ask' and playlist_id = :'l') = 1, 'bob has the invite and an alert');
select pg_temp.want(pg_temp.try(format('insert into public.playlist_songs (playlist_id, song_id) values (%L, %L)', :'l', :'s2')) like '%row-level security%', 'before a yes he can''t add');
select pg_temp.want(pg_temp.try(format('select public.playlist_ask(%L, array[%L]::uuid[])', :'l', :'e')) like 'Only the person who made%', 'nor ask others in');
select public.playlist_answer(:'l', true);
insert into public.playlist_songs (playlist_id, song_id, position, added_by) values (:'l', :'s2', 1, :'a');
select pg_temp.want((select added_by from public.playlist_songs where song_id = :'s2') = :'b'::uuid, 'after a yes he can, and the list says it was him whatever he sends');
select pg_temp.want((select state = 'in' and people = 1 from public.my_playlists() where title = 'Ours') and public.car_playlists() @> '[{"title": "Ours"}]', 'it is among his playlists, and in the car');
select set_config('request.uid', :'a', false);
select pg_temp.want((select array_agg(kind order by kind) from public.notifications) = array['playlist_in', 'playlist_song'], 'ann hears both');
insert into public.playlist_songs (playlist_id, song_id, position) values (:'l', :'s1', 2);
select set_config('request.uid', :'b', false);
delete from public.playlist_songs where playlist_id = :'l';
select pg_temp.want((select string_agg(song_id::text, ',') from public.playlist_songs where playlist_id = :'l') = :'s1', 'bob takes his own songs out, not ann''s');
select pg_temp.want(public.car_playlist_add(:'l', :'s2'), 'he can add from the car');
update public.playlists set title = 'Bob''s now' where id = :'l'; delete from public.playlists where id = :'l';
select pg_temp.want((select title from public.playlists where id = :'l') = 'Ours', 'the playlist itself stays ann''s');
select public.playlist_leave(:'l');
select pg_temp.want(not exists (select 1 from public.my_playlists() where title = 'Ours') and pg_temp.try(format('select public.car_playlist_add(%L, %L)', :'l', :'s2')) = 'That playlist is not yours' and exists (select 1 from public.playlist_songs where song_id = :'s2'), 'he can leave, his songs stay');
select set_config('request.uid', :'a', false);
select pg_temp.want(public.playlist_ask(:'l', array[:'b']::uuid[]) #>> '{refused,0,why}' like 'They said no%', 'and isn''t asked again right away');
select public.playlist_ask(:'l', array[:'e']::uuid[]);
set role anon; select set_config('request.uid', '', false);
select pg_temp.want((select count(*) from public.playlist_people) = 0, 'strangers don''t see open invites');
set role authenticated; select set_config('request.uid', :'e', false); select public.playlist_answer(:'l', true);
set role anon; select set_config('request.uid', '', false);
select pg_temp.want((select count(*) from public.playlist_people) = 1, 'they see who builds it');
set role authenticated; select set_config('request.uid', :'e', false); insert into public.blocks (blocker_id, blocked_id) values (:'e', :'a');
reset role;
select pg_temp.want((select count(*) from public.playlist_people where user_id = :'e') = 0, 'a block takes the person off the playlist at once');
delete from public.blocks; insert into public.social_prefs (user_id, together_from) values (:'e', 'off'); set role authenticated; select set_config('request.uid', :'a', false);
select pg_temp.want(public.playlist_ask(:'l', array[:'e']::uuid[]) #>> '{refused,0,why}' like 'This person isn''t joining%' and not exists (select 1 from public.playlist_friends(:'l') where handle = 'eve'), 'someone who turned it off can''t be asked');
select pg_temp.want(pg_temp.try(format('insert into public.playlist_people (playlist_id, user_id, state) values (%L, %L, ''in'')', :'l', :'d')) like 'permission denied%', 'nobody writes the list of people by hand');
select pg_temp.want(pg_temp.try(format('insert into public.reports (reporter_id, target_type, target_id, reason) values (%L, ''playlist'', %L, ''rude name'')', :'a', :'l')) = 'fine', 'a playlist can be reported');
reset role; delete from public.social_prefs; delete from public.notifications; delete from public.playlists;

-- ---------------------------------------------------------------- group messages
set role authenticated; select set_config('request.uid', :'a', false);
select pg_temp.want(pg_temp.try(format('select public.group_start(array[%L]::uuid[])', :'c')) = 'You can add people who follow you back.', 'a group needs people who follow back');
select public.group_start(array[:'b', :'c']::uuid[], '  Night shift ') ->> 'id' as g \gset
select pg_temp.want((select count(*) from jsonb_array_elements(public.group_look(:'g') -> 'people')) = 2 and public.group_look(:'g') #>> '{group,name}' = 'Night shift', 'ann starts one with bob; cat, who doesn''t follow back, isn''t in');
select pg_temp.want(pg_temp.try('select count(*) from public.group_messages') like 'permission denied%' and pg_temp.try('select count(*) from public.group_people') like 'permission denied%', 'the tables are closed');
select public.group_say(:'g', 'hello bob', null) as m1 \gset
select public.group_say(:'g', '', :'s2');
select pg_temp.want(pg_temp.try(format('select public.group_say(%L, ''  '')', :'g')) = 'Write something first', 'no empty messages');
select set_config('request.uid', :'b', false);
select pg_temp.want(public.messages_waiting() = 2 and public.group_list() #>> '{0,unread}' = '2' and public.group_list() #>> '{0,last,sender,handle}' = 'ann' and (select count(*) from public.notifications where kind = 'group_in' and group_id = :'g') = 1, 'bob has an alert and two unread');
select pg_temp.want((select string_agg(coalesce(m ->> 'what', '') || ':' || coalesce(m #>> '{song,title}', m ->> 'body'), '|') from jsonb_array_elements(public.group_look(:'g') -> 'messages') m) = 'in:|say:hello bob|say:Two', 'he reads who joined, the words and the song');
select pg_temp.want(public.messages_waiting() = 0 and (select read_at is not null from public.notifications where kind = 'group_in'), 'and then nothing waits');
select pg_temp.want(pg_temp.try(format('select public.group_add(%L, array[%L]::uuid[])', :'g', :'e')) like 'Only the person who looks after%' and pg_temp.try(format('select public.group_rename(%L, ''x'')', :'g')) like 'Only the person%', 'only ann adds people or names it');
select set_config('request.uid', :'d', false);
select pg_temp.want(pg_temp.try(format('select public.group_look(%L)', :'g')) = 'You''re not in this group' and pg_temp.try(format('select public.group_say(%L, ''x'')', :'g')) = 'You''re not in this group' and pg_temp.try(format('select public.group_report(%L, ''x y z'')', :'m1')) = 'You''re not in this group' and pg_temp.try(format('insert into public.reports (reporter_id, target_type, target_id, reason) values (%L, ''group_message'', %L, ''snoop'')', :'d', :'m1')) = 'That is gone already' and public.group_list() = '[]', 'dan, outside, gets nothing, by no door');
select set_config('request.uid', :'a', false);
select pg_sleep(1.1);
select public.group_add(:'g', array[:'e']::uuid[]);
select set_config('request.uid', :'e', false);
select pg_temp.want((select count(*) from jsonb_array_elements(public.group_look(:'g') -> 'messages') m where m ->> 'what' = 'say') = 0, 'eve sees nothing from before she joined');
select public.group_say(:'g', 'eve here');
insert into public.blocks (blocker_id, blocked_id) values (:'e', :'b');
select set_config('request.uid', :'b', false);
select pg_temp.want((public.group_look(:'g') #>> '{group,blocked}')::boolean and not (public.group_look(:'g') -> 'messages')::text like '%eve here%', 'after a block bob doesn''t see eve''s messages');
select public.group_say(:'g', 'bob again');
select set_config('request.uid', :'e', false);
select pg_temp.want(not (public.group_look(:'g') -> 'messages')::text like '%bob again%' and public.messages_waiting() = 0, 'nor she his, and they don''t count as unread');
select public.group_leave(:'g');
select pg_temp.want(public.group_list() = '[]', 'eve leaves');
delete from public.blocks where blocker_id = :'e';
select set_config('request.uid', :'a', false);
select pg_temp.want(public.group_add(:'g', array[:'e']::uuid[]) #>> '{refused,0,why}' like 'They left this group%', 'and can''t be put back in');
select pg_temp.want(jsonb_array_length(public.group_look(:'g', now() + interval '1 minute') -> 'messages') = 0, 'a later look brings only what is new');
select public.group_report(id, 'rude') from (select (m ->> 'id')::uuid id from jsonb_array_elements(public.group_look(:'g') -> 'messages') m where m ->> 'body' = 'bob again') q;
reset role;
select pg_temp.want((select x ->> 'preview' = 'bob again' and x ->> 'author_handle' = 'Bob_99' and not (x ->> 'hidden')::boolean from json_array_elements(public.admin_mod_data('open')) x where x ->> 'target_type' = 'group_message'), 'a moderator sees the reported message, and only that');
select public.admin_mod_resolve('other', (select target_id from public.reports where target_type = 'group_message'), 'hide');
select pg_temp.want((select (x ->> 'hidden')::boolean and x ->> 'status' = 'actioned' from json_array_elements(public.admin_mod_data('all')) x where x ->> 'target_type' = 'group_message'), 'hiding it closes the report');
set role authenticated;
select pg_temp.want((select bool_or((m ->> 'hidden')::boolean and m ->> 'body' = '') from jsonb_array_elements(public.group_look(:'g') -> 'messages') m), 'and can hide it');
select public.group_quiet(:'g', true);
select set_config('request.uid', :'b', false); select public.group_say(:'g', 'psst');
select set_config('request.uid', :'a', false);
select pg_temp.want(public.messages_waiting() = 0 and public.group_list() #>> '{0,unread}' = '1', 'a quiet group is not on the dot');
select pg_temp.want((select count(*) from generate_series(1, 9) i where pg_temp.try(format('select public.group_say(%L, ''n'')', :'g')) = 'fine') between 1 and 6, 'no flooding');
select public.group_leave(:'g');
select set_config('request.uid', :'b', false);
select pg_temp.want(public.group_look(:'g') #>> '{group,owner_id}' = :'b', 'when ann leaves, bob looks after it');
reset role; delete from public.profiles where id = :'e'; set role authenticated;
select public.group_leave(:'g'); reset role;
select pg_temp.want((select count(*) from public.message_groups) = 0 and (select count(*) from public.group_messages) = 0, 'an empty group is gone with its messages');
insert into public.message_groups (id, owner_id) values (:'g', :'d'); insert into public.group_people (group_id, user_id, joined_at) values (:'g', :'d', now()), (:'g', :'f', now()); delete from public.profiles where id = :'d';
select pg_temp.want((select owner_id from public.message_groups) = :'f'::uuid, 'a deleted account hands its group on');

-- ---------------------------------------------------------------- phone alerts
delete from public.message_groups; delete from public.notifications; delete from public.messages;
set role authenticated; select set_config('request.uid', :'b', false);
select public.push_device_save('phone-of-bob-0000000000');
insert into public.messages (sender_id, recipient_id, body) values (:'b', :'a', 'x');
select set_config('request.uid', :'a', false);
insert into public.messages (sender_id, recipient_id, body) values (:'a', :'b', 'secret words');
reset role;
select pg_temp.want((select count(*) from net.sent) = 0, 'nothing is called while the switch is off');
update public.feature_flags set enabled = true where key = 'phone_alerts'; set role authenticated;
insert into public.messages (sender_id, recipient_id, body) values (:'a', :'b', 'secret words');
select set_config('request.uid', :'b', false); insert into public.messages (sender_id, recipient_id, body) values (:'b', :'a', 'to a person without a phone');
reset role;
select pg_temp.want((select count(*) = 1 and bool_and(body ->> 'table' = 'messages') from net.sent) and not exists (select 1 from net.sent where body::text like '%secret%'), 'one call, for the person with a phone, without the words');
select secret as k from push_private.settings \gset
select body ->> 'id' as mid from net.sent limit 1 \gset
select pg_temp.want(pg_temp.try(format('select public.push_job(''wrong'', ''messages'', %L)', :'mid')) = 'Not allowed' and length(:'k') = 64, 'only this database''s own calls count');
select pg_temp.want(public.push_job(:'k', 'messages', :'mid') = jsonb_build_object('about', jsonb_build_object('kind', 'message', 'has_song', false), 'from', public.together_person(:'a'), 'phones', jsonb_build_array('phone-of-bob-0000000000')), 'the sender learns who wrote and to which phone, not what');
insert into public.push_prefs (user_id, messages) values (:'b', false);
select pg_temp.want(public.push_job(:'k', 'messages', :'mid') -> 'phones' = '[]', 'messages off means off');
update public.push_prefs set messages = true, likes = false;
insert into public.notifications (id, user_id, actor_id, kind, song_id) values ('00000000-0000-4000-8000-000000000901', :'b', :'a', 'song_like', :'s1'), ('00000000-0000-4000-8000-000000000902', :'b', :'a', 'comment', :'s1');
select pg_temp.want(public.push_job(:'k', 'notifications', '00000000-0000-4000-8000-000000000901') -> 'phones' = '[]' and jsonb_array_length(public.push_job(:'k', 'notifications', '00000000-0000-4000-8000-000000000902') -> 'phones') = 1, 'each kind has its own switch');
update public.messages set read_at = now();
select pg_temp.want(public.push_job(:'k', 'messages', :'mid') -> 'phones' = '[]', 'read already: nothing');
insert into public.blocks (blocker_id, blocked_id) values (:'b', :'a');
select pg_temp.want(public.push_job(:'k', 'notifications', '00000000-0000-4000-8000-000000000902') -> 'phones' = '[]', 'blocked: nothing');
delete from public.blocks; truncate net.sent;
set role authenticated; select set_config('request.uid', :'a', false);
select public.group_start(array[:'b']::uuid[]) ->> 'id' as g \gset
select public.group_say(:'g', 'hi') as gm \gset
reset role;
select pg_temp.want((select count(*) from net.sent where body ->> 'table' = 'group_messages') = 1 and public.push_job(:'k', 'group_messages', :'gm') #>> '{phones,0}' = 'phone-of-bob-0000000000', 'a group message reaches the others'' phones');
update public.group_people set quiet = true; truncate net.sent; set role authenticated; select public.group_say(:'g', 'hi 2'); reset role;
select pg_temp.want((select count(*) from net.sent) = 0, 'not from a quiet group');
drop function net.http_post(text, jsonb, jsonb, integer);
set role authenticated;
select pg_temp.want(pg_temp.try(format('insert into public.messages (sender_id, recipient_id, body) values (%L, %L, ''still arrives'')', :'a', :'b')) = 'fine', 'a broken sender never stops a message');
select pg_temp.want(pg_temp.try('select * from push_private.settings') like 'permission denied%' and pg_temp.try('select public.push_job('''', '''', null)') like 'permission denied%', 'the secret and the sender''s door are closed');
reset role;
