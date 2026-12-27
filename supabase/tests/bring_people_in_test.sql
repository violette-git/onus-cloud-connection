\set ON_ERROR_STOP 1
create function pg_temp.be(n int) returns void language sql as $$ select set_config('request.uid', '00000000-0000-4000-8000-' || lpad(n::text, 12, '0'), false) $$;
create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function pg_temp.refused(p_sql text, p_like text, p_what text) returns void language plpgsql as $$ begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'FAILED: % said "%"', p_what, sqlerrm; end if; raise notice 'ok: %', p_what; return; end;
  raise exception 'FAILED: % went through', p_what; end $$;
create function pg_temp.song(n int) returns uuid language sql as $$ select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.later() returns void language sql as $$ update public.swap_reviews set claimed_at = claimed_at - interval '2 minutes' where sent_at is null $$;
\set good '''The drums sit really well under the voice and the hook lands.''' 
\set fix  '''The second verse runs long, I would cut four bars of it.'''

-- 1. founding
select pg_temp.ok((select string_agg(number || ':' || right(profile_id::text, 1), ',' order by number) from public.founding_artists) = '1:2,2:0,3:1', 'numbered by first song, hidden songs aside, and the number given by hand is passed over');
select pg_temp.ok(public.founding_left() = 97, '97 left');
select pg_temp.refused('select public.founding_hold(''00000000-0000-4000-8000-000000000005'', 2)', '%is taken%', 'nobody loses a number to another');
insert into public.songs (owner_id, title) select p.id, 'x' from public.profiles p where p.handle::text ~ '^artist' and p.id not in (select profile_id from public.founding_artists) order by p.id;
select pg_temp.ok((select count(*) = 100 and max(number) = 100 and count(distinct profile_id) = 100 from public.founding_artists), 'exactly 100 are given');
select pg_temp.ok(public.founding_left() = 0, 'none left');
select pg_temp.ok((select count(*) = 1 and min(rank) = 1 from public.profile_badges where profile_id = '00000000-0000-4000-8000-000000000002'), 'the badge view shows the number');
delete from public.profiles where handle = 'artist50';
insert into public.songs (owner_id, title) select id, 'again' from public.profiles where handle = 'artist130';
select pg_temp.ok((select count(*) = 100 and count(profile_id) = 99 from public.founding_artists), 'a deleted account does not free its number');

-- 2. other websites
select pg_temp.ok((public.embed_song(pg_temp.song(1))->>'plays')::boolean = false and public.embed_song(pg_temp.song(1))->>'key' is null, 'no yes, no file');
select pg_temp.be(1); select public.site_player_set(true);
select pg_temp.ok(public.embed_song(pg_temp.song(1))->>'key' = 'car1', 'with a yes the small copy plays');
select pg_temp.ok((select bool_or(i->>'plays' = 'true' and i->'track'->>'audio_key' = 'full1') and bool_or(i->>'plays' = 'false' and not (i->'track' ? 'audio_key') and not (i->'track' ? 'car_audio_key') and i->'track'->>'title' = 'b first')
  from jsonb_array_elements(public.embed_radio('onus')->'items') i), 'a station loses only the files without a yes');
select pg_temp.be(2); select public.site_player_set(true);
select pg_temp.ok((public.embed_song(pg_temp.song(2))->>'plays')::boolean = false, 'a file without the streaming permission stays off other sites');
select pg_temp.be(1); select public.site_player_set(false);
select pg_temp.ok(public.embed_song(pg_temp.song(1))->>'key' is null and (select site_player_at is null from public.artist_permissions where user_id = auth.uid()), 'switched off, it stops at once');
select pg_temp.ok(public.embed_song(pg_temp.song(3)) is null, 'a hidden song is not there');

-- 3. swaps
select pg_temp.refused('select public.swap_add(pg_temp.song(2))', '%only send your own%', 'only your own songs');
select pg_temp.ok(jsonb_array_length(public.swap_add(pg_temp.song(1), '  Is the intro too long?  ')->'songs') = 1, 'the first song goes in on trust');
insert into public.songs (id, owner_id, title) values (pg_temp.song(11), '00000000-0000-4000-8000-000000000001', 'second song');
select pg_temp.refused('select public.swap_add(pg_temp.song(11))', 'Give 3 more reviews first%', 'the second waits for three reviews');
select pg_temp.refused('select public.swap_add(pg_temp.song(1))', '%already in line%', 'not twice');
select pg_temp.ok(public.swap_next() is null, 'nobody reviews their own');
select pg_temp.be(4); select pg_temp.ok(public.swap_next()->>'ask' = 'Is the intro too long?', 'artist 4 gets the song and the question');
create temp table w as select id from public.swap_songs; grant select on w to authenticated;
select pg_temp.refused(format('select public.swap_send((select id from w), %L, %L)', :good, :fix), 'Listen a little longer%', 'not before listening');
select pg_temp.later();
select pg_temp.refused(format('select public.swap_send((select id from w), %L, %L)', 'nice', :fix), 'Write at least 40%', 'no one-word reviews');
select pg_temp.refused(format('select public.swap_send((select id from w), %L, %L)', :good, :good), 'Write something different%', 'no copy in both boxes');
select pg_temp.ok((public.swap_send((select id from w), :good, :fix, 61000)->>'given')::int = 1, 'sent, and counted');
select pg_temp.refused(format('select public.swap_send((select id from w), %L, %L)', :good, :fix), '%already reviewed%', 'once each');
select pg_temp.be(5); select public.swap_next(); select pg_temp.be(6); select public.swap_next();
select pg_temp.be(7); select pg_temp.ok(public.swap_next() is null, 'two held and one sent: the line is full');
update public.swap_reviews set claimed_at = now() - interval '31 minutes' where reviewer_id = '00000000-0000-4000-8000-000000000005';
select pg_temp.ok(public.swap_next() is not null, 'a hold runs out after 30 minutes');
select pg_temp.be(5); select pg_temp.refused(format('select public.swap_send((select id from w), %L, %L)', :good, :fix), '%no longer in line%', 'a lost hold cannot send');
select pg_temp.later();
select pg_temp.be(6); select public.swap_send((select id from w), :good, :fix); select pg_temp.be(7); select public.swap_send((select id from w), :good, :fix);
select pg_temp.ok((select closed_at is not null from public.swap_songs), 'three reviews close it');
select pg_temp.ok((select count(*) = 3 from public.notifications where kind = 'swap_review'), 'the artist hears about each');
select pg_temp.be(1);
select pg_temp.ok(jsonb_array_length(public.swap_mine()->'songs'->0->'reviews') = 3, 'the artist reads all three');
create temp table rv as select r.id, r.reviewer_id from public.swap_reviews r order by reviewer_id;
select public.swap_helpful((select id from rv limit 1)); select public.swap_helpful((select id from rv limit 1), false); select public.swap_helpful((select id from rv limit 1));
select pg_temp.ok((select count(*) = 1 from public.notifications where kind = 'swap_thanks'), 'one thank you, not three');
select pg_temp.be(8); select pg_temp.refused(format('select public.swap_helpful(%L)', (select id from rv limit 1)), '%not on one of your songs%', 'a stranger cannot mark it');
select pg_temp.refused(format('select public.swap_report(%L, %L)', (select id from rv limit 1), 'rude'), '%not on one of your songs%', 'or report it');
select pg_temp.be(1);
select pg_temp.ok(jsonb_array_length(public.swap_report((select id from rv limit 1), 'rude words')->'songs'->0->'reviews') = 2, 'a reported review is gone from view');
select pg_temp.ok((select closed_at is null from public.swap_songs), 'and the song gets another one');
select pg_temp.ok((public.admin_mod_data('open')->0->>'preview') like 'Works: The drums%Change: The second%' and public.admin_mod_data('open')->0->>'author_handle' = 'artist4', 'the moderator sees what it says and who wrote it');
select pg_temp.ok(public.swap_given('00000000-0000-4000-8000-000000000004') = 1, 'a report alone takes no credit');
select public.admin_mod_resolve('other', (select id from rv limit 1), 'hide'); select pg_temp.ok(public.swap_given('00000000-0000-4000-8000-000000000004') = 0, 'a moderator who agrees does');
select pg_temp.refused('select public.admin_mod_resolve(''other'', gen_random_uuid(), ''hide'')', '%can only be dismissed%', 'other reports are still dismiss only');
insert into public.blocks values ('00000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000001');
select pg_temp.be(9); select pg_temp.ok(public.swap_next() is null and (public.swap_mine()->>'waiting')::int = 0, 'blocked people never meet here');

-- 4. who may call what
set role authenticated;
select pg_temp.refused('select * from public.swap_reviews', 'permission denied%', 'the reviews table is closed');
select pg_temp.refused('select public.swap_given(auth.uid())', 'permission denied%', 'the helpers are closed');
select pg_temp.refused('insert into public.founding_artists values (99, null)', 'permission denied%', 'nobody gives themselves a number');
select pg_temp.refused('insert into public.artist_permissions values (auth.uid(), true)', 'permission denied%', 'the switch only turns by its function');
reset role; set role anon;
select pg_temp.refused('select public.swap_mine()', 'permission denied%', 'signed out: no swaps');
select pg_temp.ok(public.embed_radio('onus') is not null and public.founding_left() = 0, 'signed out: the player and the count work');
reset role;
