-- For scripts/new-message-actions-db-test.sh: who may do what, what others see, reports, Discord. Rolled back at the end.
create function pg_temp.be(p uuid) returns void language sql as $$ select set_config('request.uid', coalesce(p::text, ''), false) $$;
create function pg_temp.no(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'wrong answer to %: %', p_sql, sqlerrm; end if; return; end;
  raise exception 'should be refused: %', p_sql;
end $$;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid(); m uuid; r uuid; g uuid := gen_random_uuid(); s uuid := gen_random_uuid(); room uuid; p uuid := gen_random_uuid(); w jsonb; t timestamptz; x text;
begin
  insert into public.profiles (id, handle, display_name) values (a, 'act_a', 'Ann'), (b, 'act_b', 'Bo'), (c, 'act_c', 'Cy'), (d, 'act_d', 'Di');
  insert into public.songs (id, owner_id, title) values (s, a, 'Porch');
  -- ---------------------------------------------------------------- two people
  perform pg_temp.be(a); set local role authenticated;
  insert into public.messages (sender_id, recipient_id, body, edited_at, deleted_at) values (a, b, 'helo', now(), now()) returning id into m;
  assert (select edited_at is null and deleted_at is null from public.messages where id = m), 'a new message starts clean';
  perform public.message_edit('dm', m, ' hello ');
  assert (select body = 'hello' and edited_at is not null from public.messages where id = m), 'edit';
  perform pg_temp.no(format('select public.message_edit(''dm'', %L, '' '')', m), 'Write something%');
  perform pg_temp.be(b);
  perform pg_temp.no(format('select public.message_edit(''dm'', %L, ''not mine'')', m), 'You can only change%');
  perform pg_temp.no(format('select public.message_delete(''dm'', %L)', m), 'You can only delete%');
  perform public.message_react('dm', m, '🔥', true); perform public.message_react('dm', m, '🔥', true); perform public.message_react('dm', m, '👍', true); perform public.message_react('dm', m, '👍', false);
  assert (select count(*) from public.message_reactions where dm_id = m) = 1, 'one emoji once';
  perform pg_temp.no(format('select public.message_react(''dm'', %L, ''<b>'', true)', m), '%message_reactions_emoji%');
  perform public.message_answer('dm', a, 'hi back', null, m);
  select id into r from public.messages where reply_to = m; assert r is not null, 'answer';
  perform public.message_answer('dm', a, null, s, m); assert (select count(*) from public.messages where reply_to = m and has_song) = 1, 'answer with a song';
  perform pg_temp.be(c);
  assert (select count(*) from public.message_reactions) = 0, 'a stranger sees no emoji';
  perform pg_temp.no(format('select public.message_react(''dm'', %L, ''🔥'', true)', m), 'That message is gone%');
  perform public.message_answer('dm', a, 'sneaky', null, m); assert (select reply_to is null from public.messages where body = 'sneaky'), 'no answer into another conversation';
  perform pg_temp.no('select count(*) from public.message_edits', 'permission denied%');
  perform pg_temp.be(a); reset role;
  insert into public.blocks values (b, a);
  perform pg_temp.no(format('select public.message_edit(''dm'', %L, ''through a block'')', m), 'You can''t change%');
  perform pg_temp.no(format('select public.message_react(''dm'', %L, ''🔥'', true)', r), 'You can''t react%');
  perform public.message_delete('dm', m);
  assert (select body = '' and deleted_at is not null and read_at is not null from public.messages where id = m) and not exists (select 1 from public.message_reactions where dm_id = m), 'the words are gone, with a block too';
  delete from public.blocks;
  raise notice 'ok: two people';

  -- ---------------------------------------------------------------- a group
  insert into public.message_groups (id, name, owner_id) values (g, 'Crew', a);
  insert into public.group_people (group_id, user_id, joined_at, seen_at) values (g, a, now() - interval '1 day', now() - interval '1 hour'), (g, b, now() - interval '1 day', now() - interval '1 hour'), (g, d, now() - interval '1 day', now() - interval '1 hour');
  m := public.group_say(g, 'first words', null);
  perform pg_temp.be(b); w := public.group_look(g); t := (w #>> '{messages,-1,created_at}')::timestamptz;
  assert w #>> '{messages,0,body}' = 'first words' and w #> '{messages,0,marks}' = '[]' and w #>> '{messages,0,edited}' = 'false', 'look ' || w;
  update public.group_messages set created_at = created_at - interval '10 minutes' where id = m;
  assert jsonb_array_length(public.group_look(g, now()) -> 'messages') = 0, 'nothing new';
  perform public.message_react('group', m, '❤️', true);
  perform pg_temp.be(a); perform public.message_edit('group', m, 'better words');
  w := public.group_look(g, now());
  assert w #>> '{messages,0,body}' = 'better words' and w #>> '{messages,0,edited}' = 'true' and w #> '{messages,0,marks,0}' = '{"e": "❤️", "n": 1, "me": false}', 'an old message comes again when it changes ' || w;
  perform pg_temp.be(b); perform public.group_report(m, 'rude');
  perform public.message_answer('group', g, 'an answer', null, m); w := public.group_look(g);
  assert w #>> '{messages,-1,reply}' = m::text, 'answer in a group ' || w;
  perform pg_temp.no(format('select public.message_delete(''group'', %L)', m), 'You can only delete%');
  perform pg_temp.be(c); perform pg_temp.no(format('select public.message_react(''group'', %L, ''❤️'', true)', m), 'You''re not in%');
  perform pg_temp.be(a); r := public.group_say(g, 'oops', null);
  perform pg_temp.be(d); assert public.messages_waiting() = 3, 'waiting ' || public.messages_waiting();
  perform pg_temp.be(a); perform public.message_delete('group', r); perform public.message_delete('group', m);
  perform pg_temp.be(d); assert public.messages_waiting() = 1, 'a deleted one no longer waits ' || public.messages_waiting();
  w := public.group_look(g);
  assert w #>> '{messages,0,deleted}' = 'true' and w #>> '{messages,0,what}' = 'say' and w::text not like '%better words%' and w::text not like '%oops%', 'gone for everyone ' || w;
  update public.group_messages set created_at = now() + interval '1 second' where id = r; w := public.group_list();
  assert w #>> '{0,last,deleted}' = 'true' and w #>> '{0,last,body}' = '', 'list ' || w;
  x := (select y ->> 'preview' from json_array_elements(public.admin_mod_data('all')) y where y ->> 'target_id' = m::text);
  assert x = 'better words [deleted] [before an edit: first words]', 'moderators still see it: ' || x;
  update public.message_edits set created_at = now() - interval '40 days'; update public.group_messages set deleted_at = now() - interval '40 days' where what = 'gone';
  perform public.message_tidy();
  assert exists (select 1 from public.group_messages where id = m) and not exists (select 1 from public.group_messages where id = r) and (select count(*) from public.message_edits) = 1, 'after 30 days only the reported one is left';
  raise notice 'ok: a group, its reports and what waits';

  -- ---------------------------------------------------------------- a room, linked to Discord
  select id into room from public.chat_rooms where slug = 'general';
  update public.chat_rooms set discord_channel_id = '1000000000000000555', linked_at = now() - interval '1 hour' where id = room;
  perform pg_temp.be(a); set local role authenticated;
  insert into public.chat_messages (room_id, author_id, body) values (room, a, 'in the room') returning id into m;
  perform public.message_edit('room', m, 'in this room');
  perform pg_temp.be(b); perform public.message_react('room', m, '😂', true);
  perform pg_temp.no(format('select public.message_edit(''room'', %L, ''x'')', m), 'You can only change%');
  perform pg_temp.be(null); reset role; set local role anon;
  assert (select count(*) from public.message_reactions where chat_message_id = m) = 1, 'a room is public, and so are its emoji';
  reset role;
  assert chat_private.pending_edits(room) = '[]', 'not on Discord yet: the message goes out with the new words';
  update public.chat_messages set relayed_at = now(), discord_message_id = '2000000000000000001', relay_edited_at = edited_at where id = m;
  assert chat_private.pending_edits(room) = '[]', 'Discord has these words';
  perform pg_temp.be(a); perform public.message_edit('room', m, 'third try'); w := chat_private.pending_edits(room);
  assert w #>> '{0,body}' = 'third try' and w #>> '{0,discord_message_id}' = '2000000000000000001', 'the edit waits for Discord ' || w;
  update public.chat_messages set relay_edited_at = (w #>> '{0,edited_at}')::timestamptz where id = m;
  assert chat_private.pending_edits(room) = '[]', 'sent once';
  perform pg_temp.be(b); perform public.chat_report(m, 'spam');
  perform pg_temp.be(a); perform public.message_delete('room', m);
  perform pg_temp.be(b); perform pg_temp.no(format('select public.message_react(''room'', %L, ''😂'', true)', m), 'That message is gone%');
  x := (select y ->> 'preview' from json_array_elements(public.admin_mod_data('all')) y where y ->> 'target_id' = m::text);
  assert x = 'third try [deleted] [before an edit: in this room] [before an edit: in the room]', 'moderators, room: ' || x;
  raise notice 'ok: a room and its Discord copy';

  -- ---------------------------------------------------------------- a party
  insert into public.parties (id, host_id, title, starts_at, ends_at) values (p, a, 'First listen', now() - interval '5 minutes', now() + interval '30 minutes');
  perform public.party_say(p, 'love ths'); select key into m from public.party_messages where party_id = p;
  perform public.message_edit('party', m, 'love this'); perform pg_temp.be(c); perform public.message_react('party', m, '🎧', true);
  perform public.message_answer('party', p, 'same', null, m);
  w := public.party_look(p, 999999);
  assert w #>> '{chat,0,body}' = 'love this' and w #>> '{chat,0,edited}' = 'true' and w #>> '{chat,0,marks,0,me}' = 'true', 'party ' || w;
  w := public.party_look(p, 0); assert w #>> '{chat,1,reply}' = m::text, 'party answer ' || w;
  perform pg_temp.no(format('select public.message_edit(''party'', %L, %L)', m, repeat('x', 281)), 'That is too long%');
  perform public.together_report('party_message', m, 'rude');
  x := (select y ->> 'preview' from json_array_elements(public.admin_mod_data('all')) y where y ->> 'target_id' = m::text);
  assert x = 'love this [before an edit: love ths]', 'moderators, party: ' || x;
  perform pg_temp.be(b); perform public.message_delete('party', m);
  raise notice 'ok: a party';
  perform pg_temp.be(null); perform pg_temp.no(format('select public.message_react(''party'', %L, ''🎧'', true)', m), 'Sign in%');
  assert not has_function_privilege('anon', 'public.message_edit(text, uuid, text)', 'execute') and not has_function_privilege('authenticated', 'public.message_story(text, uuid)', 'execute') and not has_table_privilege('authenticated', 'public.message_reactions', 'insert'), 'closed doors';
  raise notice 'ok: signed out can do nothing';
end $$;
