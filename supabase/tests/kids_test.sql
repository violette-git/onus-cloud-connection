\set ON_ERROR_STOP on
create function pg_temp.ok(p boolean, w text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', w; end if; raise notice 'ok: %', w; end $$;
create function pg_temp.no(q text, w text) returns void language plpgsql as $$ begin begin execute q; exception when others then raise notice 'ok: % (%)', w, sqlerrm; return; end; raise exception 'FAILED, it went through: %', w; end $$;
create function pg_temp.who(u text, o text default '') returns void language sql as $$ select set_config('test.uid', u, false), set_config('test.owner', o, false) $$;
\set a '''11111111-1111-1111-1111-111111111111'''
\set b '''22222222-2222-2222-2222-222222222222'''
\set o '''33333333-3333-3333-3333-333333333333'''
insert into auth.users select x::uuid from unnest(array[:a, :b, :o]) x;
insert into public.profiles values (:a, 'ann', 'Ann'), (:b, 'bo', ''), (:o, 'own', 'Own');
insert into public.songs (id, owner_id, title) values ('aaaaaaaa-0000-0000-0000-000000000001', :a, 'One'), ('aaaaaaaa-0000-0000-0000-000000000002', :a, 'Two'), ('bbbbbbbb-0000-0000-0000-000000000001', :b, 'First'), ('aaaaaaaa-0000-0000-0000-000000000003', :a, 'Loud');
insert into public.radio_tracks (song_id, r2_key, car_r2_key, explicit) select id, 'radio/' || left(id::text, 8) || right(id::text, 1), null, title = 'Loud' from public.songs;
\set s1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set s2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set s3 '''aaaaaaaa-0000-0000-0000-000000000003'''
\set f1 '''bbbbbbbb-0000-0000-0000-000000000001'''
grant all on function pg_temp.ok(boolean, text), pg_temp.no(text, text), pg_temp.who(text, text) to anon, authenticated;
select pg_temp.who(:b); set role authenticated;
select pg_temp.no(format('select public.kids_offer(%L, 0, ''{}'', ''some words here'', false, true)', :s1), 'someone else cannot offer it');
select pg_temp.no('select * from public.kids_songs', 'the table is closed');
select pg_temp.no('select public.admin_kids()', 'a member cannot see the queue');
select pg_temp.no('select public.kids_on()', 'inner functions are closed');
select pg_temp.who(:a);
select pg_temp.no(format('select public.kids_offer(%L, 0, ''{}'', ''some words here'', false, false)', :s1), 'the artist has to say it is theirs');
select pg_temp.no(format('select public.kids_offer(%L, 0, ''{}'', '''', false, true)', :s1), 'words are needed');
select pg_temp.no(format('select public.kids_offer(%L, 0, ''{}'', '''', true, true)', :s3), 'an explicit song is refused');
select pg_temp.no(format('select public.kids_offer(%L, 0, ''{bogus}'', '''', true, true)', :s1), 'an unknown topic is refused');
select pg_temp.ok(public.kids_offer(:s1, 0, '{}', 'a crush on you now', false, true) = 'waiting', 'offered');
select pg_temp.ok(public.kids_list() -> 'songs' = '[]', 'a waiting song never plays');
select pg_temp.ok(public.kids_offer(:s2, 1, '{}', '', true, true, :f1) = 'asking', 'a kids'' version of another artist''s song asks first');
reset role; select id as t1 from public.radio_tracks where song_id = :s1 \gset
select pg_temp.who(:o, 'yes'); set role authenticated;
select pg_temp.ok(jsonb_array_length(public.admin_kids() -> 'waiting') = 1, 'the queue holds the one that waits, not the one that asks');
select pg_temp.no(format('select public.admin_kids_ok(%L, ''One'', %L, ''a crush on you now'', 0, ''{love}'', ''{sing}'', ''auto'')', :s1, :'t1'), 'love cannot go to 5 and under');
select pg_temp.no(format('select public.admin_kids_ok(%L, ''Other'', %L, ''a crush on you now'', 1, ''{love}'', ''{sing}'', ''auto'')', :s1, :'t1'), 'a changed title stops the OK');
select pg_temp.no(format('select public.admin_kids_ok(%L, ''Two'', null, '''', 1, ''{}'', ''{sing}'', ''auto'')', :s2), 'a song that asks cannot be OK''d');
select public.admin_kids_ok(:s1, 'One', :'t1', 'a crush on you now', 1, '{love}', '{sing,bed}', 'moon');
reset role; select pg_temp.who(''); set role anon;
select pg_temp.ok(public.kids_list() #>> '{songs,0,title}' = 'One' and public.kids_list() #>> '{songs,0,artist}' = 'Ann' and jsonb_array_length(public.kids_list() -> 'songs') = 1, 'the OK''d song plays for everyone');
reset role; select pg_temp.ok((select enabled from public.feature_flags where key = 'kids_door'), 'the way in opened by itself');
select pg_temp.ok(exists (select 1 from public.notifications where user_id = :a and kind = 'kids_on'), 'the artist hears');
update public.songs set title = 'One!!' where id = :s1; select pg_temp.ok(public.kids_list() -> 'songs' = '[]', 'a new title takes it off');
update public.songs set title = 'One' where id = :s1; select pg_temp.ok(jsonb_array_length(public.kids_list() -> 'songs') = 1, 'the old title brings it back');
insert into public.radio_tracks (song_id, r2_key) values (:s1, 'radio/new'); select pg_temp.ok(public.kids_list() -> 'songs' = '[]', 'a new file takes it off');
delete from public.radio_tracks where r2_key = 'radio/new';
update auth.users set banned_until = now() + interval '1 day' where id = :a; select pg_temp.ok(public.kids_list() -> 'songs' = '[]', 'a banned artist is off'); update auth.users set banned_until = null;
update public.feature_flags set enabled = false where key = 'kids'; select pg_temp.ok(public.kids_list() = '{"open": false, "songs": []}', 'the switch closes Kids'); update public.feature_flags set enabled = true where key = 'kids';
set role anon; select public.kids_report(:s1, 'x''; drop'); select pg_temp.ok(public.kids_list() -> 'songs' = '[]', 'a report takes it off'); reset role;
select pg_temp.ok(not (select enabled from public.feature_flags where key = 'kids_door'), 'and with no songs the way in closes');
select pg_temp.who(:o, 'yes'); set role authenticated;
select pg_temp.ok(public.admin_kids() #>> '{waiting,0,report_reason}' = 'other', 'the owner sees the report');
select public.admin_kids_ok(:s1, 'One', :'t1', 'a crush on you now', 1, '{love}', '{sing}', 'auto'); select public.kids_report(:s1, 'hate');
select pg_temp.ok(jsonb_array_length(public.kids_list() -> 'songs') = 1 and public.admin_kids() #>> '{waiting,0,report_reason}' = 'hate', 'a song just looked at keeps playing, and the report still waits');
select public.admin_kids_ok(:s1, 'One', :'t1', 'a crush on you now', 1, '{love}', '{sing}', 'auto'); select pg_temp.ok(jsonb_array_length(public.admin_kids() -> 'waiting') = 0, 'looked at');
select pg_temp.who(:a); select public.kids_second_look(:s1); select pg_temp.no(format('select public.kids_second_look(%L)', :s1), 'one second look');
select pg_temp.no(format('select public.kids_answer(%L, true)', :s2), 'only the first artist answers');
select pg_temp.who(:b); select pg_temp.ok(public.my_kids_songs() #>> '{asks,0,from_title}' = 'First', 'the first artist sees the question'); select public.kids_answer(:s2, true);
reset role; select id as t2 from public.radio_tracks where song_id = :s2 \gset
select pg_temp.who(:o, 'yes'); set role authenticated; select public.admin_kids_ok(:s2, 'Two', :'t2', '', 1, '{}', '{dance}', 'auto'); select pg_temp.ok(jsonb_array_length(public.kids_list() -> 'songs') = 2, 'their yes lets it in');
select pg_temp.who(:b); select public.kids_answer(:s2, false); select pg_temp.ok(jsonb_array_length(public.kids_list() -> 'songs') = 1, 'and taking it back takes it off');
select pg_temp.who(:o, 'yes'); select pg_temp.no(format('select public.admin_kids_off(%L)', :s2), 'the owner cannot go round that no');
select public.admin_kids_pass(:s1, 'Too grown-up'); select pg_temp.ok(public.admin_kids() #>> '{passed,0,title}' in ('One', 'Two'), 'passed'); select public.admin_kids_off(:s1);
select pg_temp.who(:a); select pg_temp.ok(public.my_kids_songs() #>> '{songs,0,title}' is not null and public.my_kids_songs() -> 'asks' = '[]', 'the artist''s page'); select public.kids_take_off(:s1);
select pg_temp.ok(public.kids_list() -> 'songs' = '[]', 'the artist can always take it off');
reset role;
