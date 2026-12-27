-- Checks for 20261227080000_onus_together.sql, run by scripts/new-together-db-test.sh on a throwaway database.
set client_min_messages = notice;
create function public.t_ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function public.t_as(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false), set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p)::text end, false) $$;
create function public.t_no(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_like || '%' then raise exception 'FAILED: % said "%"', p_sql, sqlerrm; end if;
    raise notice 'ok: refused: %', sqlerrm; return;
  end;
  raise exception 'FAILED: went through: %', p_sql;
end $$;
\set a '''00000000-0000-4000-8000-000000000001'''
\set b '''00000000-0000-4000-8000-000000000002'''
\set c '''00000000-0000-4000-8000-000000000003'''
\set d '''00000000-0000-4000-8000-000000000004'''
insert into public.profiles (id, handle, created_at) values (:c, 'demo_c', now() - interval '3 days'), (:d, 'demo_d', now() - interval '2 days');
update public.profiles set created_at = now() - interval '90 days' where id in (:a, :b);
select s.id as s1 from public.songs s where s.title = 'Metal 2' \gset
select s.id as s2 from public.songs s where s.title = 'Beat 3' \gset
-- ---------------- parties
select public.t_as(null);
select public.t_no(format('select public.party_create(''x'', array[%L]::uuid[])', :'s1'), 'Sign in');
select public.t_as(:a);
select public.t_no('select public.party_create(''  '', ''{}'')', 'name');
select public.t_no('select public.party_create(''Demo'', ''{}'')', '1 to 20');
select public.t_no(format('select public.party_create(''Demo'', array[%L, %L]::uuid[])', :'s1', :'s1'), 'once');
select public.t_no(format('select public.party_create(''Demo'', array[%L]::uuid[], now() + interval ''40 days'')', :'s1'), '30 days');
select public.party_create('Demo night', array[:'s1', :'s2']::uuid[], now() + interval '5 minutes') as p \gset
select public.t_ok((select ends_at - starts_at = make_interval(secs => (select sum(duration_ms + 1500) from public.party_songs where party_id = :'p') / 1000.0) from public.parties where id = :'p'), 'a party is as long as its songs');
select public.t_as(:b);
select public.t_ok(public.party_coming(:'p', true), 'someone says they are coming');
insert into public.radio_plays (kind, track_id, starts_at, ends_at, channel_id) select 'song', id, now() + interval '9 days', now() + interval '9 days 1 minute', 'onus' from public.radio_tracks limit 1;
select public.t_ok((select count(*) from public.notifications where kind = 'party_soon') = 1 and (select user_id = :b from public.notifications where kind = 'party_soon'), 'they are told shortly before, and the host is not');
select public.t_ok((select count(*) from public.notifications where kind = 'party_soon') = 1 and public.party_list() is not null and (select count(*) from public.notifications where kind = 'party_soon') = 1, 'only once');
select public.t_ok(jsonb_array_length(public.party_list()) = 1 and public.party_list()->0->>'coming' = 'true', 'it is on the list');
select public.party_say(:'p', 'Hello from B') as m \gset
select public.t_as(:a);
select public.t_ok((l->'chat'->0->>'body') = 'Hello from B' and jsonb_array_length(l->'list') = 2 and (l->'list'->1->>'at_ms')::int > 0 and (l->'list'->0->>'audio_key') is not null and (l->>'mine')::boolean and (l->>'start_ms')::bigint > (l->>'now_ms')::bigint, 'one look gives the clock, the songs and the chat') from (select public.party_look(:'p') l) q;
select public.t_ok(jsonb_array_length(public.party_look(:'p', :m)->'chat') = 0, 'and only what is new');
select key as mk from public.party_messages where id = :m \gset
select public.together_report('party_message', :'mk');
select public.t_ok(jsonb_array_length(public.party_look(:'p')->'chat') = 0, 'a report takes it off for the one who sent it');
select public.t_as(:c);
select public.t_ok(jsonb_array_length(public.party_look(:'p')->'chat') = 1, 'others still see it');
select public.t_no(format('select public.party_hush(%L)', :'mk'), 'gone');
select public.together_report('party_message', :'mk');
select public.t_as(:d);
select public.t_ok(jsonb_array_length(public.party_look(:'p')->'chat') = 0 and public.party_look(:'p')->'gone' @> to_jsonb(:m), 'a second report takes it off for everyone');
insert into public.blocks values (:a, :d);
select public.t_ok(public.party_list() = '[]'::jsonb, 'a blocked person does not see it');
select public.t_no(format('select public.party_look(%L)', :'p'), 'called off');
delete from public.blocks;
select public.t_no(format('select public.party_end(%L)', :'p'), 'over');
select public.t_as(null);
select public.t_ok(jsonb_array_length(public.party_look(:'p')->'list') = 2 and public.party_look(:'p')->'chat' = '[]'::jsonb, 'signed out: the music, not the chat');
select public.t_as(:a);
select public.party_end(:'p');
select public.t_ok(public.party_list() = '[]'::jsonb and not exists (select 1 from public.party_messages), 'the host calls it off and the chat goes with it');
-- ---------------- crews
insert into public.songs (id, owner_id, title) select ('00000000-0000-4000-9000-00000000000' || n)::uuid, x::uuid, 'Crew song ' || n from (values (1, :c), (2, :c), (3, :c), (4, :d)) v(n, x);
insert into trending_private.chart values (1, '00000000-0000-4000-9000-000000000002', 50, 3, 2), (2, :'s1', 40, 3, 2);
select public.t_as(:c);
select public.crew_make('Magic City', 'Demo crew') as k \gset
select public.t_no('select public.crew_make(''magic city'')', 'that name');
select public.crew_ask(:'k', '@demo_d');
select public.t_no(format('select public.crew_ask(%L, ''demo_d'')', :'k'), 'already');
select public.t_no(format('select public.crew_ask(%L, ''nobody_here'')', :'k'), 'Nobody');
select public.t_ok(jsonb_array_length(public.crew_get(:'k')->'people') = 2, 'its starter sees who was asked');
select public.t_as(:b);
select public.t_ok(jsonb_array_length(public.crew_get(:'k')->'people') = 1, 'others only see who is in');
select public.t_no(format('select public.crew_ask(%L, ''demo_a'')', :'k'), 'started');
select public.t_as(:d);
select public.crew_answer(:'k', true);
select public.t_ok(public.crew_get(:'k')->'chart'->0->>'title' = 'Crew song 2' and jsonb_array_length(public.crew_get(:'k')->'chart') = 4 and (public.crew_get(:'k')->'chart'->0->>'charting')::boolean and not (public.crew_get(:'k')->'chart'->1->>'charting')::boolean, 'the crew''s chart follows trending, then the rest');
select public.t_ok((select count(*) from public.notifications where kind in ('crew_ask', 'crew_in')) = 2, 'both are told');
select public.t_no(format('select public.crew_leave(%L, %L)', :'k', :c), 'gone');
select public.t_as(:c); select public.crew_leave(:'k');
select public.t_as(:d);
select public.t_ok((public.crew_get(:'k')->>'mine')::boolean, 'when its starter leaves, the next one takes over');
select public.crew_leave(:'k');
select public.t_ok(public.crew_list() = '[]'::jsonb, 'an empty crew is gone');
-- ---------------- cities
select public.t_as(:c);
select public.t_no('select public.city_set(''Birmingham'', '''')', 'state or country');
select public.t_no('select public.city_set(''205-555'', ''AL'')', 'letters only');
select public.t_ok(public.city_set('birmingham', 'alabama') = 'birmingham-al', 'a state gets its short name');
select public.t_ok(public.city_list() = '[]'::jsonb and (public.city_get('birmingham-al')->>'open') = 'false' and not (public.city_get('birmingham-al') ? 'x'), 'one artist is no scene yet');
select public.t_ok(public.city_get('birmingham-al')->'count' = 'null'::jsonb, 'and the count is not told');
select public.t_as(:d); select public.city_set('Birmingham ', 'AL');
select public.t_as(:b);
select public.t_ok(public.city_get('birmingham-al') is null, 'others do not hear about it');
select public.t_as(:a); select public.city_set('BIRMINGHAM', 'Al');
select public.t_as(null);
select public.t_ok(public.city_list()->0->>'artists' = '3' and public.city_get('birmingham-al')->'chart'->0->>'title' = 'Crew song 2' and jsonb_array_length(public.city_get('birmingham-al')->'artists') = 3, 'three artists open a scene with its own chart');
select public.t_as(:a); select public.city_set('', '');
select public.t_ok(public.city_mine() is null and public.city_list() = '[]'::jsonb, 'an artist can take the city off');
-- A founding artist counts before their first song.
insert into public.profiles (id, handle) values ('00000000-0000-4000-8000-000000000095', 'demo_e');
select public.t_as('00000000-0000-4000-8000-000000000095'); select public.city_set('Birmingham', 'AL');
select public.t_ok(public.city_list() = '[]'::jsonb and (public.city_get('birmingham-al')->>'open') = 'false', 'a listener does not open a scene');
insert into public.founding_artists (number, profile_id) values (2, '00000000-0000-4000-8000-000000000095');
select public.t_as(null);
select public.t_ok(public.city_list()->0->>'artists' = '3' and jsonb_array_length(public.city_get('birmingham-al')->'artists') = 3, 'a founding artist does');
select public.t_as('00000000-0000-4000-8000-000000000095'); select public.city_set('', '');
-- ---------------- mentors
select public.t_as(:d);
select public.t_no('select public.mentor_offer(''{mixing}'', null, 1, true)', 'three songs');
select public.t_as(:c);
select public.t_no('select public.mentor_offer(''{plumbing}'', null, 1, true)', 'help with');
select public.mentor_offer('{mixing,lyrics}', 'Demo line', 1, true);
select public.t_no(format('select public.mentor_ask(%L, ''mixing'', ''x'')', :c), 'not taking');
select public.t_as(:d);
select public.t_ok(jsonb_array_length(public.mentor_list('mixing')) = 1 and public.mentor_list('covers') = '[]'::jsonb, 'mentors are found by topic');
select public.mentor_ask(:c, 'mixing', 'How do I keep the voice clear?');
select public.t_no(format('select public.mentor_ask(%L, ''mixing'', ''again'')', :c), 'already');
select public.t_as(:b); select public.mentor_ask(:c, 'lyrics', 'Second one');
select public.t_as(:c);
select public.t_ok(jsonb_array_length(public.mentor_mine()->'asks') = 2, 'both questions arrive');
select id as q1 from public.mentor_asks where asker_id = :d \gset
select id as q2 from public.mentor_asks where asker_id = :b \gset
select public.mentor_answer(:'q1', true);
select public.t_no(format('select public.mentor_answer(%L, true)', :'q2'), 'no room');
select public.t_ok(public.mentor_free(:c) = 0 and (select count(*) from public.notifications where kind = 'mentor_yes' and user_id = :d) = 1, 'the room is full and the asker knows');
select public.t_as(:d); select public.mentor_done(:'q1');
select public.t_as(:c); select public.mentor_answer(:'q2', false);
select public.t_ok(public.mentor_mine()->'asks' = '[]'::jsonb and public.mentor_free(:c) = 1, 'ending one makes room');
-- ---------------- invites
select public.t_as(:c);
select public.t_ok(public.invite_claim('@demo_b'), 'a link counts for somebody new');
select public.t_ok(not public.invite_claim('demo_a') and public.invite_from() = 'demo_b', 'a new person says who brought them, once');
select public.t_as(:d);
select public.t_ok(public.invite_claim('demo_c'), 'and brings the next');
select public.t_as(:b);
select public.t_ok(not public.invite_claim('demo_a'), 'someone who has been here a while cannot');
select public.t_ok(jsonb_array_length(public.invite_chain()) = 2 and public.invite_chain()->1->>'step' = '2' and public.invite_chain()->0->>'songs' = '3' and public.invite_chain()->0->'song'->>'title' = 'Crew song 2', 'the chain shows both, with their songs');
select public.t_as(:c); select public.invite_forget();
select public.t_as(:b);
select public.t_ok(public.invite_chain() = '[]'::jsonb, 'a person can step out of the chain');
set role authenticated;
select public.t_no('select * from public.invited', 'permission denied');
select public.t_no('select public.together_tell(gen_random_uuid(), gen_random_uuid(), ''follow'')', 'permission denied');
reset role;
select public.t_as(null);
drop function public.t_no(text, text); drop function public.t_as(uuid); drop function public.t_ok(boolean, text);
