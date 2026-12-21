-- Chat bridge: replies made on ONUS carry who they answer, so Discord can show a "Replying to" line.
-- chat_bridge_pending adds 'reply' to each waiting message: {discord_message_id, author_name, body} of the
-- message it answers, or null. Additive: an older site ignores the new key.
-- Rollback: re-run chat_bridge_pending from 20261221090000_onus_chat_bridge.sql.
create or replace function public.chat_bridge_pending(p_room text, p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_room public.chat_rooms%rowtype; v_hook jsonb; v_msgs jsonb; v_dels jsonb;
begin
  perform chat_private.bridge_check('pending', p_room, '', p_ticket);
  select * into v_room from public.chat_rooms where slug = p_room and enabled;
  if not found or v_room.discord_channel_id is null then return jsonb_build_object('linked', false); end if;
  select jsonb_build_object('id', w.webhook_id, 'token', w.webhook_token) into v_hook
  from chat_private.room_webhooks w where w.room_id = v_room.id;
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
    where m.room_id = v_room.id and m.source = 'onus' and m.relayed_at is null and m.deleted_at is null
      and not m.hidden_by_mod and m.relay_attempts < 3
      and m.created_at >= v_room.linked_at and m.created_at > now() - interval '1 day'
    order by m.created_at limit 10
  ) q;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'discord_message_id', m.discord_message_id)), '[]'::jsonb) into v_dels
  from (select id, discord_message_id from public.chat_messages
        where room_id = v_room.id and source = 'onus' and discord_message_id is not null and relay_deleted_at is null
          and (deleted_at is not null or hidden_by_mod)
        limit 10) m;
  return jsonb_build_object('linked', true, 'channel_id', v_room.discord_channel_id, 'webhook', v_hook,
                            'messages', v_msgs, 'deletes', v_dels);
end $$;
