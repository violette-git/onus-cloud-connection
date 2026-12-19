-- Local checks for 20261219180000_onus_song_lyrics.sql. Run by scripts/lyrics-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
\o /dev/null
insert into public.profiles values
  ('00000000-0000-4000-8000-000000000001','demo_a'),('00000000-0000-4000-8000-000000000002','demo_b');
insert into public.songs (id, owner_id, title) values
  ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000001','Demo shared'),
  ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000001','Demo hidden');

do $$ begin
  if (select share_lyrics from public.songs where id = '00000000-0000-4000-8000-000000000101') is not true then
    raise exception '1 FAIL: share_lyrics should default to true'; end if;
end $$;
\echo '1. share_lyrics defaults to on'

-- the owner writes lyrics for both songs and turns sharing off on the second
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);
insert into public.song_lyrics (song_id, lyrics) values
  ('00000000-0000-4000-8000-000000000101', '  Demo line one  '),
  ('00000000-0000-4000-8000-000000000102', 'Demo private line');
update public.songs set share_lyrics = false where id = '00000000-0000-4000-8000-000000000102';
do $$ begin
  if (select count(*) from public.song_lyrics) <> 2 then raise exception '2 FAIL: owner should see both'; end if;
  if (select lyrics from public.song_lyrics where song_id = '00000000-0000-4000-8000-000000000101') <> 'Demo line one' then
    raise exception '2 FAIL: lyrics should be trimmed'; end if;
end $$;
\echo '2. owner writes and reads own lyrics, text is trimmed'

-- someone else, signed in
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false);
do $$ begin
  if (select count(*) from public.song_lyrics) <> 1 then raise exception '3 FAIL: other user should only see shared lyrics'; end if;
  begin
    insert into public.song_lyrics (song_id, lyrics) values ('00000000-0000-4000-8000-000000000101', 'x')
      on conflict (song_id) do update set lyrics = 'x';
    raise exception '3 FAIL: other user wrote lyrics';
  exception when insufficient_privilege then null;
  end;
  update public.song_lyrics set lyrics = 'x';
  if exists (select 1 from public.song_lyrics where lyrics = 'x') then raise exception '3 FAIL: other user updated lyrics'; end if;
end $$;
\echo '3. other users see only shared lyrics and cannot write them'

reset role;
set role anon;
do $$ begin
  if (select count(*) from public.song_lyrics) <> 1 then raise exception '4 FAIL: anon should see only shared lyrics'; end if;
  begin
    insert into public.song_lyrics (song_id, lyrics) values ('00000000-0000-4000-8000-000000000102', 'x');
    raise exception '4 FAIL: anon wrote lyrics';
  exception when insufficient_privilege then null;
  end;
end $$;
\echo '4. signed-out visitors see only shared lyrics and cannot write'

-- sending the hidden song to the radio switches sharing on, and it cannot be switched off while live
reset role;
insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms, rights_confirmed_at)
values ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001',
        'radio/' || md5('lyrics-demo') || '.mp3', 'audio/mpeg', 1000, 60000, now());
do $$ begin
  if (select share_lyrics from public.songs where id = '00000000-0000-4000-8000-000000000102') is not true then
    raise exception '5 FAIL: radio track should switch sharing on'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);
do $$ begin
  begin
    update public.songs set share_lyrics = false where id = '00000000-0000-4000-8000-000000000102';
    raise exception '5 FAIL: sharing switched off while on the radio';
  exception when raise_exception then
    if sqlerrm not like '%always share their lyrics%' then raise; end if;
  end;
end $$;
reset role;
update public.radio_tracks set status = 'removed' where song_id = '00000000-0000-4000-8000-000000000102';
update public.songs set share_lyrics = false where id = '00000000-0000-4000-8000-000000000102';
\echo '5. radio songs always share lyrics; after removal sharing can be turned off'

do $$ begin
  begin
    insert into public.song_lyrics (song_id, lyrics) values ('00000000-0000-4000-8000-000000000102', repeat('a', 6001))
      on conflict (song_id) do update set lyrics = excluded.lyrics;
    raise exception '6 FAIL: over-long lyrics accepted';
  exception when check_violation then null;
  end;
end $$;
\echo '6. lyrics are capped at 6000 characters'
\echo 'lyrics checks passed'
