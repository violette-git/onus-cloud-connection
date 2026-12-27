-- Run by scripts/new-public-api-db-test.sh after the stub and the migration (twice). Every line "ok" is a check.
\set ON_ERROR_STOP on
create schema t;
create function t.ok(p boolean, what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function t.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.s(n int) returns uuid language sql immutable as $$ select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.as_user(n int) returns void language sql as $$ select set_config('request.uid', case when n is null then '' else t.u(n)::text end, false) $$;
create table t.keys (who text primary key, key text, id uuid);
-- One call the way the worker makes it: as a signed-out visitor, with a key.
create function t.call(p_who text, p_route text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare v jsonb; v_key text := coalesce((select k.key from t.keys k where k.who = p_who), p_who);
begin
  set local role anon; v := public.public_api(v_key, p_route, p); reset role; return v;
end $$;
create function t.fails(p_sql text, p_like text, what text) returns void language plpgsql as $$
declare v_msg text;
begin
  begin execute p_sql; exception when others then v_msg := sqlerrm; end;
  perform t.ok(v_msg like p_like, what || case when v_msg like p_like then '' else ' (got ' || coalesce(v_msg, 'no error') || ')' end);
end $$;
create function t.titles(v jsonb) returns text language sql as $$ select string_agg(x ->> 'title', '|' order by n) from jsonb_array_elements(coalesce(v #> '{body,data}', '[]')) with ordinality q(x, n) $$;
create function t.handles(v jsonb) returns text language sql as $$ select string_agg(x ->> 'handle', '|' order by n) from jsonb_array_elements(coalesce(v #> '{body,data}', '[]')) with ordinality q(x, n) $$;
create function t.fresh() returns void language sql as $$ delete from public.api_usage where true $$;
grant usage on schema t to anon, authenticated; grant execute on all functions in schema t to anon, authenticated;

-- ---------------------------------------------------------------- people, songs, playlists, radio
insert into auth.users (id, email) select t.u(n), 'person' || n || '@private.example' from generate_series(1, 20) n;
insert into public.profiles (id, handle, display_name, bio, genres, ai_tools, location, links, instruments, voice_type, last_active_at, created_at) values
  (t.u(1), 'Night_Owl', 'Night Owl', 'Makes slow songs.', '{Ambient,Lo-fi}', '{suno}', 'SECRETCITY', '{https://secretlink.example}', '{SECRETPIANO}', 'SECRETVOICE', now(), '2026-10-05 10:00+00'),
  (t.u(2), 'beatriz', 'Béatriz Ñu', '', '{Pop}', '{}', null, '{}', '{}', null, null, '2026-11-01 10:00+00'),
  (t.u(3), 'saysno', 'Says No', 'Nope', '{Pop}', '{}', null, '{}', '{}', null, null, '2026-11-02 10:00+00'),
  (t.u(4), 'banned', 'Banned One', '', '{Pop}', '{}', null, '{}', '{}', null, null, '2026-11-03 10:00+00'),
  (t.u(5), 'plain', '', '', '{}', '{}', null, '{}', '{}', null, null, '2026-11-04 10:00+00'),
  (t.u(6), 'dev', 'Dev', '', '{}', '{}', null, '{}', '{}', null, null, '2026-11-05 10:00+00'),
  (t.u(7), 'leaves', 'Leaves', '', '{}', '{}', null, '{}', '{}', null, null, '2026-11-06 10:00+00'),
  (t.u(8), 'mod', 'Mod', '', '{}', '{}', null, '{}', '{}', null, null, '2026-11-07 10:00+00'),
  (t.u(9), 'owner', 'Owner', '', '{}', '{}', null, '{}', '{}', null, null, '2026-11-08 10:00+00'),
  (t.u(10), 'dev2', 'Dev Two', '', '{}', '{}', null, '{}', '{}', null, null, '2026-11-09 10:00+00');
insert into public.radio_admins values (t.u(9)); insert into public.admin_roles values (t.u(9), 'owner'), (t.u(8), 'moderator');
insert into public.songs (id, owner_id, title, description, genres, created_at, suno_url, cover_url, style, made_with, made_plan, model_version, ai_level, source_url, hidden_at, hidden_reason, credits) values
  (t.s(1), t.u(1), 'Night Bus Home', 'A ride.', '{Ambient,R&B}', '2026-12-01 10:00:00.123456+00', 'https://suno.com/song/aaaaaaaa-0000-4000-8000-000000000001', 'https://cdn1.suno.ai/image_secret.jpeg', 'SECRETSTYLE', 'suno', 'SECRETPLAN', 'v5', 'ai_core', null, null, null, 'SECRETCREDIT'),
  (t.s(2), t.u(2), 'Café del Sol', null, '{Pop}', '2026-12-02 10:00+00', 'https://suno.com/song/aaaaaaaa-0000-4000-8000-000000000002', 'https://cdn2.suno.ai/x.jpeg', null, 'suno', null, 'v4.5+', 'no_ai', null, null, null, null),
  (t.s(3), t.u(3), 'No thanks song', null, '{Pop}', '2026-12-03 10:00+00', 'https://suno.com/song/aaaaaaaa-0000-4000-8000-000000000003', null, null, 'suno', null, null, null, null, null, null, null),
  (t.s(4), t.u(4), 'Banned song', null, '{Pop}', '2026-12-04 10:00+00', 'https://suno.com/song/aaaaaaaa-0000-4000-8000-000000000004', null, null, 'suno', null, null, null, null, null, null, null),
  (t.s(5), t.u(1), 'Hidden song', null, '{Pop}', '2026-12-05 10:00+00', 'https://suno.com/song/aaaaaaaa-0000-4000-8000-000000000005', null, null, 'suno', null, null, null, null, now(), 'SECRETREASON', null),
  (t.s(6), t.u(5), '100% Sugar_Free', null, '{Hip hop}', '2026-12-06 10:00+00', null, null, null, 'treblo', null, null, 'ai_generated', 'https://treblo.com/song/x', null, null, null),
  (t.s(7), t.u(7), 'Leaving soon', null, '{Folk}', '2026-12-07 10:00+00', null, null, null, 'udio', null, null, 'ai_production', 'https://www.udio.com/songs/x', null, null, null);
insert into public.song_likes (song_id, user_id) values (t.s(2), t.u(1)), (t.s(2), t.u(5)), (t.s(1), t.u(2)), (t.s(3), t.u(1)), (t.s(3), t.u(2)), (t.s(3), t.u(5));
insert into public.follows (follower_id, followee_id) values (t.u(2), t.u(1)), (t.u(5), t.u(1));
insert into public.playlists (id, owner_id, title, description, kind, created_at) values
  ('20000000-0000-4000-8000-000000000001', t.u(1), 'Mixed bag', 'Everyone', 'playlist', '2026-12-10 10:00+00'), ('20000000-0000-4000-8000-000000000002', t.u(3), 'No list', null, 'playlist', '2026-12-11 10:00+00'),
  ('20000000-0000-4000-8000-000000000003', t.u(2), 'Sol, the album', null, 'album', '2026-12-12 10:00+00'), ('20000000-0000-4000-8000-000000000004', t.u(4), 'Banned list', null, 'playlist', '2026-12-13 10:00+00');
insert into public.playlist_songs (playlist_id, song_id, position) select '20000000-0000-4000-8000-000000000001', t.s(n), 10 - n from generate_series(1, 6) n;
insert into public.playlist_songs (playlist_id, song_id, position) values ('20000000-0000-4000-8000-000000000003', t.s(2), 1);
insert into public.radio_channels (id, name, tagline, live, enabled, sort, show_closed) values ('onus', 'ONUS Radio', 'All of it', true, true, 0, false), ('heavy', 'ONUS Heavy', 'open', false, true, 10, false),
  ('rush', 'ONUS Rush', 'Soon', false, true, 15, true), ('quiet', 'Not yet', 'nope', false, true, 20, false), ('picks', 'Off', 'open', false, false, 40, true);
insert into public.radio_tracks (id, song_id, uploader_id, r2_key, car_r2_key, suno_plan, pro_group, import_batch, report_count)
  select ('30000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, t.s(n), s.owner_id, 'radio/secretfile' || n || '.mp3', 'radio/secretcar' || n || '.mp3', 'premier', 'bmi', 'SECRETBATCH', 3 from generate_series(1, 7) n join public.songs s on s.id = t.s(n);
create function t.air(p_ch text, p_song int, p_from interval, p_to interval, p_kind text default 'song') returns void language sql as $$
  insert into public.radio_plays (kind, track_id, starts_at, ends_at, host_line, channel_id) values (p_kind::public.radio_item_kind, ('30000000-0000-4000-8000-' || lpad(p_song::text, 12, '0'))::uuid, now() + p_from, now() + p_to, 'SECRETLINE', p_ch) $$;

-- ---------------------------------------------------------------- off until someone turns it on
select t.ok((select not enabled and per_key_daily = 1000 and total_daily = 20000 and per_key_minute = 60 from public.api_settings), 'the migration leaves the API off, with the agreed limits');
select t.ok(t.call('onus_' || repeat('a', 40), 'songs') #>> '{body,error,code}' = 'api_off', 'off: every call says so');
select t.ok((t.call('onus_' || repeat('a', 40), 'songs') ->> 'status')::int = 503, 'off: status 503');
select t.as_user(6);
select t.fails($$ select public.api_key_create('x') $$, 'The ONUS API is switched off%', 'off: nobody can make a key');

-- ---------------------------------------------------------------- the admin page
select t.fails($$ select public.admin_api_overview() $$, 'Only ONUS admins%', 'a member can''t open the admin page');
select t.fails($$ select public.admin_api_settings_set(true) $$, 'Only ONUS admins%', 'a member can''t turn the API on');
select t.as_user(8);
select t.fails($$ select public.admin_api_settings_set(true) $$, 'Only ONUS admins%', 'a moderator can''t either');
select t.fails($$ select public.admin_api_key_off(gen_random_uuid(), 'x') $$, 'Only ONUS admins%', 'a moderator can''t switch keys off');
select t.as_user(9);
select t.ok((public.admin_api_settings_set(true) ->> 'enabled')::boolean, 'an owner turns it on');
select t.ok((select count(*) = 1 from public.admin_audit where action = 'api.settings' and actor_handle = 'owner'), 'that is in the audit log');
select t.ok((public.admin_api_settings_set() ->> 'per_key_daily')::int = 1000 and (select count(*) = 1 from public.admin_audit), 'changing nothing writes nothing to the log');
select t.fails($$ select public.admin_api_settings_set(null, 0) $$, 'Calls a day for one key%', 'a limit of 0 is refused');
select t.fails($$ select public.admin_api_settings_set(null, null, 95000) $$, 'Calls a day for the whole API%', 'more than the site has room for is refused');

-- ---------------------------------------------------------------- keys
select t.as_user(null);
select t.fails($$ select public.api_key_create('x') $$, 'Sign in first', 'signed out: no key');
select t.as_user(6);
select t.fails($$ select public.api_key_create('  ') $$, 'Give the key a name%', 'a key needs a name');
select t.fails($$ select public.api_key_create(repeat('x', 61)) $$, 'Give the key a name%', 'a name has at most 60 characters');
with k as (select public.api_key_create('My app') j) insert into t.keys select 'dev', j ->> 'key', (j ->> 'id')::uuid from k;
select t.ok((select key ~ '^onus_[a-z2-9]{40}$' from t.keys where who = 'dev'), 'a key is onus_ and 40 characters');
select t.ok((select k.key_hash = encode(sha256(x.key::bytea), 'hex') and k.hint = right(x.key, 4) and k::text not like '%' || x.key || '%' from public.api_keys k join t.keys x on x.id = k.id), 'only its hash and last 4 characters are kept');
with k as (select public.api_key_create('Second') j) insert into t.keys select 'dev-b', j ->> 'key', (j ->> 'id')::uuid from k;
select t.ok((select count(distinct key) = 2 from t.keys), 'two keys are different');
select t.fails($$ select public.api_key_create('Third') $$, 'You already have 2 keys%', 'no third key');
select t.ok(jsonb_array_length(public.api_keys_mine() -> 'keys') = 2 and public.api_keys_mine()::text not like '%onus\_%' and public.api_keys_mine()::text !~ '[0-9a-f]{64}', 'the list never shows a key or its hash');
select t.as_user(10);
select t.ok(jsonb_array_length(public.api_keys_mine() -> 'keys') = 0, 'nobody sees someone else''s keys');
select t.fails(format('select public.api_key_revoke(%L)', (select id from t.keys where who = 'dev')), 'That key was not found', 'nobody can switch off someone else''s key');
with k as (select public.api_key_create('Dev two') j) insert into t.keys select 'dev2', j ->> 'key', (j ->> 'id')::uuid from k;
select t.as_user(7);
with k as (select public.api_key_create('Leaving') j) insert into t.keys select 'leaves', j ->> 'key', (j ->> 'id')::uuid from k;
select t.as_user(4);
with k as (select public.api_key_create('To be banned') j) insert into t.keys select 'banned', j ->> 'key', (j ->> 'id')::uuid from k;
select t.as_user(null);

select t.ok(t.call(null, 'songs') #>> '{body,error,code}' = 'missing_key' and (t.call('', 'songs') ->> 'status')::int = 401, 'no key: missing_key 401');
select t.ok(t.call('onus_' || repeat('a', 40), 'songs') #>> '{body,error,code}' = 'bad_key' and (t.call('nonsense', 'songs') ->> 'status')::int = 401, 'a wrong key: bad_key 401');
select t.ok(t.call(repeat('x', 100000), 'songs') #>> '{body,error,code}' = 'bad_key', 'a very long key: bad_key');
select t.ok((select count(*) = 0 from public.api_usage), 'calls without a good key count nothing');

-- ---------------------------------------------------------------- songs
select t.ok((t.call('dev', 'songs') ->> 'status')::int = 200, 'a good key: 200');
select t.ok(t.titles(t.call('dev', 'songs')) = 'Leaving soon|100% Sugar_Free|Banned song|No thanks song|Café del Sol|Night Bus Home', 'newest first, hidden songs left out');
insert into public.user_bans (user_id, reason) values (t.u(4), 'x');
select t.ok(t.titles(t.call('dev', 'songs')) = 'Leaving soon|100% Sugar_Free|No thanks song|Café del Sol|Night Bus Home', 'a banned person''s songs leave with the next call');
select t.as_user(3);
select t.ok(public.public_api_mine(), 'everyone is in until they say no');
select public.public_api_set(false);
select t.ok(not public.public_api_mine(), 'a person says no, and reads it back');
select t.as_user(null);
select t.ok(t.titles(t.call('dev', 'songs')) = 'Leaving soon|100% Sugar_Free|Café del Sol|Night Bus Home', 'their songs leave with the next call');
select t.ok(t.call('dev', 'song', jsonb_build_object('id', t.s(1))) #> '{body,data}' = jsonb_build_object('id', t.s(1), 'title', 'Night Bus Home', 'artist', jsonb_build_object('handle', 'Night_Owl', 'name', 'Night Owl', 'page', 'https://onus.social/u/Night_Owl'),
  'page', 'https://onus.social/songs/' || t.s(1), 'description', 'A ride.', 'genres', '["Ambient","R&B"]'::jsonb, 'made_with', 'suno', 'model_version', 'v5', 'ai_label', 'AI+Human',
  'source_url', 'https://suno.com/song/aaaaaaaa-0000-4000-8000-000000000001', 'image', 'https://onus.social/og/song/' || t.s(1) || '.png', 'likes', 1, 'added_at', '2026-12-01T10:00:00Z'), 'one song has exactly the agreed fields');
select t.ok(t.call('dev', 'song', jsonb_build_object('id', t.s(6))) #>> '{body,data,source_url}' = 'https://treblo.com/song/x', 'a song from another tool links to that tool');
select t.ok(t.call('dev', 'song', jsonb_build_object('id', t.s(6))) #>> '{body,data,artist,name}' = 'plain', 'no display name: the handle is the name');
select t.ok((select bool_and((t.call('dev', 'song', jsonb_build_object('id', t.s(n))) ->> 'status')::int = 404) from unnest(array[3, 4, 5, 99]) n), 'said no, banned, hidden and unknown songs: 404');
select t.ok(t.call('dev', 'song', '{"id": "x"}') #>> '{body,error,code}' = 'bad_request', 'an id that is no id: bad_request');
select t.ok(t.titles(t.call('dev', 'songs', '{"q": "HOME night"}')) = 'Night Bus Home', 'words in any order, any case');
select t.ok(t.titles(t.call('dev', 'songs', '{"q": "cafe"}')) = 'Café del Sol' and t.titles(t.call('dev', 'songs', '{"q": "CAFÉ"}')) = 'Café del Sol', 'with or without accents');
select t.ok(t.titles(t.call('dev', 'songs', '{"q": "beatriz nu"}')) = 'Café del Sol' and t.titles(t.call('dev', 'songs', '{"q": "@night_o"}')) = 'Night Bus Home', 'by artist name, handle or part of it');
select t.ok(t.titles(t.call('dev', 'songs', '{"q": "ambient bus"}')) = 'Night Bus Home', 'by genre and title together');
select t.fresh();
select t.ok(t.titles(t.call('dev', 'songs', '{"q": "%"}')) = '100% Sugar_Free' and t.titles(t.call('dev', 'songs', '{"q": "_"}')) = '100% Sugar_Free|Night Bus Home', '% and _ are only characters');
select t.ok(t.titles(t.call('dev', 'songs', '{"q": "\\"}')) is null and (t.call('dev', 'songs', jsonb_build_object('q', '''; drop table public.songs; --')) ->> 'status')::int = 200, 'backslashes and quotes do no harm');
select t.ok(t.call('dev', 'songs', jsonb_build_object('q', repeat('x', 101))) #>> '{body,error,message}' like '"q" can be up to 100%', 'a search has at most 100 characters');
select t.ok((t.call('dev', 'songs', jsonb_build_object('q', repeat('a ', 50))) ->> 'status')::int = 200, 'many small words are fine');
select t.ok(t.titles(t.call('dev', 'songs', '{"artist": "@night_owl"}')) = 'Night Bus Home', 'by artist, any case');
select t.ok(t.titles(t.call('dev', 'songs', '{"artist": "saysno"}')) is null and (t.call('dev', 'songs', '{"artist": "saysno"}') ->> 'status')::int = 200, 'an artist who said no gives an empty list');
select t.ok(t.titles(t.call('dev', 'songs', '{"genre": "hip HOP"}')) = '100% Sugar_Free', 'by genre');
select t.ok(t.titles(t.call('dev', 'songs', '{"made_with": "udio"}')) = 'Leaving soon', 'by tool');
select t.ok(t.titles(t.call('dev', 'songs', '{"ai_label": "AI+Human"}')) = 'Night Bus Home' and t.titles(t.call('dev', 'songs', '{"ai_label": "AI Human"}')) = 'Night Bus Home', 'by label, with a plus sign or the space it turns into');
select t.ok((select string_agg(t.titles(t.call('dev', 'songs', jsonb_build_object('ai_label', l))), '|') from unnest(array['AI', 'Human+AI', 'Human']) l) = '100% Sugar_Free|Leaving soon|Café del Sol', 'each label finds its own');
select t.ok(t.titles(t.call('dev', 'songs', '{"sort": "liked"}')) = 'Café del Sol|Night Bus Home|Leaving soon|100% Sugar_Free', 'most liked first');
select t.ok((select bool_and(t.call('dev2', 'songs', p) #>> '{body,error,code}' = 'bad_request' and t.call('dev2', 'songs', p) #>> '{body,error,message}' like '%"' || (select k from jsonb_object_keys(p) k) || '"%') from unnest(array[
  '{"limit": "0"}', '{"limit": "51"}', '{"limit": "ten"}', '{"limit": "-1"}', '{"limit": "99999999999"}', '{"sort": "best"}', '{"made_with": "abc"}', '{"ai_label": "Robot"}', '{"cursor": "x"}', '{"style": "x"}']::jsonb[]) p), 'every wrong value: bad_request, naming the field');
select t.ok(t.call('dev2', 'songs', '{"artist": "a b"}') #>> '{body,error,code}' = 'bad_request' and t.call('dev2', 'nothing') #>> '{body,error,code}' = 'not_found', 'a wrong handle and an unknown path');
select t.ok(t.call('dev2', 'songs', jsonb_build_object('q', repeat('é', 5000))) #>> '{body,error,code}' = 'bad_request', 'a huge call is refused');
select t.fresh();

-- ---------------------------------------------------------------- artists, playlists, search
select t.ok(t.handles(t.call('dev', 'artists')) = 'dev2|owner|mod|leaves|dev|plain|beatriz|Night_Owl', 'artists: no banned person, nobody who said no');
select t.ok(t.call('dev', 'artist', '{"handle": "night_owl"}') #> '{body,data}' = '{"handle": "Night_Owl", "name": "Night Owl", "page": "https://onus.social/u/Night_Owl", "bio": "Makes slow songs.", "genres": ["Ambient", "Lo-fi"], "tools": ["suno"],
  "open_to_collabs": true, "open_to_requests": true, "song_count": 1, "followers": 2, "joined": "2026-10"}'::jsonb, 'one artist has exactly the agreed fields, and hidden songs don''t count');
select t.ok((select bool_and((t.call('dev', r, jsonb_build_object('handle', h)) ->> 'status')::int = 404) from unnest(array['saysno', 'banned', 'nobody_here']) h, unnest(array['artist', 'artist_songs']) r), 'said no, banned and unknown artists: 404');
select t.ok(t.titles(t.call('dev', 'artist_songs', '{"handle": "Night_Owl"}')) = 'Night Bus Home', 'an artist''s songs, without the hidden one');
select t.ok(t.handles(t.call('dev', 'artists', '{"q": "nu beat"}')) = 'beatriz' and t.handles(t.call('dev', 'artists', '{"genre": "lo-fi"}')) = 'Night_Owl', 'artists by name and by genre');
select t.ok(t.titles(t.call('dev', 'playlists')) = 'Sol, the album|Mixed bag', 'playlists: none by banned people or people who said no');
select t.ok(t.titles(t.call('dev', 'playlists', '{"kind": "album"}')) = 'Sol, the album' and t.titles(t.call('dev', 'playlists', '{"q": "bag owl"}')) = 'Mixed bag' and t.titles(t.call('dev', 'playlists', '{"artist": "beatriz"}')) = 'Sol, the album', 'playlists by kind, words and owner');
select t.ok((select string_agg(x ->> 'title', '|' order by n) from jsonb_array_elements(t.call('dev', 'playlist', '{"id": "20000000-0000-4000-8000-000000000001"}') #> '{body,data,songs}') with ordinality q(x, n)) = '100% Sugar_Free|Café del Sol|Night Bus Home', 'one playlist: its songs in order, without the ones to leave out');
select t.ok((t.call('dev', 'playlist', '{"id": "20000000-0000-4000-8000-000000000001"}') #> '{body,data}') - 'songs' = '{"id": "20000000-0000-4000-8000-000000000001", "title": "Mixed bag", "kind": "playlist", "description": "Everyone", "song_count": 3,
  "owner": {"handle": "Night_Owl", "name": "Night Owl", "page": "https://onus.social/u/Night_Owl"}, "page": "https://onus.social/playlists/20000000-0000-4000-8000-000000000001"}'::jsonb, 'and exactly the agreed fields');
select t.ok((select bool_and((t.call('dev', 'playlist', jsonb_build_object('id', '20000000-0000-4000-8000-00000000000' || n)) ->> 'status')::int = 404) from unnest(array[2, 4, 9]) n), 'playlists of people to leave out: 404');
select t.ok(t.call('dev', 'search', '{"q": "sol"}') #>> '{body,data,songs,0,title}' = 'Café del Sol' and t.call('dev', 'search', '{"q": "sol"}') #>> '{body,data,playlists,0,title}' = 'Sol, the album' and t.call('dev', 'search', '{"q": "beatriz"}') #>> '{body,data,artists,0,handle}' = 'beatriz', 'search looks in all three');
select t.ok(t.call('dev', 'search', '{"q": "says no thanks banned"}') #> '{body,data}' = '{"songs": [], "artists": [], "playlists": []}'::jsonb and t.call('dev', 'search', '{"q": "saysno"}') #> '{body,data}' = '{"songs": [], "artists": [], "playlists": []}'::jsonb, 'search never finds anyone to leave out');
select t.ok(t.call('dev', 'search', '{"q": " @ "}') #>> '{body,error,message}' like '"q" is missing%' and t.call('dev', 'search') #>> '{body,error,code}' = 'bad_request', 'search needs words');

-- ---------------------------------------------------------------- radio
select t.fresh();
select t.ok((select string_agg((x ->> 'id') || ':' || (x ->> 'open'), '|' order by n) from jsonb_array_elements(t.call('dev', 'channels') #> '{body,data}') with ordinality q(x, n)) = 'onus:true|heavy:true|rush:false', 'channels: the open ones and the ones the radio page shows as coming');
select t.ok(t.call('dev', 'now') #> '{body,data}' = '{"channel": {"id": "onus", "name": "ONUS Radio", "tagline": "All of it", "open": true, "page": "https://onus.social/radio?ch=onus"}, "now": null, "next": null}'::jsonb, 'nothing lined up: now is null');
select t.air('onus', 1, '-1 minute', '2 minutes'), t.air('onus', 2, '2 minutes', '130 seconds', 'host'), t.air('onus', 2, '130 seconds', '5 minutes'), t.air('onus', 6, '5 minutes', '9 minutes');
create temp table before as select count(*) n from public.radio_plays;
select t.ok(t.call('dev', 'now') #>> '{body,data,now,song,title}' = 'Night Bus Home' and t.call('dev', 'now') #>> '{body,data,now,kind}' = 'song' and t.call('dev', 'now') #>> '{body,data,next,song,title}' = 'Café del Sol', 'now and next');
select t.ok((t.call('dev', 'now') #>> '{body,data,now,ends_at}')::timestamptz between now() + interval '119 seconds' and now() + interval '121 seconds', 'with the times');
select t.ok((select n from before) = (select count(*) from public.radio_plays), 'asking writes nothing to the radio');
update public.radio_plays set starts_at = starts_at - interval '125 seconds', ends_at = ends_at - interval '125 seconds' where true;
select t.ok(t.call('dev', 'now', '{"channel": "onus"}') #>> '{body,data,now,kind}' = 'host' and t.call('dev', 'now') #> '{body,data,now,song}' = 'null'::jsonb and t.call('dev', 'now')::text not like '%SECRETLINE%', 'a host is talking: no words of theirs');
select t.ok((select bool_and(v #> '{body,data,now,song}' = 'null'::jsonb and v #>> '{body,data,now,kind}' = 'song' and v #>> '{body,data,now,ends_at}' is not null) from (
  select t.call('dev', 'now', '{"channel": "heavy"}') v from (select t.air('heavy', 3, '-1 minute', '2 minutes')) z offset 0) q), 'a song by someone who said no: only that a song is playing');
delete from public.radio_plays where channel_id = 'heavy'; select t.air('heavy', 5, '-1 minute', '2 minutes'), t.air('heavy', 4, '2 minutes', '4 minutes');
select t.ok(t.call('dev', 'now', '{"channel": "heavy"}') #> '{body,data,now,song}' = 'null'::jsonb and t.call('dev', 'now', '{"channel": "heavy"}') #> '{body,data,next,song}' = 'null'::jsonb, 'the same for a hidden song and a banned person');
select t.ok(t.call('dev', 'now', '{"channel": "rush"}') #> '{body,data,now}' = 'null'::jsonb and t.call('dev', 'now', '{"channel": "rush"}') #>> '{body,data,channel,open}' = 'false', 'a channel that isn''t open yet plays nothing');
select t.ok((select bool_and((t.call('dev', 'now', jsonb_build_object('channel', c)) ->> 'status')::int = 404) from unnest(array['quiet', 'picks', 'x%', '']) c where c <> ''), 'channels the site doesn''t show: 404');

-- ---------------------------------------------------------------- pages
select t.fresh();
insert into public.songs (id, owner_id, title, genres, created_at, made_with) select t.s(1000 + n), t.u(5), 'Paged ' || n, '{Paged}', '2026-11-20 10:00+00'::timestamptz + (n / 3) * interval '1 microsecond', 'other' from generate_series(1, 47) n;
insert into public.song_likes (song_id, user_id) select t.s(1000 + n), t.u(u) from generate_series(1, 47) n, generate_series(1, 5) u where n % 5 >= u;
create function t.walk(p_route text, p jsonb, p_size int) returns text[] language plpgsql as $$
declare v jsonb; v_next text; v_all text[] := '{}'; v_n int := 0;
begin
  loop
    perform t.fresh();
    v := t.call('dev', p_route, p || jsonb_build_object('limit', p_size::text) || case when v_next is null then '{}'::jsonb else jsonb_build_object('cursor', v_next) end);
    if (v ->> 'status')::int <> 200 then raise exception '%', v; end if;
    v_all := v_all || array(select x ->> 'title' from jsonb_array_elements(v #> '{body,data}') with ordinality q(x, n) order by n);
    v_next := v #>> '{body,next}'; v_n := v_n + 1;
    -- a new song while someone turns pages must not move anything
    if p_route = 'songs' and v_n = 2 and not p ? 'sort' then insert into public.songs (id, owner_id, title, genres, made_with) values (gen_random_uuid(), t.u(5), 'Just added', '{Paged}', 'other'); end if;
    exit when v_next is null; if v_n > 60 then raise exception 'pages never end'; end if;
  end loop;
  return v_all;
end $$;
select t.ok(t.walk('songs', '{"genre": "paged"}', 7) = array(select s.title from public.songs s where s.genres = '{Paged}' and s.title <> 'Just added' order by s.created_at desc, s.id desc), 'newest: every song once, in order, page by page, even with the same time');
delete from public.songs where title = 'Just added';
select t.ok((select cardinality(w) = 47 and (select count(distinct x) from unnest(w) x) = 47 from (select t.walk('songs', '{"genre": "paged", "sort": "liked", "q": "paged"}', 10) w) q), 'most liked: every song once');
delete from public.songs where title = 'Just added';
select t.fresh();
select t.ok(t.call('dev', 'songs', '{"genre": "paged", "limit": "47"}') #> '{body,next}' = 'null'::jsonb and t.call('dev', 'songs', '{"genre": "paged", "limit": "46"}') #>> '{body,next}' is not null, 'next is null on the last page, even a full one');
select t.ok(t.call('dev', 'songs', jsonb_build_object('sort', 'liked', 'cursor', t.call('dev', 'songs', '{"limit": "2"}') #>> '{body,next}')) #>> '{body,error,message}' like '"cursor" does not fit%', 'a cursor from another sort is refused');

-- ---------------------------------------------------------------- nothing kept back in any answer
select t.fresh();
create temp table answers as
  select t.call('dev', r, p) as a from (values ('songs', '{"limit": "50"}'::jsonb), ('songs', '{"sort": "liked"}'), ('song', jsonb_build_object('id', t.s(1))), ('artists', '{"limit": "50"}'), ('artist', '{"handle": "Night_Owl"}'), ('artist_songs', '{"handle": "Night_Owl"}'),
    ('playlists', '{}'), ('playlist', '{"id": "20000000-0000-4000-8000-000000000001"}'), ('search', '{"q": "night"}'), ('search', '{"q": "secret"}'), ('search', '{"q": "a"}'), ('channels', '{}'), ('now', '{}'), ('now', '{"channel": "heavy"}'),
    ('song', jsonb_build_object('id', t.s(5))), ('songs', '{"limit": "x"}'), ('nothing', '{}')) q(r, p);
select t.ok((select count(*) = 17 from answers) and not exists (select 1 from answers where a::text ~* 'secret|r2_key|audio|suno\.ai|cover_url|@|style|lyrics|provenance|hidden|plan|pro_group|last_active|location|"links"|instrument|voice|email|user_id|owner_id|uploader'), 'no kept-back field or value in any answer');
select t.ok(not exists (select 1 from answers a, public.profiles p where a.a::text like '%' || p.id || '%') and not exists (select 1 from answers a, public.radio_tracks x where a.a::text like '%' || x.id || '%'), 'no account id and no song file id in any answer');

-- ---------------------------------------------------------------- limits
select t.fresh();
select t.ok(t.call('dev', 'channels') @> '{"limit": 1000, "remaining": 999}' and (t.call('dev', 'channels') ->> 'remaining')::int = 998, 'each call counts one');
select t.ok((select calls = 2 from public.api_usage), 'on one row');
select t.ok((t.call('dev', 'channels') ->> 'reset')::bigint = extract(epoch from date_trunc('day', now() at time zone 'UTC') + interval '1 day')::bigint, 'the reset is the next midnight UTC');
select t.ok((t.call('dev', 'songs', '{"limit": "x"}') ->> 'remaining')::int = 996, 'a call that has to be fixed counts too');
-- keep clear of the turn of a minute while counting to 60
select pg_sleep(case when extract(second from clock_timestamp()) > 50 then 61 - extract(second from clock_timestamp()) else 0 end);
select t.fresh();
select t.ok((select count(*) filter (where (x.v ->> 'status')::int = 200) = 60 and count(*) filter (where x.v #>> '{body,error,code}' = 'too_fast') = 5 from (select t.call('dev', 'channels') v from generate_series(1, 65)) x), '60 calls in a minute, then too_fast');
select t.ok((t.call('dev', 'channels') ->> 'status')::int = 429 and (t.call('dev', 'channels') ->> 'retry_after')::int between 1 and 60, 'refused calls say how long to wait');
select t.ok((select calls = 60 from public.api_usage), 'and count nothing');
select t.ok((t.call('dev2', 'channels') ->> 'status')::int = 200, 'someone else''s key still works');
update public.api_usage set minute = minute - interval '1 minute' where true;
select t.ok((t.call('dev', 'channels') ->> 'status')::int = 200, 'a minute later it works again');
select t.ok((select minute_calls = 1 and calls = 61 from public.api_usage u join t.keys k on k.id = u.key_id and k.who = 'dev'), 'with a new count for the minute');
update public.api_usage set calls = 999 where true;
select t.ok((t.call('dev', 'channels') ->> 'remaining')::int = 0 and t.call('dev', 'channels') #>> '{body,error,code}' = 'over_daily_cap' and (t.call('dev', 'channels') ->> 'retry_after')::int between 1 and 86400, 'after 1,000 calls: over_daily_cap');
create temp table tuple as select xmin::text x, ctid::text c from public.api_usage;
select t.ok((select bool_and((t.call('dev', 'channels') ->> 'status')::int = 429) from generate_series(1, 20)), '20 more are refused');
select t.ok(not exists (select xmin::text, ctid::text from public.api_usage except select * from tuple), 'refused calls write nothing at all');
update public.api_usage set day = day - 1 where true;
select t.ok((t.call('dev', 'channels') ->> 'remaining')::int = 999, 'after midnight UTC the day starts again');
insert into public.api_usage (key_id, day, calls) select id, current_date - 200, 5 from t.keys where who = 'dev2';
select t.ok((t.call('dev2', 'channels') ->> 'status')::int = 200, 'dev2''s first call today');
select t.ok(not exists (select 1 from public.api_usage where day < current_date - 91) and (select last_used_on >= current_date - 1 from public.api_keys k join t.keys x on x.id = k.id and x.who = 'dev2'), 'counts older than 90 days are gone, the key''s last day is noted');
select t.as_user(9);
select t.fresh(); select public.admin_api_settings_set(null, null, 5);
select t.ok((select count(*) filter (where (v ->> 'status')::int = 200) = 5 from (select t.call(case when n % 2 = 0 then 'dev' else 'dev2' end, 'channels') v from generate_series(1, 9) n) q), 'the limit for the whole API counts all keys together');
select t.ok(t.call('dev', 'channels') #>> '{body,error,message}' like 'The ONUS API has answered all%', 'and says so');
select public.admin_api_settings_set(null, null, 20000);
select public.admin_api_key_cap((select id from t.keys where who = 'dev'), 7);
select t.ok((t.call('dev', 'channels') ->> 'limit')::int = 7, 'a key can have its own limit');
select public.admin_api_key_cap((select id from t.keys where who = 'dev'));
select t.ok((t.call('dev', 'channels') ->> 'limit')::int = 1000, 'and get the usual one back');

-- ---------------------------------------------------------------- switching off
select t.ok((public.admin_api_overview() -> 'days' -> 29 ->> 'calls')::int >= 6 and jsonb_array_length(public.admin_api_overview() -> 'days') = 30 and (public.admin_api_overview() ->> 'opted_out')::int = 1, 'the admin page has 30 days and the number of people who said no');
select t.ok((select count(*) = 5 and bool_or(x ->> 'handle' = 'dev' and x ->> 'state' = 'on' and (x ->> 'calls_today')::int > 0) and bool_or(x ->> 'handle' = 'banned' and x ->> 'state' = 'banned') from jsonb_array_elements(public.admin_api_overview() -> 'keys') x) and public.admin_api_overview()::text !~ '[0-9a-f]{64}', 'and every key with its person, never the hash');
select t.ok(t.call('banned', 'channels') #>> '{body,error,code}' = 'key_off' and (t.call('banned', 'channels') ->> 'status')::int = 403, 'a banned person''s key stops: key_off 403');
select public.admin_api_key_off((select id from t.keys where who = 'dev'), 'Copying everything');
select t.ok(t.call('dev', 'channels') #>> '{body,error,code}' = 'key_off' and (t.call('dev-b', 'channels') ->> 'status')::int = 200, 'a key an admin switched off stops at once, the other one goes on');
select t.fails(format('select public.admin_api_key_off(%L)', (select id from t.keys where who = 'dev')), 'This key is already off', 'only once');
select t.as_user(6);
select t.ok(public.api_keys_mine() #>> '{keys,1,reason}' = 'Copying everything' and public.api_keys_mine() #>> '{keys,1,off_by}' = 'admin', 'the person sees why');
select t.fails($$ select public.api_key_create('Again') $$, 'ONUS switched one of your keys off%', 'and can''t make a new one instead');
select public.api_key_revoke((select id from t.keys where who = 'dev'));
select t.ok((select revoked_by = 'admin' from public.api_keys k join t.keys x on x.id = k.id and x.who = 'dev'), 'or hide that ONUS did it');
select t.as_user(9);
select public.admin_api_key_on((select id from t.keys where who = 'dev'));
select t.ok((t.call('dev', 'channels') ->> 'status')::int = 200, 'back on');
select t.as_user(6);
select public.api_key_revoke((select id from t.keys where who = 'dev'));
select t.ok(t.call('dev', 'channels') #>> '{body,error,message}' like 'This key was switched off by the person%', 'a person switches off their own');
with k as (select public.api_key_create('Third') j) insert into t.keys select 'dev-c', j ->> 'key', (j ->> 'id')::uuid from k;
select public.api_key_revoke((select id from t.keys where who = 'dev-c'));
select t.fails($$ select public.api_key_create('Fourth') $$, 'You made 3 keys%', 'three new keys a day, so a new key is no way around the limit');
select t.as_user(4);
select t.fails($$ select public.api_key_create('x') $$, 'Your account can''t make keys%', 'a banned person can''t make a key');
select t.as_user(9);
select t.fails(format('select public.admin_api_key_on(%L)', (select id from t.keys where who = 'dev')), 'The person switched this key off themselves%', 'an admin can''t turn on what a person turned off');
select t.ok((select array_agg(distinct action order by action) = '{api.key_cap,api.key_off,api.key_on,api.settings}' from public.admin_audit), 'every admin change is in the audit log');
select public.admin_api_settings_set(false);
select t.ok(t.call('dev-b', 'songs') #>> '{body,error,code}' = 'api_off', 'an owner turns the whole API off at once');
select public.admin_api_settings_set(true);

-- ---------------------------------------------------------------- saying yes again, being let back in, leaving ONUS
select t.as_user(3); select public.public_api_set(true); select t.as_user(null);
update public.user_bans set lifted_at = now() where user_id = t.u(4);
select t.ok((t.call('dev-b', 'song', jsonb_build_object('id', t.s(3))) ->> 'status')::int = 200 and (t.call('dev-b', 'song', jsonb_build_object('id', t.s(4))) ->> 'status')::int = 200 and (t.call('banned', 'channels') ->> 'status')::int = 200, 'both are back with the next call');
insert into public.user_bans (user_id, until) values (t.u(4), now() - interval '1 day');
select t.ok((t.call('dev-b', 'song', jsonb_build_object('id', t.s(4))) ->> 'status')::int = 200, 'a ban that has ended hides nothing');
select t.ok((t.call('leaves', 'channels') ->> 'status')::int = 200, 'the person who leaves had a working key');
delete from auth.users where id = t.u(7);
select t.ok(t.call('leaves', 'channels') #>> '{body,error,code}' = 'bad_key' and (t.call('dev-b', 'artist', '{"handle": "leaves"}') ->> 'status')::int = 404 and (t.call('dev-b', 'song', jsonb_build_object('id', t.s(7))) ->> 'status')::int = 404
  and not exists (select 1 from public.api_keys where owner = t.u(7)), 'a deleted account takes its key, counts, page and songs with it at once');

-- ---------------------------------------------------------------- who may touch what
select t.ok((select bool_and(c.relrowsecurity and not has_table_privilege(r, c.oid, 'select, insert, update, delete, truncate, references, trigger')) from pg_class c, unnest(array['anon', 'authenticated']) r where c.oid in ('public.api_keys'::regclass, 'public.api_usage'::regclass, 'public.api_settings'::regclass)), 'nobody can read or change the new tables themselves');
set role anon;
select t.fails('select * from public.api_keys', 'permission denied%', 'really');
select t.fails('select public.api_lookup(''songs'', ''{}'')', 'permission denied%', 'the lookup can''t be called around the key');
select t.fails('select public.public_api_set(false)', 'permission denied%', 'signed-out visitors can''t change the switch');
reset role;
select t.ok((select string_agg(p.proname, ',' order by p.proname) = 'public_api' from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'api\_%' or p.proname like 'admin\_api%' or p.proname like 'public\_api%') and has_function_privilege('anon', p.oid, 'execute')), 'signed out, only the one door is open');
select t.ok((select string_agg(p.proname, ',' order by p.proname) = 'admin_api_key_cap,admin_api_key_off,admin_api_key_on,admin_api_overview,admin_api_settings_set,api_key_create,api_key_revoke,api_keys_mine,public_api,public_api_mine,public_api_set' from pg_proc p
  where p.pronamespace = 'public'::regnamespace and (p.proname like 'api\_%' or p.proname like 'admin\_api%' or p.proname like 'public\_api%') and has_function_privilege('authenticated', p.oid, 'execute')), 'signed in, only the ones meant for people');
select t.ok((select bool_and(p.proconfig @> array['search_path=""']) from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'api\_%' or p.proname like 'admin\_api%' or p.proname like 'public\_api%')), 'every new function has a fixed search path');
