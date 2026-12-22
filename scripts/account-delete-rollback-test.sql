-- Rolled-back test for 20261222050000_onus_account_delete.sql (never commits).
-- Run as one script: begin; <migration>; <this file>. The DO block always ends with
-- raise exception 'RESULT:...', so the whole transaction (migration and throwaway users) rolls back.
-- Two throwaway users are made inside the transaction: A (deleted) and B (stays). Demo data only.
do $$
declare
  log text := '';
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_song_a uuid; v_song_b uuid; v_room uuid; v_comment uuid;
  v_keys text[]; v_n int; v_total int := 0; v_left text := '';
  r record;
  k_track text := 'radio/' || md5('demo-track-a') || '.mp3';
  k_car text := 'radio/' || md5('demo-car-a') || '.mp3';
  k_take text := 'collab/' || md5('demo-take-b-in-a-room') || '.mp3';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (v_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo-delete-a@example.invalid', '{"handle":"demo_del_a"}', now(), now()),
         (v_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo-delete-b@example.invalid', '{"handle":"demo_del_b"}', now(), now());
  select count(*) into v_n from public.profiles where id in (v_a, v_b);
  log := log || format('profiles made=%s; ', v_n);

  -- A's data, and B's data that touches A.
  insert into public.songs (owner_id, title, made_with, suno_url) values (v_a, 'Demo song A', 'suno', 'https://suno.com/song/' || gen_random_uuid()) returning id into v_song_a;
  insert into public.songs (owner_id, title, made_with, suno_url) values (v_b, 'Demo song B', 'suno', 'https://suno.com/song/' || gen_random_uuid()) returning id into v_song_b;
  insert into public.radio_tracks (song_id, uploader_id, r2_key, car_r2_key, car_byte_size, content_type, byte_size, duration_ms, rights_confirmed_at)
  values (v_song_a, v_a, k_track, k_car, 500, 'audio/mpeg', 1000, 60000, now());
  insert into public.follows (follower_id, followee_id) values (v_a, v_b), (v_b, v_a);
  insert into public.messages (sender_id, recipient_id, body) values (v_a, v_b, 'demo hi'), (v_b, v_a, 'demo hi back');
  insert into public.comments (author_id, body, song_id) values (v_b, 'demo comment on A song', v_song_a) returning id into v_comment;
  insert into public.comments (author_id, body, song_id) values (v_a, 'demo comment by A on B song', v_song_b);
  insert into public.reactions (target_type, target_id, user_id, emoji) values ('song', v_song_a, v_b, '🎧');
  insert into public.song_likes (song_id, user_id) values (v_song_a, v_b), (v_song_b, v_a);
  insert into public.posts (author_id, body) values (v_a, 'demo post');
  insert into public.collab_rooms (owner_id, title, brief) values (v_a, 'Demo room', 'Demo brief') returning id into v_room;
  insert into public.collab_takes (room_id, author_id, role, r2_key, content_type, byte_size, duration_ms)
  values (v_room, v_b, 'vocals', k_take, 'audio/mpeg', 1000, 5000);

  perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Wrong handle is refused, and nothing is deleted.
  begin
    perform public.delete_my_account('someone_else');
    log := log || 'FAIL wrong handle accepted; ';
  exception when others then log := log || format('ok wrong handle: %s; ', sqlerrm); end;

  -- The table of leftover files is hidden from clients.
  begin
    perform 1 from public.account_deleted_files;
    log := log || 'FAIL client can read account_deleted_files; ';
  exception when insufficient_privilege then log := log || 'ok leftovers hidden; '; end;

  -- Right handle (with @ and other case) deletes, and returns all three R2 keys.
  v_keys := public.delete_my_account('@Demo_Del_A');
  log := log || format('keys=%s all3=%s; ', coalesce(array_length(v_keys, 1), 0), v_keys @> array[k_track, k_car, k_take]);
  -- Same (still signed) token clears its own leftovers.
  v_n := public.account_files_purged(v_keys);
  log := log || format('purged=%s; ', v_n);
  reset role;

  -- Nothing left for A, in any column that points at auth.users or profiles.
  for r in
    select c.conrelid::regclass::text as tbl, a.attname as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.contype = 'f' and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
  loop
    execute format('select count(*) from %s where %I = $1', r.tbl, r.col) into v_n using v_a;
    if v_n > 0 then v_left := v_left || format('%s.%s=%s ', r.tbl, r.col, v_n); end if;
    v_total := v_total + v_n;
  end loop;
  select count(*) into v_n from auth.users where id = v_a;
  log := log || format('auth user A left=%s; rows left for A=%s %s; ', v_n, v_total, v_left);
  select count(*) into v_n from public.reactions where target_id = v_song_a;
  log := log || format('reactions on A song left=%s; ', v_n);
  select count(*) into v_n from public.comments where id = v_comment;
  log := log || format('B comment on A song left=%s; ', v_n);
  select count(*) into v_n from public.collab_takes where room_id = v_room;
  log := log || format('takes in A room left=%s; ', v_n);
  select count(*) into v_n from public.account_deleted_files where account_id = v_a;
  log := log || format('leftover file rows=%s; ', v_n);
  -- B is untouched.
  select count(*) into v_n from public.songs where owner_id = v_b;
  log := log || format('B songs=%s; ', v_n);
  select count(*) into v_n from public.profiles where id = v_b;
  log := log || format('B profile=%s; ', v_n);

  -- An owner cannot delete themselves.
  insert into public.admin_roles (user_id, role) values (v_b, 'owner');
  perform set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.delete_my_account('demo_del_b');
    log := log || 'FAIL owner deleted; ';
  exception when others then log := log || format('ok owner refused: %s; ', sqlerrm); end;
  -- Signed out: refused.
  perform set_config('request.jwt.claims', '', true);
  begin
    perform public.delete_my_account('demo_del_b');
    log := log || 'FAIL anonymous call accepted; ';
  exception when others then log := log || format('ok signed out: %s; ', sqlerrm); end;
  reset role;

  raise exception 'RESULT:%', log;
end $$;
