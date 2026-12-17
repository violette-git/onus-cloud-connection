-- Local checks for 20261217220000_onus_profile_extras.sql. Run by scripts/profile-extras-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null

create function pg_temp.p(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.s(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid $$;
create function pg_temp.v(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-' || lpad((200 + n)::text, 12, '0'))::uuid $$;
create function pg_temp.items(variadic a text[]) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', split_part(x, ':', 1), 'id', split_part(x, ':', 2)) order by o), '[]'::jsonb)
  from unnest(a) with ordinality t(x, o) $$;
create function pg_temp.fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like p_like then raise exception 'expected error like % but got: %', p_like, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error like % from: %', p_like, p_sql;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

\echo '1. the pinned song is folded in as featured item 1, and the column stays'
do $$ begin
  assert (select count(*) from public.profile_features) = 1, 'one backfilled row';
  assert exists (select 1 from public.profile_features where profile_id = pg_temp.p(1) and song_id = pg_temp.s(2) and position = 1), 'backfill row';
  assert (select pinned_song_id from public.profiles where id = pg_temp.p(1)) = pg_temp.s(2), 'pinned column kept';
end $$;

\echo '2. the owner sets a list in their order; the pinned song follows the first featured song'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ begin
  assert public.set_profile_features(pg_temp.items('video:' || pg_temp.v(1), 'song:' || pg_temp.s(1), 'song:' || pg_temp.s(2))) = 3;
end $$;
reset role;
do $$ begin
  assert (select array_agg(kind || ':' || coalesce(song_id, video_id) order by position) from public.profile_featured where profile_id = pg_temp.p(1))
    = array['video:' || pg_temp.v(1), 'song:' || pg_temp.s(1), 'song:' || pg_temp.s(2)], 'order kept';
  assert (select pinned_song_id from public.profiles where id = pg_temp.p(1)) = pg_temp.s(1), 'pinned follows first song';
end $$;

\echo '3. reorder and remove'
set role authenticated;
do $$ begin
  perform public.set_profile_features(pg_temp.items('song:' || pg_temp.s(2), 'video:' || pg_temp.v(1)));
end $$;
reset role;
do $$ begin
  assert (select array_agg(position order by position) from public.profile_features where profile_id = pg_temp.p(1)) = array[1,2]::smallint[];
  assert (select song_id from public.profile_features where profile_id = pg_temp.p(1) and position = 1) = pg_temp.s(2);
  assert (select pinned_song_id from public.profiles where id = pg_temp.p(1)) = pg_temp.s(2);
end $$;

\echo '4. limits: 6 at most, no duplicates, own items only, well formed'
set role authenticated;
select pg_temp.fail($q$select public.set_profile_features(pg_temp.items('song:' || pg_temp.s(1),'song:' || pg_temp.s(2),'video:' || pg_temp.v(1),'song:' || pg_temp.s(1),'song:' || pg_temp.s(2),'video:' || pg_temp.v(1),'song:' || pg_temp.s(1)))$q$, '%up to 6%');
select pg_temp.fail($q$select public.set_profile_features(pg_temp.items('song:' || pg_temp.s(1), 'song:' || pg_temp.s(1)))$q$, '%only be featured once%');
select pg_temp.fail($q$select public.set_profile_features(pg_temp.items('song:' || pg_temp.s(3)))$q$, '%your own songs%');
select pg_temp.fail($q$select public.set_profile_features(pg_temp.items('video:' || pg_temp.v(2)))$q$, '%your own videos%');
select pg_temp.fail($q$select public.set_profile_features(pg_temp.items('playlist:' || pg_temp.s(1)))$q$, '%kind (song or video)%');
select pg_temp.fail($q$select public.set_profile_features('[{"kind":"song","id":"nope"}]')$q$, '%kind (song or video)%');
select pg_temp.fail($q$select public.set_profile_features('{"kind":"song"}')$q$, '%list of items%');
-- a failed call changes nothing
reset role;
do $$ begin assert (select count(*) from public.profile_features where profile_id = pg_temp.p(1)) = 2, 'failed calls left the list alone'; end $$;

\echo '5. nobody edits someone else''s list; direct updates are not allowed; anon cannot write'
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select pg_temp.fail($q$insert into public.profile_features (profile_id, song_id, position) values (pg_temp.p(1), pg_temp.s(1), 3)$q$, '%row-level security%');
select pg_temp.fail($q$update public.profile_features set position = 5$q$, '%permission denied%');
do $$ begin
  delete from public.profile_features where profile_id = pg_temp.p(1);
  perform public.set_profile_features(pg_temp.items('song:' || pg_temp.s(3), 'video:' || pg_temp.v(2)));
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.profile_features where profile_id = pg_temp.p(1)) = 2, 'person 2 could not delete person 1 rows';
  assert (select count(*) from public.profile_features where profile_id = pg_temp.p(2)) = 2, 'person 2 set their own';
end $$;
set role anon;
reset request.jwt.claim.sub;
select pg_temp.fail($q$select public.set_profile_features('[]')$q$, '%permission denied%');
select pg_temp.fail($q$insert into public.profile_features (profile_id, song_id, position) values (pg_temp.p(1), pg_temp.s(1), 4)$q$, '%permission denied%');
do $$ begin
  assert (select count(*) from public.profile_featured where profile_id = pg_temp.p(1)) = 2, 'anon reads featured';
end $$;
reset role;

\echo '6. a deleted song drops out of featured; clearing the list clears the pinned song'
delete from public.songs where id = pg_temp.s(3);
do $$ begin
  assert (select count(*) from public.profile_features where profile_id = pg_temp.p(2)) = 1, 'cascade removed the song row';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$ begin assert public.set_profile_features('[]') = 0; end $$;
reset role;
do $$ begin
  assert (select pinned_song_id from public.profiles where id = pg_temp.p(1)) is null, 'pinned cleared';
end $$;

\echo '7. custom color: lowercase #rrggbb only, own profile only'
set role authenticated;
do $$ begin
  update public.profiles set accent_custom = '#a1b2c3' where id = pg_temp.p(1);
  update public.profiles set accent_custom = '#ffffff' where id = pg_temp.p(2); -- someone else's: no row matches
end $$;
select pg_temp.fail($q$update public.profiles set accent_custom = '#A1B2C3' where id = pg_temp.p(1)$q$, '%profiles_accent_custom_check%');
select pg_temp.fail($q$update public.profiles set accent_custom = 'red' where id = pg_temp.p(1)$q$, '%profiles_accent_custom_check%');
select pg_temp.fail($q$update public.profiles set accent_custom = '#abc' where id = pg_temp.p(1)$q$, '%profiles_accent_custom_check%');
do $$ begin update public.profiles set accent_custom = null where id = pg_temp.p(1); update public.profiles set accent_custom = '#0e0d0b' where id = pg_temp.p(1); end $$;
reset role;
do $$ begin
  assert (select accent_custom from public.profiles where id = pg_temp.p(1)) = '#0e0d0b';
  assert (select accent_custom from public.profiles where id = pg_temp.p(2)) is null, 'other profile untouched';
end $$;

\echo '8. collaborators come only from real, finished, public work'
-- requests: delivered (counts), completed (counts), in progress and open (do not)
insert into public.song_requests (id, requester_id, creator_id, status) values
  ('00000000-0000-4000-8000-000000000301', pg_temp.p(1), pg_temp.p(2), 'delivered'),
  ('00000000-0000-4000-8000-000000000302', pg_temp.p(2), pg_temp.p(1), 'completed'),
  ('00000000-0000-4000-8000-000000000303', pg_temp.p(1), pg_temp.p(3), 'in_progress'),
  ('00000000-0000-4000-8000-000000000304', pg_temp.p(1), null, 'open');
-- relays: a revealed one with 1, 3 and 4 (4 finished it); a gathering one with 1 and 5 (does not count)
insert into public.relays (id, creator_id, status, finisher_id, revealed_at) values
  ('00000000-0000-4000-8000-000000000401', pg_temp.p(3), 'revealed', pg_temp.p(4), now()),
  ('00000000-0000-4000-8000-000000000402', pg_temp.p(1), 'gathering', null, null);
insert into public.relay_pieces values
  ('00000000-0000-4000-8000-000000000401', 1, pg_temp.p(3)), ('00000000-0000-4000-8000-000000000401', 2, pg_temp.p(1)),
  ('00000000-0000-4000-8000-000000000402', 1, pg_temp.p(1)), ('00000000-0000-4000-8000-000000000402', 2, pg_temp.p(5));
-- song links: confirmed between 3's song and 1's song (counts), pending (does not), own songs (does not)
insert into public.song_links (id, child_song_id, parent_song_id, status, created_by) values
  ('00000000-0000-4000-8000-000000000501', pg_temp.s(4), pg_temp.s(1), 'confirmed', pg_temp.p(3)),
  ('00000000-0000-4000-8000-000000000502', pg_temp.s(4), pg_temp.s(2), 'pending', pg_temp.p(3)),
  ('00000000-0000-4000-8000-000000000503', pg_temp.s(2), pg_temp.s(1), 'confirmed', pg_temp.p(1));
set role anon;
do $$ declare r record; begin
  -- person 1 worked with 2 (two requests), 3 (relay, song link), 4 (relay). Not 5, not themself.
  assert (select count(*) from public.profile_collaborators(pg_temp.p(1))) = 3, 'three collaborators';
  select * into r from public.profile_collaborators(pg_temp.p(1)) where collaborator_id = pg_temp.p(2);
  assert r.request_count = 2 and r.relay_count = 0 and r.song_link_count = 0, format('person 2: %s', r);
  assert r.handle = 'demo_b';
  select * into r from public.profile_collaborators(pg_temp.p(1)) where collaborator_id = pg_temp.p(3);
  assert r.request_count = 0 and r.relay_count = 1 and r.song_link_count = 1, format('person 3: %s', r);
  select * into r from public.profile_collaborators(pg_temp.p(1)) where collaborator_id = pg_temp.p(4);
  assert r.relay_count = 1 and r.request_count = 0, format('person 4: %s', r);
  assert not exists (select 1 from public.profile_collaborators(pg_temp.p(1)) where collaborator_id in (pg_temp.p(1), pg_temp.p(5))), 'no self, no unrevealed relay';
  -- it works both ways
  assert (select relay_count from public.profile_collaborators(pg_temp.p(4)) where collaborator_id = pg_temp.p(1)) = 1;
  assert (select song_link_count from public.profile_collaborators(pg_temp.p(3)) where collaborator_id = pg_temp.p(1)) = 1;
  -- person 5 only played in an unrevealed relay
  assert (select count(*) from public.profile_collaborators(pg_temp.p(5))) = 0, 'person 5 has none yet';
end $$;
reset role;
-- a player in the unrevealed relay sees their own pieces through RLS, but the relay still does not count
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000005';
do $$ begin assert (select count(*) from public.profile_collaborators(pg_temp.p(5))) = 0, 'still none while gathering'; end $$;
reset role;

\echo '9. privileges'
do $$ begin
  assert not has_function_privilege('anon', 'public.set_profile_features(jsonb)', 'execute');
  assert has_function_privilege('authenticated', 'public.set_profile_features(jsonb)', 'execute');
  assert has_function_privilege('anon', 'public.profile_collaborators(uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'public.profile_features_guard()', 'execute');
  assert not has_table_privilege('anon', 'public.profile_features', 'insert');
  assert not has_table_privilege('authenticated', 'public.profile_features', 'update');
  assert not has_table_privilege('authenticated', 'public.profile_featured', 'insert');
  assert has_table_privilege('anon', 'public.profile_featured', 'select');
end $$;

\o
\echo 'profile extras checks passed'
