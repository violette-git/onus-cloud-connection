-- For scripts/new-whats-waiting-db-test.sh: counts, what is new, quiet, blocked, hidden, someone else, signed out.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); g uuid := gen_random_uuid(); q uuid := gen_random_uuid(); s uuid := gen_random_uuid(); w jsonb; t timestamptz := now() - interval '1 hour';
begin
  insert into public.profiles (id, handle, display_name) values (a, 'wait_a', 'Ann'), (b, 'wait_b', 'Bo'), (c, 'wait_c', 'Cy');
  insert into public.songs (id, owner_id, title) values (s, a, 'Porch');
  insert into public.message_groups (id, name, owner_id) values (g, 'Crew', b), (q, 'Quiet one', b);
  insert into public.group_people (group_id, user_id, quiet, seen_at) values (g, a, false, now() - interval '2 hours'), (g, b, false, now()), (g, c, false, now()), (q, a, true, now() - interval '2 hours'), (q, b, false, now());
  insert into public.messages (sender_id, recipient_id, body, created_at, read_at) values
    (b, a, 'old one', now() - interval '3 hours', null), (b, a, repeat('x', 400), now() - interval '10 minutes', null), (b, a, 'read', now() - interval '5 minutes', now()), (a, b, 'mine', now() - interval '5 minutes', null);
  insert into public.group_messages (group_id, sender_id, body, created_at, hidden_at) values (g, b, 'hello crew', now() - interval '4 minutes', null), (g, a, 'me', now() - interval '3 minutes', null), (g, c, 'from someone I blocked', now() - interval '3 minutes', null), (q, b, 'psst', now() - interval '2 minutes', null);
  insert into public.blocks (blocker_id, blocked_id) values (a, c);
  insert into public.notifications (user_id, actor_id, kind, song_id, created_at, read_at) values (a, b, 'song_like', s, now() - interval '1 minute', null), (a, b, 'follow', null, now() - interval '2 hours', null), (a, b, 'comment', s, now() - interval '1 minute', now()), (b, a, 'follow', null, now(), null);
  perform set_config('request.uid', a::text, true);
  w := public.whats_waiting();
  assert (w ->> 'messages')::int = 3 and (w ->> 'messages')::int = public.messages_waiting(), 'messages ' || w;
  assert (w ->> 'notes')::int = 2, 'notes ' || w;
  assert w -> 'from' = '["Crew", "Bo"]', 'from ' || w;
  assert w -> 'kinds' = '["follow", "song_like"]', 'kinds ' || w;
  assert w -> 'news' = '[]', 'the first look brings no news ' || w;
  w := public.whats_waiting(t);
  assert jsonb_array_length(w -> 'news') = 3, 'news ' || w;
  assert w #>> '{news,0,kind}' = 'message' and char_length(w #>> '{news,0,body}') = 160 and w #>> '{news,0,actor,handle}' = 'wait_b', 'first ' || w;
  assert w #>> '{news,1,kind}' = 'group_message' and w #>> '{news,1,group_name}' = 'Crew', 'second ' || w;
  assert w #>> '{news,2,kind}' = 'song_like' and w #>> '{news,2,song_title}' = 'Porch' and w #>> '{news,2,actor,display_name}' = 'Bo', 'third ' || w;
  perform set_config('request.uid', '', true);
  assert public.whats_waiting(t) is null, 'signed out gets nothing';
  assert not has_function_privilege('anon', 'public.whats_waiting(timestamptz)', 'execute'), 'strangers can''t call it';
  raise notice 'ok: counts and news are right, for the caller alone';
end $$;
