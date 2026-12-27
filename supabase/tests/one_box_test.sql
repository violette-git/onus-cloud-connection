-- Checks for 20261227160000_onus_one_box.sql, run by scripts/new-one-box-db-test.sh on a throwaway database.
set client_min_messages = notice;
create function pg_temp.ok(what text, good boolean) returns void language plpgsql as $$ begin
  if good is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.says(q text) returns text language plpgsql as $$ begin execute q; return 'nothing'; exception when others then return sqlerrm; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.me(n int) returns void language sql as $$ select set_config('request.uid', case when n is null then '' else pg_temp.u(n)::text end, false) $$;
create function pg_temp.sid(n int) returns text language sql as $$ select '30000000-0000-4000-8000-' || lpad(n::text, 12, '0') $$;
create function pg_temp.pic(x text) returns text language sql as $$ select 'pics/' || lpad(x, 32, '0') || '.jpg' $$;
create function pg_temp.song(who int, t text, suno int default null, days int default 1) returns uuid language sql as $$
  insert into public.songs (owner_id, title, suno_url, made_with, created_at) values (pg_temp.u(who), t, 'https://suno.com/song/' || pg_temp.sid(suno), case when suno is null then 'other' else 'suno' end, now() - make_interval(days => days)) returning id $$;
create sequence pg_temp.n start 1000;
-- What the worker does: signs what it read in the file, then adds it.
create function pg_temp.add(who int, song uuid, nm text, file_sid text, spoil text default '', said text default null) returns public.radio_tracks language plpgsql as $$
declare k text := 'radio/' || lpad(to_hex(nextval('pg_temp.n')), 32, '0') || '.mp3'; e bigint := floor(extract(epoch from now()))::bigint + 600; begin
  perform pg_temp.me(who);
  return public.song_file_add_checked(song, k, 'audio/mpeg', 5000, 180000, null, null, false, true, true, file_sid, coalesce(said, nm), e,
    encode(extensions.hmac(format('v3|%s|%s|%s|audio/mpeg|5000|180000|||0|1|%s|%s|%s', pg_temp.u(who), song, k, e, coalesce(file_sid, ''), coalesce(nm, '')), repeat('s', 40), 'sha256'), 'hex') || spoil);
end $$;
create function pg_temp.confirm(who int) returns void language sql as $$ select pg_temp.me(who); select public.song_file_confirm_all('pro'); select public.song_file_license_all('none') $$;
-- Every place a file could play from.
create function pg_temp.plays(p_song uuid) returns int language plpgsql as $$
declare n int; begin
  select (select count(*) from public.radio_channels c, public.radio_channel_pool(c.id) p join public.radio_tracks t on t.id = p.track_id where t.song_id = p_song and c.id = 'onus')
    + (public.radio_ready_track(p_song) is not null)::int + public.song_radio_ready(p_song)::int + (public.embed_song(p_song)->>'key' is not null)::int + (public.version_file(p_song) is not null)::int
    + (select count(*) from game_private.pool() g where g.song_id = p_song)
    + (select count(*) from jsonb_array_elements(public.car_songs('new', null, 200)) x where x->>'song_id' = p_song::text) into n; return n;
end $$;
create function pg_temp.cover(who int, song uuid, x text, again boolean default false, spoil text default '') returns json language plpgsql as $$
declare e bigint := floor(extract(epoch from now()))::bigint + 600; begin
  perform pg_temp.me(who);
  return public.song_cover_upload(song, pg_temp.pic(x), 9000, again, e, encode(extensions.hmac(format('cover1|%s|%s|%s|9000|%s|%s', pg_temp.u(who), song, pg_temp.pic(x), case when again then '1' else '0' end, e), repeat('s', 40), 'sha256'), 'hex') || spoil);
end $$;
create function pg_temp.waiting() returns json language sql as $$ select pg_temp.me(6); select public.admin_song_checks()->'waiting' $$;

create function pg_temp.names() returns text[] language plpgsql as $$ begin return public.my_suno_names(); end $$; -- sees what the same step just saved

-- ---------------- names
do $$ begin
  perform pg_temp.ok('names are cleaned: one line, no hidden characters, 80 at most', public.suno_name_clean(E'  Demo \n\t  Name\u200b\u0007 ') = 'Demo Name' and char_length(public.suno_name_clean(repeat('x', 300))) = 80 and public.suno_name_clean(E' \u200b ') is null);
  perform pg_temp.ok('capitals, spaces and a leading @ make no difference', public.suno_name_key('@Demo  NAME') = 'demoname' and public.suno_name_key('@') is null);
  perform pg_temp.me(null);
  perform pg_temp.ok('signed out: refused', pg_temp.says('select public.confirm_suno_name(''x'')') = 'Sign in first');
  perform pg_temp.me(1);
  perform pg_temp.ok('no names yet', pg_temp.names() = '{}');
  perform pg_temp.ok('an empty name is refused', pg_temp.says('select public.confirm_suno_name('' @ '')') = 'That does not look like a Suno name');
  perform pg_temp.ok('the first name is saved', public.confirm_suno_name(' Demo  One ') = 'ok' and pg_temp.names() = array['Demo One']);
  perform pg_temp.ok('the same name again is fine, however it is written', public.confirm_suno_name('demo one') = 'ok' and public.confirm_suno_name('DEMO_ONE') = 'ok' and cardinality(pg_temp.names()) = 1);
  perform pg_temp.ok('a different one is not saved', public.confirm_suno_name('Somebody') = 'other' and cardinality(pg_temp.names()) = 1);
  perform pg_temp.me(2);
  perform pg_temp.ok('someone else''s name is taken', public.confirm_suno_name('DemoOne') = 'taken' and pg_temp.names() = '{}');
  update public.profiles set suno_handle = 'demo_two' where id = pg_temp.u(2);
  perform pg_temp.ok('the Suno handle on the profile counts as a name', pg_temp.names() = array['demo_two'] and public.confirm_suno_name('Someone') = 'other');
  perform pg_temp.ok('and the name that goes with it can be confirmed', public.confirm_suno_name('Demo Two') = 'ok' and pg_temp.names() = array['Demo Two', 'demo_two']);
  perform pg_temp.me(3);
  perform pg_temp.ok('another person''s handle is taken too', public.confirm_suno_name('demo_two') = 'taken');
end $$;

-- ---------------- the check at upload
do $$
declare s uuid; t public.radio_tracks; w json; s2 uuid; c uuid; victim uuid; begin
  update public.artist_permissions set site_player = true;
  s := pg_temp.song(1, 'Mine', 1); update public.songs set ai_level = 'ai_generated' where id = s;
  t := pg_temp.add(1, s, 'demo one', pg_temp.sid(1)); perform pg_temp.confirm(1);
  perform pg_temp.ok('your own name: no hold, it plays everywhere', t.status = 'active' and t.held_reason is null and pg_temp.plays(s) = 7);
  perform pg_temp.ok('no name in the file, or no tags at all: no hold', (pg_temp.add(1, pg_temp.song(1, 'No name', 2), null, pg_temp.sid(2))).held_reason is null and (pg_temp.add(1, pg_temp.song(1, 'No tags'), null, null)).status = 'active');
  perform pg_temp.ok('nobody who never confirmed a name is held for one', (pg_temp.add(3, pg_temp.song(3, 'New artist', 3), 'Whoever', pg_temp.sid(3))).held_reason is null);
  perform pg_temp.ok('a changed name or song id is refused', pg_temp.says(format('select pg_temp.add(1, %L, ''Somebody'', null, '''', ''Demo One'')', pg_temp.song(1, 'Forged'))) like 'This upload could not be checked%'
    and pg_temp.says(format('select pg_temp.add(1, %L, ''Demo One'', null, ''x'')', pg_temp.song(1, 'Forged 2'))) like 'This upload could not be checked%');

  s := pg_temp.song(1, 'Other name', 4); update public.songs set ai_level = 'ai_generated' where id = s;
  t := pg_temp.add(1, s, 'Somebody Else', pg_temp.sid(4)); perform pg_temp.confirm(1);
  perform pg_temp.ok('another name than your own: held, and it plays nowhere', t.held_reason = 'other_name' and t.status = 'hidden' and pg_temp.plays(s) = 0);
  select * into t from public.radio_tracks where id = t.id;
  perform pg_temp.ok('even its confirmations do not clear it', not public.radio_track_cleared(t) and t.paid_download_confirmed_at is not null);
  perform pg_temp.me(5); insert into public.radio_reports values (t.id, pg_temp.u(3), 'x');
  perform pg_temp.ok('a moderator''s unhide cannot switch it on', pg_temp.says(format('select public.admin_mod_resolve(''radio_track'', %L, ''unhide'')', t.id)) like 'This file waits on the Song checks page%');
  perform pg_temp.ok('a second file is refused with the reason', pg_temp.says(format('select pg_temp.add(1, %L, null, null)', s)) like '%waiting for a quick check. Remove it first%');

  perform pg_temp.ok('a name that belongs to someone else: held', (pg_temp.add(3, pg_temp.song(3, 'Taken', 5), 'DEMO ONE', pg_temp.sid(5))).held_reason = 'name_taken');
  update public.profiles set suno_handle = 'demoone' where id = pg_temp.u(4);
  perform pg_temp.ok('typing that name on your own profile does not help', (pg_temp.add(4, pg_temp.song(4, 'Taken 2', 6), 'Demo One', pg_temp.sid(6))).held_reason = 'name_taken');
  update public.profiles set suno_handle = null where id = pg_temp.u(4);

  victim := pg_temp.song(1, 'First here', 7, 20);
  s := pg_temp.song(3, 'Copied', 7, 2);
  t := pg_temp.add(3, s, null, pg_temp.sid(7));
  perform pg_temp.ok('a Suno song someone else added first: held', t.held_reason = 'same_song' and (select other_song_id = victim from public.song_file_checks where track_id = t.id));
  perform pg_temp.ok('the one who added it first is not held', (pg_temp.add(1, victim, 'Demo One', pg_temp.sid(7))).held_reason is null);
  perform pg_temp.ok('the link inside the file counts too', (pg_temp.add(4, pg_temp.song(4, 'Says it is another tool'), null, pg_temp.sid(7))).held_reason = 'same_song');
  s2 := pg_temp.song(1, 'Two versions', 8);
  t := pg_temp.add(1, s2, 'Demo One', pg_temp.sid(99));
  perform pg_temp.ok('your own file under another link plays, and is noted', t.held_reason is null and t.status = 'active' and (select reason = 'other_link' from public.song_file_checks where track_id = t.id));
  perform pg_temp.ok('ONUS admins are never held or noted', (pg_temp.add(6, pg_temp.song(6, 'Owner', 7), 'Demo One', pg_temp.sid(77))).held_reason is null and not exists (select 1 from public.song_file_checks c join public.songs x on x.id = c.song_id where x.owner_id = pg_temp.u(6)));
end $$;
do $$ declare s uuid; begin
  perform pg_temp.song(2, 'Link only', 7, 1);
  perform pg_temp.ok('the list has the held files, the note and the link-only song', (select count(*) from json_array_elements(pg_temp.waiting())) = 7
    and (select count(*) from json_array_elements(pg_temp.waiting()) x where x->>'kind' = 'link' and x->>'title' = 'Link only' and x->'other_song'->>'title' = 'First here' and x->>'other_handle' = 'demo_1' and x->>'has_file' = 'false') = 1);
  perform pg_temp.ok('with the names on both sides', (select x->>'file_name' = 'Somebody Else' and x->'names'->>0 = 'Demo One' and x->>'handle' = 'demo_1' from json_array_elements(pg_temp.waiting()) x where x->>'title' = 'Other name'));
  perform pg_temp.ok('the link-only song still shows', exists (select 1 from public.songs where title = 'Link only' and hidden_at is null));
  perform pg_temp.me(5);
  perform pg_temp.ok('moderators and members cannot open it', pg_temp.says('select public.admin_song_checks()') = 'Only ONUS admins can see this' and pg_temp.says('select public.admin_song_check_decide(gen_random_uuid(), ''clear'')') = 'Only ONUS admins can do this');
end $$;

-- ---------------- deciding
create function pg_temp.chk(t text) returns uuid language sql as $$ select (x->>'id')::uuid from json_array_elements(pg_temp.waiting()) x where x->>'title' = t $$;
do $$
declare s uuid; t public.radio_tracks; j json; k text[]; begin
  select id into s from public.songs where title = 'Other name';
  -- three more files over the same name
  perform pg_temp.add(1, pg_temp.song(1, 'Other name ' || n, 20 + n), 'somebody else', pg_temp.sid(20 + n)) from generate_series(1, 3) n; perform pg_temp.confirm(1);
  j := public.admin_song_check_decide(pg_temp.chk('Other name'), 'clear', true, 'same person');
  perform pg_temp.ok('clear with "this name is theirs too": it plays, and so do the others over that name', pg_temp.plays(s) = 7 and (j->>'also_cleared')::int = 3 and (select count(*) = 0 from public.radio_tracks where uploader_id = pg_temp.u(1) and held_reason is not null));
  perform pg_temp.me(1);
  perform pg_temp.ok('the name is saved for next time', 'Somebody Else' = any (pg_temp.names()) and (pg_temp.add(1, pg_temp.song(1, 'Next', 30), 'Somebody else', pg_temp.sid(30))).held_reason is null);
  perform pg_temp.ok('the artist hears about it once', (select count(*) = 1 from public.notifications where user_id = pg_temp.u(1) and kind = 'file_cleared' and song_id = s and actor_id is null));
  perform pg_temp.ok('and it is in the audit log', (select detail->>'note' = 'same person' and detail->>'name_saved' = 'Somebody Else' and detail->>'also_cleared' = '3' and target_id = s::text from public.admin_audit where action = 'song_check.clear'));

  select id into s from public.songs where title = 'Copied';
  j := public.admin_song_check_decide(pg_temp.chk('Copied'), 'keep_off');
  perform pg_temp.ok('keep off: the file is off, the song stays, the artist is told', (select status = 'removed' from public.radio_tracks where song_id = s) and exists (select 1 from public.songs where id = s and hidden_at is null)
    and exists (select 1 from public.notifications where user_id = pg_temp.u(3) and kind = 'file_kept_off' and song_id = s) and pg_temp.chk('Copied') is null);
  perform pg_temp.ok('the same file again waits again', (pg_temp.add(3, s, null, pg_temp.sid(7))).held_reason = 'same_song');
  perform pg_temp.me(3); k := public.song_file_remove((select id from public.radio_tracks where song_id = s and status = 'hidden'));
  perform pg_temp.ok('the artist can take a waiting file off', cardinality(k) = 1 and pg_temp.chk('Copied') is null);

  s := pg_temp.song(4, 'Cleared copy', 7, 1); perform pg_temp.add(4, s, null, pg_temp.sid(7));
  perform public.admin_song_check_decide(pg_temp.chk('Cleared copy'), 'clear');
  perform pg_temp.me(4); perform public.song_file_remove((select id from public.radio_tracks where song_id = s and status = 'active'));
  perform pg_temp.ok('what was cleared once is not held again on that song', (pg_temp.add(4, s, null, pg_temp.sid(7))).held_reason is null and pg_temp.chk('Cleared copy') is null);

  perform pg_temp.me(6);
  perform pg_temp.ok('a link-only song can not be "kept off", only cleared', pg_temp.says(format('select public.admin_song_check_decide(%L, ''keep_off'')', pg_temp.chk('Link only'))) like 'This song has no audio file on ONUS%');
  j := public.admin_song_check_decide(pg_temp.chk('Link only'), 'clear');
  perform pg_temp.ok('and then it leaves the list', pg_temp.chk('Link only') is null and (select count(*) = 0 from public.notifications where user_id = pg_temp.u(2)));
  j := public.admin_song_check_decide(pg_temp.chk('Two versions'), 'clear');
  perform pg_temp.ok('a note is ticked off without a word to the artist', (select status = 'active' from public.radio_tracks r join public.songs x on x.id = r.song_id where x.title = 'Two versions') and (select count(*) = 1 from public.notifications where user_id = pg_temp.u(1)));
  perform pg_temp.ok('a name can only be saved when there is one', pg_temp.says(format('select public.admin_song_check_decide(%L, ''clear'', true)', pg_temp.chk('Says it is another tool'))) = 'There is no name in this file to save');
  perform pg_temp.ok('deciding twice is refused', pg_temp.says(format('select public.admin_song_check_decide(%L, ''clear'')', (select id from public.song_file_checks where status = 'cleared' limit 1))) like 'This one is not waiting any more%');
  perform pg_temp.ok('the last decisions are listed', json_array_length(public.admin_song_checks()->'decided') >= 5 and public.admin_song_checks()->'decided'->0->>'by' = 'demo_6');
  j := public.admin_song_check_decide(pg_temp.chk('Taken'), 'clear', true);
  perform pg_temp.me(3);
  perform pg_temp.ok('an admin may give two accounts the same name', 'DEMO ONE' = any (pg_temp.names()) and (pg_temp.add(3, pg_temp.song(3, 'Shared name', 31), 'Demo One', pg_temp.sid(31))).held_reason is null);
end $$;

-- ---------------- covers
do $$
declare s uuid := (select id from public.songs where title = 'Mine'); s2 uuid; j json; url text; begin
  j := pg_temp.cover(1, s, 'a1'); url := 'https://onus.social/api/picture/' || substr(pg_temp.pic('a1'), 6);
  perform pg_temp.ok('a cover goes on the song', j->>'url' = url and j->>'kept' = 'false' and (select cover_url = url from public.songs where id = s));
  j := pg_temp.cover(1, s, 'a2');
  perform pg_temp.ok('a second one does not replace it unasked', j->>'kept' = 'true' and j->>'url' = url and (select count(*) = 1 from public.song_covers));
  j := pg_temp.cover(1, s, 'a2', true);
  perform pg_temp.ok('asked for, it does, and the old file is handed back', j->>'kept' = 'false' and j->'old'->>0 = pg_temp.pic('a1') and json_array_length(j->'old') = 1 and (select cover_url like '%a2.jpg' from public.songs where id = s));
  perform pg_temp.ok('the old file is marked gone once, the one in use never', public.song_covers_purged(array[pg_temp.pic('a1'), pg_temp.pic('a2')]) = 1);
  perform pg_temp.ok('a changed ticket is refused', pg_temp.says(format('select pg_temp.cover(1, %L, ''a3'', true, ''x'')', s)) like 'This upload could not be checked%');
  perform pg_temp.ok('only on your own songs', pg_temp.says(format('select pg_temp.cover(2, %L, ''a3'', true)', s)) = 'You can only add a cover to your own songs');
  perform pg_temp.me(2);
  perform pg_temp.ok('nor take one off someone else''s', pg_temp.says(format('select public.song_cover_clear(%L)', s)) = 'You can only change the cover of your own songs');
  perform pg_temp.me(1); j := public.song_cover_clear(s);
  perform pg_temp.ok('the owner takes it off', (select cover_url is null from public.songs where id = s) and j->'old'->>0 = pg_temp.pic('a2'));
  -- a new Suno link, and a deleted song
  s2 := pg_temp.song(1, 'Relinked', 40); perform pg_temp.cover(1, s2, 'b1'); update public.songs set suno_url = 'https://suno.com/song/' || pg_temp.sid(41) where id = s2;
  perform pg_temp.ok('a new Suno link takes the cover off, as before, and its file leaves', (select cover_url is null from public.songs where id = s2) and (select not in_use from public.song_covers where r2_key = pg_temp.pic('b1')));
  s2 := pg_temp.song(1, 'Deleted', 42); perform pg_temp.cover(1, s2, 'b2'); delete from public.songs where id = s2;
  perform pg_temp.ok('deleting the song leaves its file to delete', (select not in_use and song_id is null and purged_at is null from public.song_covers where r2_key = pg_temp.pic('b2')));
  -- moderators
  perform pg_temp.cover(1, s, 'c1'); perform pg_temp.me(2);
  perform pg_temp.ok('members cannot remove other covers', pg_temp.says(format('select public.admin_cover_remove(%L)', s)) = 'Only ONUS admins can see this');
  perform pg_temp.me(5); j := public.admin_cover_remove(s, 'not ok');
  perform pg_temp.ok('a moderator can, with a note in the log, and gets the files to delete', (select cover_url is null from public.songs where id = s) and (select count(*) = 1 from json_array_elements_text(j->'old') x where x = pg_temp.pic('c1'))
    and (select detail->>'note' = 'not ok' and detail->>'was_link' = 'false' from public.admin_audit where action = 'cover.remove') and public.song_covers_purged(array[pg_temp.pic('c1')]) = 1);
  insert into public.song_covers (r2_key, owner_id, byte_size, in_use) select pg_temp.pic('e' || n), pg_temp.u(2), 1, false from generate_series(1, 100) n;
  perform pg_temp.ok('100 a day', pg_temp.says(format('select pg_temp.cover(2, %L, ''d1'', true)', (select id from public.songs where owner_id = pg_temp.u(2) limit 1))) like 'You can add 100 covers a day%');
end $$;

-- ---------------- what a browser may do by itself
select pg_temp.cover(1, (select id from public.songs where title = 'Mine'), 'c2');
select pg_temp.me(1);
set role authenticated;
do $$
declare mine uuid := (select id from public.songs where title = 'Mine'); other uuid := (select id from public.songs where title = 'Next'); begin
  perform pg_temp.ok('an ONUS picture address cannot be set by hand', pg_temp.says(format('update public.songs set cover_url = %L where id = %L', 'https://onus.social/api/picture/' || substr(pg_temp.pic('c2'), 6), other)) = 'Add the cover as a picture, not as a link'
    and pg_temp.says(format('insert into public.songs (owner_id, title, made_with, cover_url) values (%L, ''x'', ''other'', %L)', pg_temp.u(1), 'https://onus.social/api/picture/' || substr(pg_temp.pic('c2'), 6))) = 'Add the cover as a picture, not as a link');
  perform pg_temp.ok('nor any other site''s', pg_temp.says(format('update public.songs set cover_url = ''https://example.com/a.jpg'' where id = %L', other)) like '%songs_cover_url_suno_image%'
    and pg_temp.says(format('update public.songs set cover_url = ''https://onus.social/other.jpg'' where id = %L', other)) like 'Add the cover%');
  perform pg_temp.ok('Suno''s still can', pg_temp.says(format('update public.songs set cover_url = ''https://cdn2.suno.ai/a.jpeg'' where id = %L', other)) = 'nothing');
  perform pg_temp.ok('saving the song with its own cover is fine', pg_temp.says(format('update public.songs set title = ''Mine'', cover_url = cover_url where id = %L', mine)) = 'nothing');
  perform pg_temp.ok('the names, checks and covers cannot be read', pg_temp.says('select * from public.suno_names') like 'permission denied%' and pg_temp.says('select * from public.song_file_checks') like 'permission denied%' and pg_temp.says('select * from public.song_covers') like 'permission denied%');
  perform pg_temp.ok('nor the inner steps called', pg_temp.says('select * from public.song_checks_open()') like 'permission denied%' and pg_temp.says('select public.song_file_doubt(gen_random_uuid(), gen_random_uuid(), null, null)') like 'permission denied%' and pg_temp.says('select public.song_covers_old(gen_random_uuid())') like 'permission denied%');
  perform pg_temp.ok('nor a waiting file switched on', pg_temp.says('update public.radio_tracks set held_reason = null, status = ''active''') like 'permission denied%');
  perform pg_temp.ok('the artist sees only their own waiting files', (select count(*) = 0 from public.radio_tracks where held_reason is not null and uploader_id <> pg_temp.u(1)));
end $$;
reset role; set role anon;
do $$ begin
  perform pg_temp.ok('signed-out visitors see no waiting file', (select count(*) = 0 from public.radio_tracks where status <> 'active' or held_reason is not null) and (select count(*) > 0 from public.radio_tracks));
  perform pg_temp.ok('and can do nothing', pg_temp.says('select public.my_suno_names()') like 'permission denied%' and pg_temp.says('select public.confirm_suno_name(''x'')') like 'permission denied%' and pg_temp.says('select public.admin_song_checks()') like 'permission denied%' and pg_temp.says('select public.song_cover_clear(gen_random_uuid())') like 'permission denied%');
end $$;
reset role;

-- ---------------- deleting the account
do $$ declare keys text[]; begin
  perform pg_temp.cover(1, pg_temp.song(1, 'Leaving', 50), 'c3'); perform pg_temp.add(4, pg_temp.song(4, 'Points at them', 50, 0), null, pg_temp.sid(50));
  keys := public.delete_my_account('demo_1'); -- signed in as 4 now: refused by the handle
  exception when others then perform pg_temp.ok('only your own account', sqlerrm like 'Type your handle exactly%');
end $$;
do $$ declare keys text[]; begin
  perform pg_temp.cover(1, pg_temp.song(1, 'Leaving', 50), 'c3'); perform pg_temp.add(4, pg_temp.song(4, 'Points at them', 50, 0), null, pg_temp.sid(50)); perform pg_temp.me(1);
  keys := public.delete_my_account('demo_1');
  perform pg_temp.ok('deleting the account hands back its covers', keys @> array[pg_temp.pic('c2'), pg_temp.pic('c3'), pg_temp.pic('b2')] and not keys @> array[pg_temp.pic('a1')]);
  perform pg_temp.ok('its names, checks and cover notes are gone', not exists (select 1 from public.suno_names where owner_id = pg_temp.u(1)) and not exists (select 1 from public.song_covers where owner_id = pg_temp.u(1)) and not exists (select 1 from public.song_file_checks c left join public.songs s on s.id = c.song_id where s.id is null));
  perform pg_temp.ok('a check that pointed at them still opens', (select x->'other_song' is null or x->>'other_song' is null from json_array_elements(pg_temp.waiting()) x where x->>'title' = 'Points at them'));
end $$;

-- ---------------- left for the undo to clean up
do $$ declare s uuid := pg_temp.song(2, 'Undo cover', 60); begin
  delete from public.song_covers where owner_id = pg_temp.u(2);
  update public.songs set cover_url = 'https://cdn2.suno.ai/undo.jpeg' where id = s;
  perform pg_temp.cover(2, s, 'f0', true); perform pg_temp.cover(2, s, 'f1', true);
  perform pg_temp.add(2, pg_temp.song(2, 'Undo hold', 61), 'Not Two', pg_temp.sid(61)); perform pg_temp.confirm(2);
  perform pg_temp.ok('one cover and one waiting file are left for the undo', (select count(*) = 1 from public.radio_tracks where uploader_id = pg_temp.u(2) and held_reason is not null) and (select before_url = 'https://cdn2.suno.ai/undo.jpeg' from public.song_covers where r2_key = pg_temp.pic('f1')));
end $$;
