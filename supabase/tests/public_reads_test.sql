-- Run by scripts/new-public-api-db-test.sh after public_api_test.sql and 20261227190000_onus_public_reads.sql.
\set ON_ERROR_STOP on
select t.as_user(null);
insert into public.song_dislikes (song_id, user_id) values (t.s(1), t.u(5));
insert into public.heat_votes (song_id, user_id) values (t.s(1), t.u(5));
insert into public.comments (id, song_id, author_id, body) values (t.u(50), t.s(1), t.u(5), 'x');
insert into public.comment_votes (comment_id, user_id, value) values (t.u(50), t.u(1), 1), (t.u(50), t.u(2), -1);
insert into public.reactions (target_type, target_id, user_id, emoji) values ('song', t.s(1), t.u(5), 'x');
insert into public.posts (id, author_id, body) values (t.u(60), t.u(1), 'x'); insert into public.post_likes (post_id, user_id) values (t.u(60), t.u(2));
insert into public.accidents (id, song_id) values (t.u(70), t.s(1)); insert into public.accident_votes (accident_id, user_id) values (t.u(70), t.u(2));
insert into public.genre_follows (user_id, genre) values (t.u(1), 'Pop'), (t.u(2), 'Folk');
insert into public.feature_flags (key, enabled, label, updated_by) values ('hosts', true, 'Hosts', t.u(9));

set role anon;
-- What the screens ask for, word for word (src/lib/songFiles.ts, src/components/SongMedia.tsx, src/lib/features/songFile.ts, the app's src/app/songs.ts, scripts/levels, scripts/host-clips).
select t.ok((select count(*) > 0 from (select song_id, r2_key, car_r2_key, content_type, paid_download_confirmed_at, radio_grace_until, stream_license_at, stream_license_grace_until from public.radio_tracks where status = 'active') q), 'signed out: a song page still finds its file');
select t.ok((select count(*) > 0 from (select id, song_id, uploader_id, status, on_radio, explicit, duration_ms, content_type, byte_size, car_r2_key, car_byte_size, suno_plan, paid_download_confirmed_at, radio_grace_until, stream_license_at, pro_group, stream_license_grace_until, created_at
  from public.radio_tracks where status <> 'removed' order by created_at desc) q), 'signed out: the audio file card still works');
select t.fails('select report_count from public.radio_tracks', 'permission denied%', 'signed out: no report counts');
select t.fails('select import_batch, standing_rights_id, rights_confirmed_at, status_changed_at, is_first_upload from public.radio_tracks', 'permission denied%', 'signed out: no import batch or rights record');
select t.ok((select like_count = 1 and dislike_count = 1 and heat_count = 1 and reaction_count = 1 and comment_count = 1 from public.song_conversation_stats where song_id = t.s(1)) and (select like_count = 2 from public.song_stats where song_id = t.s(2)), 'signed out: song counts are the same');
select t.ok((select ups = 1 and downs = 1 from public.comment_scores where comment_id = t.u(50)) and (select like_count = 1 from public.post_stats) and (select n = 1 from public.reaction_counts) and (select metoo_count = 1 from public.accident_vault), 'signed out: comment, post, reaction and accident counts too');
select t.ok((select count(*) > 0 from public.trending_songs(90, 12)), 'signed out: trending still works');
select t.fails('select user_id from public.song_likes', 'permission denied%', 'signed out: not who liked a song');
select t.fails('select * from public.song_dislikes', 'permission denied%', 'nor who disliked it');
select t.fails('select user_id from public.heat_votes', 'permission denied%', 'nor who gave it heat');
select t.fails('select user_id from public.comment_votes', 'permission denied%', 'nor who voted on a comment');
select t.fails('select user_id from public.reactions', 'permission denied%', 'nor who reacted');
select t.fails('select user_id from public.post_likes', 'permission denied%', 'nor who liked a post');
select t.fails('select user_id from public.accident_votes', 'permission denied%', 'nor who voted on a happy accident');
select t.fails('select genre from public.genre_follows', 'permission denied%', 'nor who follows a genre');
select t.ok((select count(*) = 1 from (select key, enabled from public.feature_flags) q), 'signed out: switches still read');
select t.fails('select updated_by from public.feature_flags', 'permission denied%', 'but not who changed them');
select t.ok(jsonb_array_length(public.car_songs('new')) = 5 and jsonb_array_length(public.car_songs('creator', 'Night_Owl')) = 1 and jsonb_array_length(public.car_songs('search', 'cafe')) = 0 and jsonb_array_length(public.car_songs('search', 'night bus')) = 1
  and jsonb_array_length(public.car_songs('playlist', '20000000-0000-4000-8000-000000000001')) = 5 and public.car_songs('liked') = '[]', 'signed out: the car''s lists are the same, without the hidden song');
reset role;

select t.as_user(1); set role authenticated;
select t.ok((select count(*) = 1 from public.song_likes where user_id = t.u(1) and song_id = t.s(2)) and (select count(*) = 1 from public.genre_follows), 'signed in: your own likes and genres');
select t.ok(jsonb_array_length(public.car_songs('liked')) = 2 and jsonb_array_length(public.car_songs('creator', 'Night_Owl')) = 2, 'signed in: liked songs, and your own hidden song in your list');
select t.fails('select report_count from public.radio_tracks', 'permission denied%', 'signed in: no report counts either');
insert into public.genre_follows (user_id, genre) values (t.u(1), 'Rock'); delete from public.genre_follows where user_id = t.u(1) and genre = 'Rock';
insert into public.song_likes (song_id, user_id) values (t.s(6), t.u(1)); delete from public.song_likes where song_id = t.s(6) and user_id = t.u(1);
select t.ok(true, 'signed in: liking and following a genre still work');
reset role;
