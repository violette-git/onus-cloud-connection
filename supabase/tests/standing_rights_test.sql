-- Local checks for 20261221110000_onus_standing_rights.sql. Run by scripts/song-files-db-test.sh on a
-- throwaway cluster, after song_files_test.sql has passed again with this migration applied.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

insert into public.profiles (id, handle, display_name) values
  ('00000000-0000-4000-8000-000000000001','demo_a','Demo A'),('00000000-0000-4000-8000-000000000002','demo_b','Demo B'),
  ('00000000-0000-4000-8000-000000000009','demo_admin','Demo Admin');
insert into public.radio_admins values ('00000000-0000-4000-8000-000000000009');
insert into public.songs (id, owner_id, title)
select ('00000000-0000-4000-8000-' || lpad((100 + g)::text, 12, '0'))::uuid,
       ('00000000-0000-4000-8000-00000000000' || (case when g <= 30 then 1 when g <= 35 then 2 else 9 end))::uuid,
       'Demo song ' || g
from generate_series(1, 70) g;
update public.songs set made_with = 'other' where id = ('00000000-0000-4000-8000-' || lpad('130', 12, '0'))::uuid;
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
create function pg_temp.exp() returns bigint language sql as $$ select floor(extract(epoch from now()))::bigint + 300 $$;
create function pg_temp.add(p int, n int) returns public.radio_tracks
language sql as $$
  select public.song_file_add(pg_temp.song(n), pg_temp.key(n), 'audio/mp4', 5000, 120000 + n,
    null, null, false, false, true, pg_temp.exp(),
    pg_temp.ticket2(pg_temp.person(p), pg_temp.song(n), pg_temp.key(n), 'audio/mp4', 5000, 120000 + n,
      null, null, false, false, pg_temp.exp())) $$;
create function pg_temp.track(n int) returns uuid language sql security definer as $$
  select id from public.radio_tracks where song_id = pg_temp.song(n) and status <> 'removed' $$;
create function pg_temp.fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'expected error like %, got %', p_like, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error like % from %', p_like, p_sql;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

\echo '1. daily limit: 20 for everyone who is not an admin'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ declare n int; begin
  assert public.song_file_allowance() = 20;
  assert public.radio_upload_allowance() = 5;
  for n in 1..20 loop perform pg_temp.add(1, n); end loop;
  assert public.song_file_allowance() = 0;
end $$;
select pg_temp.fail($q$select pg_temp.add(1, 21)$q$, '%20 song files a day%');
reset role;

\echo '2. admins: no daily limit on either route'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000009';
do $$ declare n int; r public.radio_tracks; k text; begin
  assert public.song_file_allowance() = 1000000;
  assert public.radio_upload_allowance() = 1000000;
  for n in 36..62 loop perform pg_temp.add(9, n); end loop;
  assert public.song_file_allowance() = 1000000;
  for n in 63..69 loop
    k := 'radio/' || md5('old' || n) || '.mp3';
    r := public.radio_add_track(pg_temp.song(n), k, 'audio/mpeg', 1000, 60000, true, pg_temp.exp(),
      pg_temp.ticket1(pg_temp.person(9), pg_temp.song(n), k, 'audio/mpeg', 1000, 60000, pg_temp.exp()));
  end loop;
  assert (select count(*) from public.radio_tracks where uploader_id = pg_temp.person(9)) = 34;
end $$;
reset role;

\echo '3. set_standing_rights: own account only, both boxes, plan and group checked, nothing on by default'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin assert not exists (select 1 from public.standing_rights); end $$;
select pg_temp.fail($q$select public.set_standing_rights('pro', 'none', false, true)$q$, '%your own and a paid plan%');
select pg_temp.fail($q$select public.set_standing_rights('pro', 'none', true, false)$q$, '%permission to stream%');
select pg_temp.fail($q$select public.set_standing_rights('pro', 'none', true, null)$q$, '%permission to stream%');
select pg_temp.fail($q$select public.set_standing_rights('free', 'none', true, true)$q$, '%paid Suno plan%');
select pg_temp.fail($q$select public.set_standing_rights('pro', 'xyz', true, true)$q$, '%rights group%');
select pg_temp.fail($q$insert into public.standing_rights (user_id, plan, pro_group, made_and_paid, stream_license) values (pg_temp.person(2), 'pro', 'none', true, true)$q$, '%permission denied%');
do $$ declare r public.standing_rights; begin
  r := public.set_standing_rights('premier', 'bmi', true, true);
  assert r.user_id = pg_temp.person(2) and r.plan = 'premier' and r.pro_group = 'bmi' and r.revoked_at is null;
end $$;
reset role;

\echo '4. song_file_confirm_standing: from the active declaration only, and recorded on the file'
-- a file added before the declaration is not covered
update public.standing_rights set declared_at = now() - interval '1 hour';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin perform pg_temp.add(2, 31); end $$;
reset role;
update public.radio_tracks set created_at = now() - interval '2 hours' where song_id = pg_temp.song(31);
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select pg_temp.fail($q$select public.song_file_confirm_standing(pg_temp.track(31))$q$, '%after you turned it on%');
do $$ declare r public.radio_tracks; begin
  perform pg_temp.add(2, 32);
  r := public.song_file_confirm_standing(pg_temp.track(32));
  assert r.suno_plan = 'premier' and r.pro_group = 'bmi';
  assert r.paid_download_confirmed_at is not null and r.stream_license_at is not null;
  assert r.standing_rights_id = (select id from public.standing_rights where user_id = pg_temp.person(2) and revoked_at is null);
end $$;
-- someone else's file
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select pg_temp.fail($q$select public.song_file_confirm_standing(pg_temp.track(32))$q$, '%rights setting for all songs is off%');
do $$ begin perform public.set_standing_rights('pro', 'none', true, true); end $$;
select pg_temp.fail($q$select public.song_file_confirm_standing(pg_temp.track(32))$q$, '%Only the person%');
-- other tools are not covered
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
reset role;
delete from public.radio_tracks where song_id = pg_temp.song(30);
update public.radio_tracks set created_at = now() - interval '25 hours' where uploader_id = pg_temp.person(1);
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ begin perform pg_temp.add(1, 30); end $$;
select pg_temp.fail($q$select public.song_file_confirm_standing(pg_temp.track(30))$q$, '%covers Suno songs%');
-- the owner reads only their own rows
do $$ begin assert (select count(*) from public.standing_rights) = 1; end $$;
reset role;

\echo '5. turning it on again and stopping keep history'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ declare r public.standing_rights; n int; begin
  r := public.set_standing_rights('platinum', 'ascap', true, true);
  assert (select count(*) from public.standing_rights) = 2;
  assert (select count(*) from public.standing_rights where revoked_at is null) = 1;
  n := public.revoke_standing_rights();
  assert n = 1;
  assert (select count(*) from public.standing_rights where revoked_at is null) = 0;
  assert public.revoke_standing_rights() = 0;
  -- the earlier file keeps its record
  assert (select standing_rights_id from public.radio_tracks where id = pg_temp.track(32)) is not null;
end $$;
select pg_temp.fail($q$select public.song_file_confirm_standing(pg_temp.track(32))$q$, '%rights setting for all songs is off%');
reset role;

\echo '6. anon: no access'
set role anon;
select pg_temp.fail($q$select public.set_standing_rights('pro', 'none', true, true)$q$, '%permission denied%');
select pg_temp.fail($q$select public.revoke_standing_rights()$q$, '%permission denied%');
select pg_temp.fail($q$select public.song_file_confirm_standing(gen_random_uuid())$q$, '%permission denied%');
select pg_temp.fail($q$select count(*) from public.standing_rights$q$, '%permission denied%');
reset role;
\o
\echo 'all standing rights SQL checks passed'
