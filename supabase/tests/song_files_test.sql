-- Local checks for 20261218120000_onus_song_files.sql (and its follow-up). Run by scripts/song-files-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

insert into public.profiles (id, handle, display_name) values
  ('00000000-0000-4000-8000-000000000001','demo_a','Demo A'),('00000000-0000-4000-8000-000000000002','demo_b','Demo B'),
  ('00000000-0000-4000-8000-000000000003','demo_c', null);
insert into public.songs (id, owner_id, title)
select ('00000000-0000-4000-8000-' || lpad((100 + g)::text, 12, '0'))::uuid,
       ('00000000-0000-4000-8000-00000000000' || (case when g <= 30 then 1 else 2 end))::uuid,
       'Demo song ' || g
from generate_series(1, 40) g;
insert into radio_private.settings values ('upload_secret', repeat('s3cr3t', 8));

create function pg_temp.ticket2(p_uid uuid, p_song uuid, p_key text, p_type text, p_bytes int, p_ms int,
  p_car text, p_car_bytes int, p_explicit boolean, p_radio boolean, p_exp bigint)
returns text language sql security definer as $$
  select encode(extensions.hmac(format('v2|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s', p_uid, p_song, p_key, p_type, p_bytes, p_ms,
    coalesce(p_car, ''), coalesce(p_car_bytes::text, ''), case when p_explicit then '1' else '0' end,
    case when p_radio then '1' else '0' end, p_exp),
    (select value from radio_private.settings where key = 'upload_secret'), 'sha256'), 'hex') $$;
create function pg_temp.ticket1(p_uid uuid, p_song uuid, p_key text, p_type text, p_bytes int, p_ms int, p_exp bigint)
returns text language sql security definer as $$
  select encode(extensions.hmac(format('v1|%s|%s|%s|%s|%s|%s|%s', p_uid, p_song, p_key, p_type, p_bytes, p_ms, p_exp),
    (select value from radio_private.settings where key = 'upload_secret'), 'sha256'), 'hex') $$;
create function pg_temp.song(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid $$;
create function pg_temp.person(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.key(n int) returns text language sql as $$ select 'radio/' || md5('k' || n) || '.m4a' $$;
create function pg_temp.car(n int) returns text language sql as $$ select 'radio/' || md5('car' || n) || '.mp3' $$;
create function pg_temp.exp() returns bigint language sql as $$ select floor(extract(epoch from now()))::bigint + 300 $$;
-- adds a song file as person p for song n
create function pg_temp.add(p int, n int, with_car boolean, explicit boolean, radio boolean) returns public.radio_tracks
language sql as $$
  select public.song_file_add(pg_temp.song(n), pg_temp.key(n), 'audio/mp4', 5000, 120000 + n,
    case when with_car then pg_temp.car(n) end, case when with_car then 3000 end, explicit, radio, true, pg_temp.exp(),
    pg_temp.ticket2(pg_temp.person(p), pg_temp.song(n), pg_temp.key(n), 'audio/mp4', 5000, 120000 + n,
      case when with_car then pg_temp.car(n) end, case when with_car then 3000 end, explicit, radio, pg_temp.exp())) $$;
create function pg_temp.track(n int) returns uuid language sql security definer as $$
  select id from public.radio_tracks where song_id = pg_temp.song(n) and status <> 'removed' $$;
create function pg_temp.ids(j jsonb) returns uuid[] language sql as $$
  select coalesce(array_agg((e->>'song_id')::uuid order by o), '{}') from jsonb_array_elements(j) with ordinality x(e, o) $$;
create function pg_temp.fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'expected error like %, got %', p_like, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error like % from %', p_like, p_sql;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

\echo '1. existing columns default so old tracks keep playing'
do $$ begin
  assert (select column_default from information_schema.columns where table_name = 'radio_tracks' and column_name = 'on_radio') = 'true';
  assert (select column_default from information_schema.columns where table_name = 'radio_tracks' and column_name = 'explicit') = 'false';
end $$;

\echo '2. song_file_add: ticket covers every flag, rights, ownership'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ begin assert public.song_file_allowance() = 20; end $$;
-- a ticket signed for explicit=false does not fit explicit=true
select pg_temp.fail($q$select public.song_file_add(pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, pg_temp.car(1), 3000, true, true, true, pg_temp.exp(),
  pg_temp.ticket2(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, pg_temp.car(1), 3000, false, true, pg_temp.exp()))$q$, '%could not be checked%');
-- nor a different car key
select pg_temp.fail($q$select public.song_file_add(pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, pg_temp.car(9), 3000, false, true, true, pg_temp.exp(),
  pg_temp.ticket2(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, pg_temp.car(1), 3000, false, true, pg_temp.exp()))$q$, '%could not be checked%');
select pg_temp.fail($q$select public.song_file_add(pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, null, null, false, true, false, pg_temp.exp(),
  pg_temp.ticket2(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, null, null, false, true, pg_temp.exp()))$q$, '%yours to share%');
select pg_temp.fail($q$select pg_temp.add(1, 35, false, false, true)$q$, '%your own ONUS songs%');
-- a car key without a size is refused by the table
select pg_temp.fail($q$select public.song_file_add(pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, pg_temp.car(1), null, false, true, true, pg_temp.exp(),
  pg_temp.ticket2(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mp4', 5000, 120001, pg_temp.car(1), null, false, true, pg_temp.exp()))$q$, '%radio_tracks_car_pair%');
do $$ declare r public.radio_tracks; begin
  r := pg_temp.add(1, 1, true, false, true);   -- on the radio, with a car copy
  assert r.on_radio and not r.explicit and r.car_r2_key = pg_temp.car(1) and r.car_byte_size = 3000 and r.is_first_upload;
  r := pg_temp.add(1, 2, true, true, false);   -- app only, explicit
  assert not r.on_radio and r.explicit and not r.is_first_upload;
  r := pg_temp.add(1, 3, false, false, false); -- app only, no car copy
  assert r.car_r2_key is null and r.car_byte_size is null;
  assert public.song_file_allowance() = 17;
end $$;
select pg_temp.fail($q$select pg_temp.add(1, 1, false, false, true)$q$, '%already has a file%');
reset role;

\echo '3. the station only plays tracks that are on the radio'
set role anon;
do $$ declare r jsonb := public.radio_now(); begin
  assert (r->>'track_count')::int = 1, 'track_count counts radio tracks only';
  assert (r->>'on_air')::boolean;
  assert not exists (select 1 from jsonb_array_elements(r->'items') e where (e->'track'->>'song_id')::uuid <> pg_temp.song(1)), 'app-only song on the radio';
  assert (r->'items'->1->'track'->>'car_audio_key') = pg_temp.car(1), 'car_audio_key';
  assert (r->'items'->1->'track'->>'explicit') = 'false', 'explicit flag';
  assert (r->'items'->1->'track'->>'audio_key') = pg_temp.key(1);
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.radio_plays p where p.track_id <> pg_temp.track(1)), 'only track 1 planned';
end $$;

\echo '4. song_file_update: owner only; switching the radio on and off replans and cuts'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select pg_temp.fail($q$select public.song_file_update(pg_temp.track(2), null, true)$q$, '%Only the person%');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ declare r public.radio_tracks; begin
  r := public.song_file_update(pg_temp.track(2), null, true);
  assert r.on_radio and r.explicit, 'radio on, explicit kept';
  assert not r.is_first_upload, 'not their first song on the radio';
end $$;
reset role;
do $$ declare r jsonb := public.radio_now(); begin
  assert (r->>'track_count')::int = 2;
  assert exists (select 1 from public.radio_plays p where p.track_id = pg_temp.track(2) and p.starts_at > now()), 'track 2 joined the plan';
  assert exists (select 1 from jsonb_array_elements(r->'items') e where (e->'track'->>'explicit')::boolean), 'explicit in radio_now';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ declare r public.radio_tracks; begin
  r := public.song_file_update(pg_temp.track(1), true, false);
  assert not r.on_radio and r.explicit;
end $$;
reset role;
do $$ declare r jsonb; begin
  assert not exists (select 1 from public.radio_plays p where p.track_id = pg_temp.track(1) and p.ends_at > now()), 'track 1 still planned after leaving the radio';
  r := public.radio_now();
  assert (r->>'track_count')::int = 1;
  assert not exists (select 1 from jsonb_array_elements(r->'items') e where (e->'track'->>'song_id')::uuid = pg_temp.song(1));
  assert (select max(ends_at) from public.radio_plays) >= now() + interval '20 minutes', 'plan rebuilt';
end $$;

\echo '5. car_songs: new, creator, search; only active files; paths'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ declare j jsonb := public.car_songs('new'); begin
  assert jsonb_array_length(j) = 3, format('new has %s', jsonb_array_length(j));
  assert pg_temp.ids(j) = array[pg_temp.song(3), pg_temp.song(2), pg_temp.song(1)], 'newest file first';
  assert (j->2->>'audio_path') = '/radio/audio/' || md5('k1') || '.m4a', 'audio_path';
  assert (j->2->>'car_audio_path') = '/radio/audio/' || md5('car1') || '.mp3', 'car_audio_path';
  assert (j->0->'car_audio_path') = 'null'::jsonb, 'no car copy is null';
  assert (j->2->>'art_path') = '/og/song/' || pg_temp.song(1) || '.png';
  assert (j->2->>'handle') = 'demo_a' and (j->2->>'display_name') = 'Demo A' and (j->2->>'title') = 'Demo song 1';
  assert (j->2->>'duration_ms')::int = 120001 and (j->2->>'content_type') = 'audio/mp4';
  assert (j->2->>'explicit')::boolean and (j->2->>'liked') = 'false';
  assert (select count(*) from jsonb_object_keys(j->0)) = 12, 'exactly the contract fields';
  assert jsonb_array_length(public.car_songs('new', null, 1)) = 1, 'limit';
end $$;
do $$ begin
  assert jsonb_array_length(public.car_songs('creator', 'demo_a')) = 3;
  assert jsonb_array_length(public.car_songs('creator', '@DEMO_A')) = 3, 'handle case and @';
  assert jsonb_array_length(public.car_songs('creator', 'demo_b')) = 0;
  assert jsonb_array_length(public.car_songs('creator', null)) = 0;
  assert pg_temp.ids(public.car_songs('search', 'song 2')) = array[pg_temp.song(2)], 'search title words';
  assert jsonb_array_length(public.car_songs('search', 'DEMO_A')) = 3, 'search handle';
  assert jsonb_array_length(public.car_songs('search', 'demo a')) = 3, 'search display name words';
  assert jsonb_array_length(public.car_songs('search', '%')) = 0, 'percent is a plain character';
  assert jsonb_array_length(public.car_songs('search', 'o_s')) = 0, 'underscore is a plain character (not any letter)';
  assert jsonb_array_length(public.car_songs('search', 'o_a')) = 3, 'underscore matches itself';
  assert jsonb_array_length(public.car_songs('search', '   ')) = 0;
end $$;
select pg_temp.fail($q$select public.car_songs('everything')$q$, '%Unknown list%');

\echo '6. car_like and liked'
do $$ begin
  assert public.car_like(pg_temp.song(1), true) = true;
  assert public.car_like(pg_temp.song(1), true) = true, 'liking twice is fine';
  assert public.car_like(pg_temp.song(4), true) = true, 'a song without a file can be liked';
  assert pg_temp.ids(public.car_songs('liked')) = array[pg_temp.song(1)], 'liked lists only songs with files';
  assert (public.car_songs('liked')->0->>'liked')::boolean;
  assert (select (e->>'liked')::boolean from jsonb_array_elements(public.car_songs('new')) e where (e->>'song_id')::uuid = pg_temp.song(1));
  assert public.car_like(pg_temp.song(1), false) = false;
  assert jsonb_array_length(public.car_songs('liked')) = 0;
  perform public.car_like(pg_temp.song(2), true);
  perform pg_sleep(0.01);
  perform public.car_like(pg_temp.song(3), true);
  assert pg_temp.ids(public.car_songs('liked')) = array[pg_temp.song(3), pg_temp.song(2)], 'newest like first';
end $$;
select pg_temp.fail($q$select public.car_like('00000000-0000-4000-8000-999999999999', true)$q$, '%not on ONUS%');

\echo '7. playlists'
insert into public.playlists (id, owner_id, title) values ('00000000-0000-4000-8000-0000000000a1', pg_temp.person(2), 'Demo list');
insert into public.playlist_songs (playlist_id, song_id, position) values
  ('00000000-0000-4000-8000-0000000000a1', pg_temp.song(3), 1),
  ('00000000-0000-4000-8000-0000000000a1', pg_temp.song(4), 2),
  ('00000000-0000-4000-8000-0000000000a1', pg_temp.song(1), 3);
do $$ declare p jsonb := public.car_playlists(); begin
  assert jsonb_array_length(p) = 1 and (p->0->>'title') = 'Demo list' and (p->0->>'playable_count')::int = 2, p::text;
  assert pg_temp.ids(public.car_songs('playlist', '00000000-0000-4000-8000-0000000000a1')) = array[pg_temp.song(3), pg_temp.song(1)], 'playlist order';
  assert jsonb_array_length(public.car_songs('playlist', 'not-a-uuid')) = 0;
  assert jsonb_array_length(public.car_songs('playlist', '00000000-0000-4000-8000-0000000000a9')) = 0;
end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
do $$ begin assert jsonb_array_length(public.car_playlists()) = 0, 'only the caller''s own playlists'; end $$;

\echo '8. hidden and removed files never appear; removal returns both keys'
reset role;
update public.radio_tracks set status = 'hidden' where id = pg_temp.track(3);
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin
  assert not (pg_temp.song(3) = any(pg_temp.ids(public.car_songs('new')))), 'hidden file listed';
  assert not (pg_temp.song(3) = any(pg_temp.ids(public.car_songs('playlist', '00000000-0000-4000-8000-0000000000a1'))));
  assert (public.car_playlists()->0->>'playable_count')::int = 1;
end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select pg_temp.fail($q$select pg_temp.add(1, 3, false, false, false)$q$, '%waiting for review%');
-- the owner still sees their hidden file
do $$ begin assert (select status from public.radio_tracks where song_id = pg_temp.song(3)) = 'hidden'; end $$;
do $$ declare k text[]; begin
  k := public.song_file_remove(pg_temp.track(1));
  assert k = array[pg_temp.key(1), pg_temp.car(1)], k::text;
  assert not (pg_temp.song(1) = any(pg_temp.ids(public.car_songs('new'))));
end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select pg_temp.fail($q$select public.song_file_remove((select id from public.radio_tracks where song_id = pg_temp.song(2)))$q$, '%Only the person%');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
-- a removed file can be added again
do $$ declare k text := 'radio/' || md5('again') || '.mp3'; r public.radio_tracks; begin
  r := public.song_file_add(pg_temp.song(1), k, 'audio/mpeg', 5000, 90000, null, null, false, false, true, pg_temp.exp(),
    pg_temp.ticket2(pg_temp.person(1), pg_temp.song(1), k, 'audio/mpeg', 5000, 90000, null, null, false, false, pg_temp.exp()));
  assert r.status = 'active';
end $$;

\echo '9. anon: lists yes, likes and uploads no'
set role anon;
do $$ begin
  assert jsonb_array_length(public.car_songs('new')) = 2;
  assert jsonb_array_length(public.car_songs('liked')) = 0;
  assert (public.car_songs('new')->0->>'liked') = 'false';
end $$;
select pg_temp.fail($q$select public.car_like(pg_temp.song(1), true)$q$, '%permission denied%');
select pg_temp.fail($q$select public.car_playlists()$q$, '%permission denied%');
select pg_temp.fail($q$select public.song_file_allowance()$q$, '%permission denied%');
select pg_temp.fail($q$select public.song_file_update(pg_temp.track(2), true, true)$q$, '%permission denied%');
reset role;

\echo '10. the old radio upload still works, and the daily limit counts both'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ declare r public.radio_tracks; k text := 'radio/' || md5('old') || '.mp3'; begin
  r := public.radio_add_track(pg_temp.song(10), k, 'audio/mpeg', 1000, 60000, true, pg_temp.exp(),
    pg_temp.ticket1(pg_temp.person(1), pg_temp.song(10), k, 'audio/mpeg', 1000, 60000, pg_temp.exp()));
  assert r.on_radio and not r.explicit and r.car_r2_key is null;
  assert public.song_file_allowance() = 15, format('allowance %s', public.song_file_allowance());
end $$;
do $$ declare n int; begin
  for n in 11..25 loop perform pg_temp.add(1, n, false, false, false); end loop;
  assert public.song_file_allowance() = 0;
end $$;
select pg_temp.fail($q$select pg_temp.add(1, 26, false, false, false)$q$, '%20 song files a day%');
reset role;
\o
\echo 'all song file SQL checks passed'
