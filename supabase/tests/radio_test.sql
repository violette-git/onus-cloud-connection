-- Local checks for 20261217210000_onus_radio.sql. Run by scripts/radio-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

-- demo people and songs (uuids ...0001 to ...0005 are people, songs are numbered from 101)
insert into public.profiles values
  ('00000000-0000-4000-8000-000000000001','demo_a'),('00000000-0000-4000-8000-000000000002','demo_b'),
  ('00000000-0000-4000-8000-000000000003','demo_c'),('00000000-0000-4000-8000-000000000004','demo_d'),
  ('00000000-0000-4000-8000-000000000005','demo_e');
insert into public.songs (id, owner_id, title)
select ('00000000-0000-4000-8000-' || lpad((100 + g)::text, 12, '0'))::uuid,
       ('00000000-0000-4000-8000-00000000000' || (case when g <= 6 then 1 else 2 end))::uuid,
       'Demo song ' || g
from generate_series(1, 12) g;
insert into radio_private.settings values ('upload_secret', repeat('s3cr3t', 8));

-- the worker's ticket, computed the same way the worker does
create function pg_temp.ticket(p_uid uuid, p_song uuid, p_key text, p_type text, p_bytes int, p_ms int, p_exp bigint)
returns text language sql security definer as $$
  select encode(extensions.hmac(format('v1|%s|%s|%s|%s|%s|%s|%s', p_uid, p_song, p_key, p_type, p_bytes, p_ms, p_exp),
    (select value from radio_private.settings where key = 'upload_secret'), 'sha256'), 'hex') $$;
create function pg_temp.song(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid $$;
create function pg_temp.person(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.key(n int) returns text language sql as $$ select 'radio/' || md5('k' || n) || '.mp3' $$;
create function pg_temp.exp() returns bigint language sql as $$ select floor(extract(epoch from now()))::bigint + 300 $$;
grant execute on all functions in schema pg_temp to authenticated, anon;
create function pg_temp.fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'expected error like %, got %', p_like, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error like % from %', p_like, p_sql;
end $$;
grant execute on function pg_temp.fail(text, text) to authenticated, anon;

\echo '1. empty station is off the air'
set role anon;
do $$ declare r jsonb := public.radio_now(); begin
  assert (r->>'on_air')::boolean = false, 'on air with no tracks';
  assert jsonb_array_length(r->'items') = 0;
  assert (r->>'server_now_ms')::bigint > 0;
end $$;
select pg_temp.fail('insert into public.radio_tracks (song_id) values (pg_temp.song(1))', '%permission denied%');
select pg_temp.fail('select * from public.radio_plays', '%permission denied%');
select pg_temp.fail('select public.radio_upload_allowance()', '%permission denied%');
reset role;

\echo '2. uploads: ticket, rights, ownership, daily limit'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 60000, true, pg_temp.exp(), 'bad')$q$, '%could not be checked%');
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 60000, false, pg_temp.exp(),
  pg_temp.ticket(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 60000, pg_temp.exp()))$q$, '%yours to share%');
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(7), pg_temp.key(7), 'audio/mpeg', 1000, 60000, true, pg_temp.exp(),
  pg_temp.ticket(pg_temp.person(1), pg_temp.song(7), pg_temp.key(7), 'audio/mpeg', 1000, 60000, pg_temp.exp()))$q$, '%your own ONUS songs%');
-- a ticket for different numbers does not fit
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 600000, true, pg_temp.exp(),
  pg_temp.ticket(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 60000, pg_temp.exp()))$q$, '%could not be checked%');
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 60000, true, pg_temp.exp() + 3600,
  pg_temp.ticket(pg_temp.person(1), pg_temp.song(1), pg_temp.key(1), 'audio/mpeg', 1000, 60000, pg_temp.exp() + 3600))$q$, '%took too long%');
do $$ begin assert public.radio_upload_allowance() = 5; end $$;
do $$ declare n int; r public.radio_tracks; begin
  for n in 1..5 loop
    r := public.radio_add_track(pg_temp.song(n), pg_temp.key(n), 'audio/mpeg', 1000, 30000 + n * 1000, true, pg_temp.exp(),
      pg_temp.ticket(pg_temp.person(1), pg_temp.song(n), pg_temp.key(n), 'audio/mpeg', 1000, 30000 + n * 1000, pg_temp.exp()));
    assert r.is_first_upload = (n = 1), 'first upload flag';
  end loop;
  assert public.radio_upload_allowance() = 0;
end $$;
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(6), pg_temp.key(6), 'audio/mpeg', 1000, 60000, true, pg_temp.exp(),
  pg_temp.ticket(pg_temp.person(1), pg_temp.song(6), pg_temp.key(6), 'audio/mpeg', 1000, 60000, pg_temp.exp()))$q$, '%5 songs a day%');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ declare n int; begin
  for n in 7..9 loop
    perform public.radio_add_track(pg_temp.song(n), pg_temp.key(n), 'audio/mp4', 2000, 200000, true, pg_temp.exp(),
      pg_temp.ticket(pg_temp.person(2), pg_temp.song(n), pg_temp.key(n), 'audio/mp4', 2000, 200000, pg_temp.exp()));
  end loop;
end $$;
select pg_temp.fail($q$select public.radio_add_track(pg_temp.song(7), pg_temp.key(70), 'audio/mpeg', 1000, 60000, true, pg_temp.exp(),
  pg_temp.ticket(pg_temp.person(2), pg_temp.song(7), pg_temp.key(70), 'audio/mpeg', 1000, 60000, pg_temp.exp()))$q$, '%already on the radio%');
reset role;
do $$ begin assert (select count(*) from public.radio_tracks) = 8; end $$;

\echo '3. radio_now builds a contiguous, shuffled schedule and answers the same within a moment'
set role anon;
do $$ declare a jsonb; b jsonb; begin
  a := public.radio_now(); b := public.radio_now();
  assert (a->>'on_air')::boolean;
  assert (a->'items') = (b->'items'), 'two calls disagree';
  assert (a->'items'->0->>'kind') = 'host', 'first item after a quiet spell is a host break';
  assert (a->'items'->0->>'line') like '%back%' or (a->'items'->0->>'line') like '%Vesper%' or (a->'items'->0->>'line') like '%Good to be back%', 'sign on line';
  assert (a->'items'->1->'track'->>'title') is not null;
  assert (a->'items'->1->>'line') = (a->'items'->0->>'line'), 'song carries its intro line';
  assert (a->'items'->1->'track'->>'audio_key') like 'radio/%';
end $$;
reset role;
do $$ declare gaps int; ovl int; n int; ahead interval; begin
  select count(*) into n from public.radio_plays;
  select max(ends_at) - now() into ahead from public.radio_plays;
  assert n >= 8, 'at least 8 items planned';
  assert ahead >= interval '20 minutes', 'at least 20 minutes planned';
  select count(*) filter (where nxt > ends_at), count(*) filter (where nxt < ends_at) into gaps, ovl
  from (select ends_at, lead(starts_at) over (order by starts_at) nxt from public.radio_plays) x where nxt is not null;
  assert gaps = 0 and ovl = 0, format('gaps %s ovl %s', gaps, ovl);
  -- every song is right after its own break
  assert not exists (
    select 1 from (select kind, track_id, lag(kind) over w pk, lag(track_id) over w pt from public.radio_plays window w as (order by starts_at)) x
    where kind = 'song' and (pk is distinct from 'host' or pt is distinct from track_id)), 'song without its break';
  -- with 8 active tracks the window is 6: no track repeats within 7 consecutive songs
  assert not exists (
    select 1 from (select track_id, array_agg(track_id) over (order by starts_at rows between 6 preceding and 1 preceding) prev
      from public.radio_plays where kind = 'song') x where track_id = any(prev)), 'a track came back too soon';
  assert not exists (select 1 from public.radio_plays where host_line like '%{%'), 'unrendered placeholder';
end $$;

\echo '4. time passes: the plan is extended from where it ended, still contiguous'
update public.radio_plays set starts_at = starts_at - interval '15 minutes', ends_at = ends_at - interval '15 minutes';
set role anon;
do $$ declare r jsonb := public.radio_now(); begin
  assert (r->>'on_air')::boolean;
  assert ((r->'items'->0->>'starts_ms')::bigint) <= floor(extract(epoch from now()) * 1000), 'current item has started';
  assert ((r->'items'->0->>'ends_ms')::bigint) > floor(extract(epoch from now()) * 1000), 'current item has not ended';
end $$;
reset role;
do $$ declare gaps int; ovl int; begin
  select count(*) filter (where nxt <> ends_at), 0 into gaps, ovl
  from (select ends_at, lead(starts_at) over (order by starts_at) nxt from public.radio_plays) x where nxt is not null;
  assert gaps = 0, format('gaps or ovl after extending: %s', gaps);
  assert (select max(ends_at) from public.radio_plays) >= now() + interval '20 minutes';
  assert not exists (
    select 1 from (select track_id, array_agg(track_id) over (order by starts_at rows between 6 preceding and 1 preceding) prev
      from public.radio_plays where kind = 'song') x where track_id = any(prev)), 'a track came back too soon after extending';
end $$;

\echo '5. reports: one per person, three hide the track, hidden tracks never play'
create temp table target as
  select (public.radio_now()->'items'->1->'track'->>'id')::uuid as id;
grant select on target to authenticated;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
do $$ declare t uuid := (select id from target); r jsonb; begin
  r := public.radio_report(t, 'demo reason');
  assert (r->>'hidden')::boolean = false;
end $$;
select pg_temp.fail('select public.radio_report((select id from target), null)', '%already reported%');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
select public.radio_report((select id from target), null) \g /dev/null
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000005';
do $$ declare r jsonb := public.radio_report((select id from target), null); begin
  assert (r->>'hidden')::boolean, 'third report hides';
end $$;
-- the hidden track is invisible to listeners
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
do $$ begin assert not exists (select 1 from public.radio_tracks where id = (select id from target)); end $$;
reset role;
do $$ declare t uuid := (select id from target); r jsonb := public.radio_now(); begin
  assert (select status from public.radio_tracks where id = t) = 'hidden';
  assert not exists (select 1 from jsonb_array_elements(r->'items') e where (e->'track'->>'id')::uuid = t), 'hidden track still listed';
  assert not exists (select 1 from public.radio_plays where track_id = t and ends_at > now()), 'hidden track still planned';
  assert (select max(ends_at) from public.radio_plays) >= now() + interval '20 minutes', 'plan rebuilt';
end $$;
-- the uploader can still see it, marked hidden
select uploader_id as up from public.radio_tracks where id = (select id from target) \gset
set role authenticated;
set request.jwt.claim.sub = :'up';
do $$ begin
  assert (select status from public.radio_tracks where id = (select id from target)) = 'hidden', 'uploader sees own hidden track';
end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

\echo '6. uploaders remove their own tracks, and only theirs'
do $$ declare t uuid; k text; begin
  select id into t from public.radio_tracks where status = 'active' order by created_at limit 1;
  k := public.radio_remove_track(t);
  assert k like 'radio/%';
  assert (select status from public.radio_tracks where id = t) = 'removed';
end $$;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select pg_temp.fail($q$select public.radio_remove_track((select id from public.radio_tracks limit 1))$q$, '%Only the person%');
reset role;
do $$ declare r jsonb := public.radio_now(); begin
  assert not exists (select 1 from jsonb_array_elements(r->'items') e join public.radio_tracks t on t.id = (e->'track'->>'id')::uuid
    where t.status <> 'active'), 'removed or hidden track listed';
  assert not exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id
    where t.status <> 'active' and p.ends_at > now()), 'inactive track planned';
end $$;

\echo '7. a long quiet spell: the station signs on again at now'
update public.radio_plays set starts_at = starts_at - interval '3 days', ends_at = ends_at - interval '3 days';
do $$ declare r jsonb := public.radio_now(); begin
  assert (r->'items'->0->>'kind') = 'host';
  assert exists (select 1 from public.radio_plays p where p.starts_at = now() and p.host_line_id like 'sign_on_%');
end $$;

\echo '8. host lines'
do $$ begin
  assert (select count(*) from public.radio_host_lines) >= 60;
  assert not exists (select 1 from public.radio_host_lines where line ~ '[–—]'), 'dash in a line';
  assert (select count(distinct kind) from public.radio_host_lines) = 6;
  assert not exists (select 1 from public.radio_host_lines where kind in ('station_id','late','sign_on') and line like '%{%');
  assert not exists (select 1 from public.radio_host_lines where kind = 'outro' and ((line not like '%{prev_title}%' and line not like '%{prev_handle}%') or line not like '%{title}%'));
  assert not exists (select 1 from public.radio_host_lines where kind in ('intro','first_upload') and (line not like '%{title}%' or line not like '%{handle}%'));
end $$;
select public.radio_render('{prev_title} by {prev_handle}, then {title} by {handle}', 'B', 'b', null, null) as rendered \gset
\o
\echo :rendered
\o /dev/null

\echo '9. deleting a song takes its track off the air'
do $$ declare s uuid; begin
  select t.song_id into s from public.radio_tracks t where t.status = 'active' limit 1;
  delete from public.songs where id = s;
  perform public.radio_now();
  assert not exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id where t.song_id = s);
  assert (select max(ends_at) from public.radio_plays) >= now() + interval '20 minutes';
end $$;
\echo 'all radio SQL checks passed'
