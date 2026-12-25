-- ONUS chat, instant both ways (Dec 25 2026). Additive; replaces three bridge functions with the same names,
-- arguments and answers, so the worker that is live before the deploy keeps working.
--
--   chat_messages.relay_claimed_at   an ONUS message is handed to one sender at a time, so two rounds running
--                                    together (the instant one and the 5-minute one) never post it twice
--   chat_bridge_pending              claims what it returns for 60 seconds
--   chat_bridge_mark_relayed         kind 'release' gives a message back unsent (Discord asked for a pause)
--   chat_bridge_ingest               'window_before' (a time): a round never marks a message deleted that
--                                    arrived after the round read Discord
--   chat_bridge_remove               one Discord message was deleted: hide it now, however old it is
--   chat_messages_gone               tells open chat screens that a message is gone. Realtime does not report
--                                    it by itself, because the row stops being visible to readers

alter table public.chat_messages add column if not exists relay_claimed_at timestamptz;

create or replace function public.chat_bridge_pending(p_room text, p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_room public.chat_rooms%rowtype; v_hook jsonb; v_msgs jsonb; v_dels jsonb; v_ids uuid[];
begin
  perform chat_private.bridge_check('pending', p_room, '', p_ticket);
  select * into v_room from public.chat_rooms where slug = p_room and enabled;
  if not found or v_room.discord_channel_id is null then return jsonb_build_object('linked', false); end if;
  select jsonb_build_object('id', w.webhook_id, 'token', w.webhook_token) into v_hook
  from chat_private.room_webhooks w where w.room_id = v_room.id;
  with mine as (
    select m.id from public.chat_messages m
    where m.room_id = v_room.id and m.source = 'onus' and m.relayed_at is null and m.deleted_at is null
      and not m.hidden_by_mod and m.relay_attempts < 3
      and (m.relay_claimed_at is null or m.relay_claimed_at < now() - interval '60 seconds')
      and m.created_at >= v_room.linked_at and m.created_at > now() - interval '1 day'
    order by m.created_at limit 10
    for update of m skip locked
  ), taken as (
    update public.chat_messages c set relay_claimed_at = now() from mine where c.id = mine.id returning c.id
  )
  select coalesce(array_agg(id), '{}') into v_ids from taken;
  select coalesce(jsonb_agg(x order by x->>'created_at'), '[]'::jsonb) into v_msgs from (
    select jsonb_build_object('id', m.id, 'body', m.body, 'created_at', m.created_at,
                              'display_name', p.display_name, 'handle', p.handle, 'avatar_url', p.avatar_url,
                              'reply', case when r.id is null or r.deleted_at is not null or r.hidden_by_mod then null
                                       else jsonb_build_object(
                                         'discord_message_id', r.discord_message_id,
                                         'author_name', coalesce(r.discord_author_name, nullif(btrim(rp.display_name), ''), rp.handle, 'ONUS member'),
                                         'body', left(r.body, 200)) end) as x
    from public.chat_messages m
    join public.profiles p on p.id = m.author_id
    left join public.chat_messages r on r.id = m.reply_to and r.room_id = m.room_id
    left join public.profiles rp on rp.id = r.author_id
    where m.id = any (v_ids)
  ) q;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'discord_message_id', m.discord_message_id)), '[]'::jsonb) into v_dels
  from (select id, discord_message_id from public.chat_messages
        where room_id = v_room.id and source = 'onus' and discord_message_id is not null and relay_deleted_at is null
          and (deleted_at is not null or hidden_by_mod)
        limit 10) m;
  return jsonb_build_object('linked', true, 'channel_id', v_room.discord_channel_id, 'webhook', v_hook,
                            'messages', v_msgs, 'deletes', v_dels);
end $$;

create or replace function public.chat_bridge_mark_relayed(p_room text, p_results text, p_ticket text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_room uuid; v_r jsonb; v_n int; v_total int := 0; v_id uuid;
begin
  perform chat_private.bridge_check('mark', p_room, p_results, p_ticket);
  select id into v_room from public.chat_rooms where slug = p_room;
  if not found then raise exception 'That room was not found'; end if;
  for v_r in select * from jsonb_array_elements(coalesce(p_results::jsonb, '[]'::jsonb)) loop
    begin
      v_id := (v_r->>'id')::uuid;
    exception when others then
      continue;
    end;
    if v_r->>'kind' = 'release' then
      update public.chat_messages set relay_claimed_at = null
      where id = v_id and room_id = v_room and source = 'onus' and relayed_at is null;
    elsif v_r->>'kind' = 'delete' then
      update public.chat_messages set relay_deleted_at = now()
      where id = v_id and room_id = v_room and source = 'onus' and relay_deleted_at is null and coalesce((v_r->>'ok')::boolean, false);
    elsif coalesce((v_r->>'ok')::boolean, false) and coalesce(v_r->>'discord_message_id', '') ~ '^[0-9]{15,22}$' then
      update public.chat_messages set relayed_at = now(), discord_message_id = v_r->>'discord_message_id'
      where id = v_id and room_id = v_room and source = 'onus' and relayed_at is null
        and not exists (select 1 from public.chat_messages o where o.discord_message_id = v_r->>'discord_message_id');
    else
      update public.chat_messages
      set relay_attempts = relay_attempts + 1, relay_claimed_at = null,
          relayed_at = case when relay_attempts + 1 >= 3 then now() else null end
      where id = v_id and room_id = v_room and source = 'onus' and relayed_at is null;
    end if;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end loop;
  return v_total;
end $$;

create or replace function public.chat_bridge_ingest(p_room text, p_payload text, p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.chat_rooms%rowtype; v_doc jsonb; v_m jsonb; v_body text; v_name text; v_avatar text; v_at timestamptz;
  v_edit timestamptz; v_reply uuid; v_ins int := 0; v_upd int := 0; v_del int := 0; v_n int; v_from text; v_before timestamptz;
begin
  perform chat_private.bridge_check('ingest', p_room, p_payload, p_ticket);
  select * into v_room from public.chat_rooms where slug = p_room and enabled;
  if not found or v_room.discord_channel_id is null then raise exception 'That room is not linked to Discord'; end if;
  v_doc := p_payload::jsonb;
  for v_m in select * from jsonb_array_elements(coalesce(v_doc->'messages', '[]'::jsonb)) loop
    continue when coalesce(v_m->>'id', '') !~ '^[0-9]{15,22}$';
    v_body := left(btrim(coalesce(v_m->>'body', ''), E' \t\r\n'), 2000);
    continue when char_length(v_body) = 0;
    v_name := left(btrim(coalesce(nullif(v_m->>'author_name', ''), 'Discord user')), 80);
    v_avatar := v_m->>'avatar_url';
    if v_avatar is null or v_avatar !~ '^https://cdn\.discordapp\.com/[A-Za-z0-9_./?=-]{1,200}$' then v_avatar := null; end if;
    v_at := least(coalesce((v_m->>'created_at')::timestamptz, now()), now());
    v_edit := (v_m->>'edited_at')::timestamptz;
    v_reply := null;
    if coalesce(v_m->>'reply_to_id', '') ~ '^[0-9]{15,22}$' then
      select id into v_reply from public.chat_messages where discord_message_id = v_m->>'reply_to_id' and room_id = v_room.id;
    end if;
    insert into public.chat_messages (room_id, source, author_id, discord_message_id, discord_author_name,
                                      discord_author_avatar_url, body, reply_to, created_at, edited_at)
    values (v_room.id, 'discord', null, v_m->>'id', v_name, v_avatar, v_body, v_reply, v_at, v_edit)
    on conflict (discord_message_id) do nothing;
    get diagnostics v_n = row_count;
    if v_n = 1 then
      v_ins := v_ins + 1;
    else
      update public.chat_messages
      set edited_at = case when body is distinct from v_body then coalesce(v_edit, now()) else edited_at end,
          body = v_body, discord_author_name = v_name, discord_author_avatar_url = v_avatar
      where discord_message_id = v_m->>'id' and source = 'discord' and room_id = v_room.id and deleted_at is null
        and (body is distinct from v_body or discord_author_name is distinct from v_name
             or discord_author_avatar_url is distinct from v_avatar);
      get diagnostics v_n = row_count;
      v_upd := v_upd + v_n;
    end if;
  end loop;
  v_from := v_doc->>'window_from';
  v_before := (v_doc->>'window_before')::timestamptz;
  if v_from ~ '^[0-9]{1,22}$' then
    update public.chat_messages
    set deleted_at = now()
    where room_id = v_room.id and source = 'discord' and deleted_at is null
      and discord_message_id::numeric >= v_from::numeric
      and (v_before is null or created_at < v_before)
      and not (discord_message_id = any (array(select jsonb_array_elements_text(coalesce(v_doc->'seen', '[]'::jsonb)))));
    get diagnostics v_del = row_count;
  end if;
  return jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'deleted', v_del);
end $$;

create or replace function public.chat_bridge_remove(p_room text, p_payload text, p_ticket text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  perform chat_private.bridge_check('remove', p_room, p_payload, p_ticket);
  update public.chat_messages m set deleted_at = now()
  from public.chat_rooms r
  where r.slug = p_room and r.enabled and m.room_id = r.id and m.source = 'discord' and m.deleted_at is null
    and m.discord_message_id = any (array(select jsonb_array_elements_text(coalesce(p_payload::jsonb->'ids', '[]'::jsonb)) limit 200));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.chat_bridge_remove(text, text, text) from public;
grant execute on function public.chat_bridge_remove(text, text, text) to anon, authenticated;

create or replace function public.chat_messages_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- the note only says "look again": no id, no text
  begin
    perform realtime.send('{}'::jsonb, 'gone', 'chat-room-' || new.room_id::text, false);
  exception when others then
    null; -- a screen that misses it catches up within seconds; removing the message must never fail
  end;
  return null;
end $$;
revoke all on function public.chat_messages_gone() from public, anon, authenticated;
drop trigger if exists chat_messages_gone on public.chat_messages;
create trigger chat_messages_gone after update of deleted_at, hidden_by_mod on public.chat_messages
for each row when ((old.deleted_at is null and new.deleted_at is not null) or (not old.hidden_by_mod and new.hidden_by_mod))
execute function public.chat_messages_gone();
