-- Puts back what 20261230230000_onus_message_actions.sql changed. First put the website and the apps back to a version
-- without message actions. Can run twice.
-- What it takes away for good: emoji on messages, which message an answer belonged to, and private messages that their
-- writer deleted (their words were gone already). A deleted group message shows as taken away.
do $do$
declare r record; v_def text;
begin
  perform set_config('check_function_bodies', 'off', true);
  for r in select * from (values
    ('admin_mod_data', $a$(select gm.sender_id from public.group_messages gm where gm.id = g.target_id)$a$, $a$(select gm.sender_id from public.group_messages gm where gm.id = g.target_id) when g.target_type = 'party_message' then (select pm.user_id from public.party_messages pm where pm.key = g.target_id)$a$),
    ('admin_mod_data', $a$(select left(m.body, 140) from public.chat_messages m where m.id = g.target_id)$a$, $a$public.message_story('room', g.target_id)$a$),
    ('admin_mod_data', $a$(select left(coalesce(nullif(gm.body, ''), 'A song'), 1300) from public.group_messages gm where gm.id = g.target_id)$a$, $a$public.message_story('group', g.target_id) when g.target_type = 'party_message' then public.message_story('party', g.target_id)$a$),
    ('chat_bridge_mark_relayed', $a$set relayed_at = now(), discord_message_id = v_r->>'discord_message_id'$a$, $a$set relayed_at = now(), relay_edited_at = (v_r->>'edited_at')::timestamptz, discord_message_id = v_r->>'discord_message_id'$a$),
    ('chat_bridge_mark_relayed', $a$if v_r->>'kind' = 'release' then$a$, $a$if v_r->>'kind' = 'edit' then
      update public.chat_messages set relay_edited_at = (v_r->>'edited_at')::timestamptz where id = v_id and room_id = v_room and source = 'onus';
    elsif v_r->>'kind' = 'release' then$a$),
    ('chat_bridge_pending', $a$'messages', v_msgs, 'deletes', v_dels)$a$, $a$'messages', v_msgs, 'deletes', v_dels, 'edits', chat_private.pending_edits(v_room.id))$a$),
    ('chat_bridge_pending', $a$'body', m.body, 'created_at', m.created_at,$a$, $a$'body', m.body, 'created_at', m.created_at, 'edited_at', m.edited_at,$a$),
    ('party_look', $a$'body', m.body, 'at', m.created_at,$a$, $a$'body', m.body, 'edited', m.edited_at is not null, 'reply', m.reply_to, 'marks', public.message_marks('party', m.key, v_uid, public.blocked_with(v_uid)), 'at', m.created_at,$a$),
    ('party_look', $a$and y.id > coalesce(p_after, 0) and y.hidden_at$a$, $a$and (y.id > coalesce(p_after, 0) or y.touched_at > now() - interval '60 seconds') and y.hidden_at$a$),
    ('group_report', $a$m.id = p_message and m.what = 'say'$a$, $a$m.id = p_message and m.what in ('say', 'gone')$a$),
    ('group_say', $a$m.sender_id = v_uid and m.what = 'say' and$a$, $a$m.sender_id = v_uid and m.what in ('say', 'gone') and$a$),
    ('group_list', $a$jsonb_build_object('what', l.what, 'body', left(l.body, 160), 'has_song', l.has_song,$a$, $a$jsonb_build_object('what', case when l.what = 'gone' then 'say' else l.what end, 'deleted', l.what = 'gone', 'body', case when l.what = 'gone' or l.hidden_at is not null then '' else left(l.body, 160) end, 'has_song', l.has_song and l.what <> 'gone',$a$),
    ('group_look', $a$'has_song', l.has_song and l.hidden_at is null, 'song', case when l.song_id is not null and l.hidden_at is null then$a$, $a$'has_song', l.has_song and l.hidden_at is null and l.what <> 'gone', 'song', case when l.song_id is not null and l.hidden_at is null and l.what <> 'gone' then$a$),
    ('group_look', $a$'body', case when l.hidden_at is null then l.body$a$, $a$'body', case when l.hidden_at is null and l.what <> 'gone' then l.body$a$),
    ('group_look', $a$'what', l.what, 'sender'$a$, $a$'what', case when l.what = 'gone' then 'say' else l.what end, 'deleted', l.what = 'gone', 'edited', l.edited_at is not null and l.what = 'say', 'reply', l.reply_to, 'marks', public.message_marks('group', l.id, v_uid, v_no), 'sender'$a$),
    ('group_look', $a$and (p_after is null or m.created_at > p_after - interval '5 seconds')$a$, $a$and (p_after is null or m.created_at > p_after - interval '5 seconds' or m.touched_at > p_after - interval '5 seconds')$a$)) x(f, old, new)
  loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.f;
    if position(r.new in v_def) = 0 then continue; end if;
    execute replace(v_def, r.new, r.old);
  end loop;
end $do$;
drop function if exists chat_private.pending_edits(uuid);
drop function if exists public.message_answer(text, uuid, text, uuid, uuid);
drop function if exists public.message_react(text, uuid, text, boolean);
drop function if exists public.message_delete(text, uuid);
drop function if exists public.message_edit(text, uuid, text);
drop function if exists public.message_marks(text, uuid, uuid, uuid[]);
drop function if exists public.message_story(text, uuid);
drop function if exists public.message_tidy();
drop trigger if exists messages_actions_guard on public.messages;
drop function if exists public.messages_actions_guard();
drop table if exists public.message_reactions;
drop table if exists public.message_edits;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'messages' and column_name = 'deleted_at') then
    delete from public.messages where deleted_at is not null;
    update public.group_messages set what = 'say', hidden_at = coalesce(hidden_at, now()) where what = 'gone';
  end if;
end $$;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages drop column if exists reply_to, drop column if exists edited_at, drop column if exists deleted_at;
alter table public.messages add constraint messages_body_check check (char_length(body) <= 2000 and (has_song or char_length(body) >= 1));
alter table public.group_messages drop constraint if exists group_messages_what_check;
alter table public.group_messages add constraint group_messages_what_check check (what in ('say', 'in', 'out', 'name'));
alter table public.group_messages drop column if exists reply_to, drop column if exists edited_at, drop column if exists deleted_at, drop column if exists touched_at;
alter table public.party_messages drop column if exists reply_to, drop column if exists edited_at, drop column if exists touched_at;
drop index if exists public.chat_messages_edits_idx;
alter table public.chat_messages drop column if exists touched_at, drop column if exists relay_edited_at;
