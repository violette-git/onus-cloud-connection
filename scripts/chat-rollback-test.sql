-- Rolled-back test for 20261221090000_onus_chat_bridge.sql (never commits).
-- Run as one script: begin; <migration>; <this file>. The DO block always ends with
-- raise exception 'RESULT:...', so the whole transaction (migration included) rolls back.
-- It sets a throwaway upload secret inside the transaction to sign test tickets.
do $$
declare
  log text := '';
  v_secret text := repeat('t', 40);
  v_user uuid; v_other uuid; v_room uuid; v_msg uuid; v_n int; v_j jsonb; v_exp bigint; v_payload text; v_ok boolean;
  v_ids uuid[];
begin
  update radio_private.settings set value = v_secret where key = 'upload_secret';
  if not found then insert into radio_private.settings (key, value) values ('upload_secret', v_secret); end if;
  v_exp := extract(epoch from now())::bigint + 120;
  select id into v_user from public.profiles order by created_at limit 1;
  select id into v_other from public.profiles where id <> v_user order by created_at limit 1;
  select count(*) into v_n from public.chat_rooms;
  log := log || format('rooms=%s; ', v_n);
  select id into v_room from public.chat_rooms where slug = 'general';

  -- 1. a signed-in user writes as themselves; rate limit at 10 a minute
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.chat_messages (room_id, body) values (v_room, '  hello from a test  ') returning id into v_msg;
  select body = 'hello from a test' and source = 'onus' and author_id = v_user into v_ok from public.chat_messages where id = v_msg;
  log := log || format('insert own ok=%s; ', v_ok);
  begin
    insert into public.chat_messages (room_id, body, author_id) values (v_room, 'as someone else', v_other);
    log := log || 'FAIL wrote as another user; ';
  exception when others then log := log || 'ok cannot write as another; '; end;
  begin
    insert into public.chat_messages (room_id, body, source) values (v_room, 'fake discord', 'discord');
    log := log || 'FAIL wrote discord row; ';
  exception when others then log := log || 'ok cannot write discord rows; '; end;
  begin
    update public.chat_messages set body = 'changed' where id = v_msg;
    get diagnostics v_n = row_count;
    log := log || format('FAIL direct update rows=%s; ', v_n);
  exception when others then log := log || 'ok no direct update; '; end;
  for i in 2..10 loop insert into public.chat_messages (room_id, body) values (v_room, 'msg ' || i); end loop;
  begin
    insert into public.chat_messages (room_id, body) values (v_room, 'eleventh');
    log := log || 'FAIL no rate limit; ';
  exception when others then log := log || 'ok rate limit at 10; '; end;
  -- 2. the secret webhook table is out of reach for clients
  begin
    perform 1 from chat_private.room_webhooks;
    log := log || 'FAIL client read webhooks; ';
  exception when insufficient_privilege then log := log || 'ok webhooks hidden from authenticated; '; end;
  -- 3. delete own, and a non-admin cannot link a room
  perform public.chat_message_delete(v_msg);
  select count(*) into v_n from public.chat_messages where id = v_msg;
  log := log || format('deleted hidden from reads=%s; ', v_n = 0);
  begin
    perform public.chat_room_link(v_room, '112233445566778899');
    log := log || format('link as user admin=%s; ', public.radio_is_admin());
  exception when others then log := log || 'ok non-admin cannot link; '; end;
  begin
    perform public.chat_bridge_begin('general', '1234567890.' || repeat('0', 64));
    log := log || 'FAIL bad ticket accepted; ';
  exception when others then log := log || 'ok bad ticket refused; '; end;
  reset role;
  set local role anon;
  begin
    perform 1 from chat_private.room_webhooks;
    log := log || 'FAIL anon read webhooks; ';
  exception when insufficient_privilege then log := log || 'ok webhooks hidden from anon; '; end;
  select count(*) into v_n from public.chat_messages where room_id = v_room;
  log := log || format('anon reads=%s; ', v_n);
  reset role;
  perform set_config('request.jwt.claims', '', true);

  -- 4. link the room (as the migration owner), then the bridge
  update public.chat_rooms set discord_channel_id = '900000000000000001', linked_at = now() - interval '1 minute' where id = v_room;
  v_j := public.chat_bridge_begin('general', v_exp || '.' || encode(extensions.hmac(format('cb1|begin|general|%s|', v_exp), v_secret, 'sha256'), 'hex'));
  log := log || format('begin linked=%s busy=%s ch=%s; ', v_j->>'linked', v_j->>'busy', v_j->>'channel_id');
  v_j := public.chat_bridge_begin('general', v_exp || '.' || encode(extensions.hmac(format('cb1|begin|general|%s|', v_exp), v_secret, 'sha256'), 'hex'));
  log := log || format('begin again busy=%s; ', v_j->>'busy');
  v_payload := '{"window_from":"900000000000000100","seen":["900000000000000100","900000000000000101"],"messages":['
    || '{"id":"900000000000000100","author_name":"Demo Discord","avatar_url":"https://cdn.discordapp.com/embed/avatars/1.png","body":"hi from discord","created_at":"2026-12-21T08:00:00Z"},'
    || '{"id":"900000000000000101","author_name":"Demo Two","avatar_url":"https://evil.example/x.png","body":"second","created_at":"2026-12-21T08:01:00Z","reply_to_id":"900000000000000100"}]}';
  v_j := public.chat_bridge_ingest('general', v_payload, v_exp || '.' || encode(extensions.hmac(format('cb1|ingest|general|%s|%s', v_exp, v_payload), v_secret, 'sha256'), 'hex'));
  log := log || format('ingest1=%s; ', v_j);
  v_j := public.chat_bridge_ingest('general', v_payload, v_exp || '.' || encode(extensions.hmac(format('cb1|ingest|general|%s|%s', v_exp, v_payload), v_secret, 'sha256'), 'hex'));
  log := log || format('ingest2=%s; ', v_j);
  select count(*) into v_n from public.chat_messages where discord_message_id in ('900000000000000100', '900000000000000101');
  log := log || format('discord rows=%s; ', v_n);
  select (discord_author_avatar_url is null) and reply_to is not null into v_ok from public.chat_messages where discord_message_id = '900000000000000101';
  log := log || format('bad avatar dropped and reply linked=%s; ', v_ok);
  begin
    perform public.chat_bridge_ingest('general', v_payload || ' ', v_exp || '.' || encode(extensions.hmac(format('cb1|ingest|general|%s|%s', v_exp, v_payload), v_secret, 'sha256'), 'hex'));
    log := log || 'FAIL tampered payload accepted; ';
  exception when others then log := log || 'ok tampered payload refused; '; end;
  -- edit one, delete the other
  v_payload := '{"window_from":"900000000000000100","seen":["900000000000000100"],"messages":['
    || '{"id":"900000000000000100","author_name":"Demo Discord","avatar_url":null,"body":"hi from discord (edited)","created_at":"2026-12-21T08:00:00Z","edited_at":"2026-12-21T08:05:00Z"}]}';
  v_j := public.chat_bridge_ingest('general', v_payload, v_exp || '.' || encode(extensions.hmac(format('cb1|ingest|general|%s|%s', v_exp, v_payload), v_secret, 'sha256'), 'hex'));
  log := log || format('ingest3=%s; ', v_j);

  -- 5. pending: ONUS messages written after linking; relayed ones drop out
  update public.chat_messages set created_at = now() where room_id = v_room and source = 'onus';
  v_j := public.chat_bridge_pending('general', v_exp || '.' || encode(extensions.hmac(format('cb1|pending|general|%s|', v_exp), v_secret, 'sha256'), 'hex'));
  log := log || format('pending=%s deletes=%s webhook=%s; ', jsonb_array_length(v_j->'messages'), jsonb_array_length(v_j->'deletes'), v_j->'webhook');
  select array_agg((x->>'id')::uuid) into v_ids from jsonb_array_elements(v_j->'messages') x;
  v_payload := (select jsonb_agg(jsonb_build_object('id', id, 'kind', 'post', 'ok', true, 'discord_message_id', (900000000000000200 + n)::text))::text
                from unnest(v_ids) with ordinality as t(id, n));
  v_n := public.chat_bridge_mark_relayed('general', v_payload, v_exp || '.' || encode(extensions.hmac(format('cb1|mark|general|%s|%s', v_exp, v_payload), v_secret, 'sha256'), 'hex'));
  log := log || format('marked=%s; ', v_n);
  v_j := public.chat_bridge_pending('general', v_exp || '.' || encode(extensions.hmac(format('cb1|pending|general|%s|', v_exp), v_secret, 'sha256'), 'hex'));
  log := log || format('pending after relay=%s; ', jsonb_array_length(v_j->'messages'));
  -- a relayed message coming back from Discord is not copied in again (source guard)
  v_payload := '{"window_from":null,"seen":[],"messages":[{"id":"900000000000000201","author_name":"echo","body":"echo"}]}';
  v_j := public.chat_bridge_ingest('general', v_payload, v_exp || '.' || encode(extensions.hmac(format('cb1|ingest|general|%s|%s', v_exp, v_payload), v_secret, 'sha256'), 'hex'));
  select count(*) into v_n from public.chat_messages where discord_message_id = '900000000000000201';
  log := log || format('echo ingest=%s rows=%s; ', v_j, v_n);
  -- deleting a relayed message queues a Discord removal
  update public.chat_messages set deleted_at = now() where id = v_ids[1];
  v_j := public.chat_bridge_pending('general', v_exp || '.' || encode(extensions.hmac(format('cb1|pending|general|%s|', v_exp), v_secret, 'sha256'), 'hex'));
  log := log || format('deletes queued=%s; ', jsonb_array_length(v_j->'deletes'));
  -- webhook store and clear
  perform public.chat_bridge_set_webhook('general', '900000000000000300', 'abcdefghijklmnopqrstuvwxyz_-0123456789',
    v_exp || '.' || encode(extensions.hmac(format('cb1|webhook|general|%s|%s|%s', v_exp, '900000000000000300', 'abcdefghijklmnopqrstuvwxyz_-0123456789'), v_secret, 'sha256'), 'hex'));
  select count(*) into v_n from chat_private.room_webhooks where room_id = v_room;
  log := log || format('webhook stored=%s; ', v_n);
  -- 6. reports: three reporters hide a message
  select id into v_msg from public.chat_messages where discord_message_id = '900000000000000100';
  for v_user in select id from public.profiles order by created_at limit 3 loop
    perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
    v_j := public.chat_report(v_msg, 'test report');
  end loop;
  log := log || format('hidden after 3 reports=%s; ', v_j->>'hidden');
  raise exception 'RESULT:%', log;
end $$;
