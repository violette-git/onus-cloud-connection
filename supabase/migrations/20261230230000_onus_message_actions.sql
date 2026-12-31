-- Edit, delete, emoji and "reply to this one" for every kind of ONUS message (Dec 30 2026).
--
-- Four kinds, one set of functions: dm = messages (two people), group = group_messages, room = chat_messages (chat rooms),
-- party = party_messages (by their key).
--   message_edit     the writer changes their own words. The message says it was edited.
--   message_delete   the writer takes their own message away. Between two people the words are really gone. In a group they
--                    are kept out of sight for moderators (30 days, longer only while there is a report). In a room and at a
--                    party it works as it did: an admin, or the host of the party, can take one off too.
--   message_react    an emoji on or off
--   message_answer   a message that answers one other message (rooms insert reply_to themselves, as before)
-- Whoever has a block with the writer can't react, and an edit doesn't reach someone who blocked you.
-- message_edits keeps what a group, room or party message said before an edit, so a report still shows it to moderators.
-- Rooms linked to Discord: an edit goes to the copy on Discord too. Emoji stay on ONUS.
-- Two checks are swapped for wider ones, the rest is additive. Safe to run twice. Needs 20261228220000.
-- Undo: supabase/tests/message_actions_undo.sql

-- ================================================================ columns
alter table public.messages
  add column if not exists reply_to uuid references public.messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;
alter table public.group_messages
  add column if not exists reply_to uuid references public.group_messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists touched_at timestamptz;
alter table public.party_messages
  add column if not exists reply_to uuid references public.party_messages(key) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists touched_at timestamptz;
alter table public.chat_messages
  add column if not exists touched_at timestamptz,
  add column if not exists relay_edited_at timestamptz;
comment on column public.group_messages.touched_at is 'The last edit, delete or emoji, so a look brings the message again.';
comment on column public.chat_messages.relay_edited_at is 'The edited_at of the words Discord has.';
create index if not exists messages_reply_idx on public.messages (reply_to) where reply_to is not null;
create index if not exists group_messages_reply_idx on public.group_messages (reply_to) where reply_to is not null;
create index if not exists group_messages_touched_idx on public.group_messages (group_id, touched_at) where touched_at is not null;
create index if not exists party_messages_reply_idx on public.party_messages (reply_to) where reply_to is not null;
create index if not exists chat_messages_edits_idx on public.chat_messages (room_id, edited_at) where source = 'onus' and edited_at is not null;

-- A deleted message between two people has no words left. A deleted group message is of the kind 'gone', which nothing counts
-- as unread or sends an alert for.
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check check (char_length(body) <= 2000 and (has_song or deleted_at is not null or char_length(body) >= 1));
alter table public.group_messages drop constraint if exists group_messages_what_check;
alter table public.group_messages add constraint group_messages_what_check check (what in ('say', 'in', 'out', 'name', 'gone'));

-- Nobody sends a message that is edited or deleted already, and an answer stays in its own conversation.
create or replace function public.messages_actions_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.edited_at := null; new.deleted_at := null;
  if new.reply_to is not null and not exists (select 1 from public.messages m where m.id = new.reply_to
      and ((m.sender_id = new.sender_id and m.recipient_id = new.recipient_id) or (m.sender_id = new.recipient_id and m.recipient_id = new.sender_id))) then
    new.reply_to := null;
  end if;
  return new;
end $$;
revoke all on function public.messages_actions_guard() from public, anon, authenticated;
create or replace trigger messages_actions_guard before insert on public.messages for each row execute function public.messages_actions_guard();

-- ================================================================ emoji
create table if not exists public.message_reactions (
  id bigint generated always as identity primary key,
  dm_id uuid references public.messages(id) on delete cascade,
  group_message_id uuid references public.group_messages(id) on delete cascade,
  chat_message_id uuid references public.chat_messages(id) on delete cascade,
  party_key uuid references public.party_messages(key) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  constraint message_reactions_one check (num_nonnulls(dm_id, group_message_id, chat_message_id, party_key) = 1),
  -- The same list as src/lib/features/messageActions.ts
  constraint message_reactions_emoji check (emoji in ('❤️','👍','😂','🔥','😮','😢','🙏','👏','🎉','💯','🤯','👀','😍','😎','🤔','😅','😭','😡','👎','💀','🎧','🎤','🎵','🎹','🥁','🎸','💪','🤝','✨','🚀'))
);
create unique index if not exists message_reactions_dm on public.message_reactions (dm_id, user_id, emoji) where dm_id is not null;
create unique index if not exists message_reactions_group on public.message_reactions (group_message_id, user_id, emoji) where group_message_id is not null;
create unique index if not exists message_reactions_chat on public.message_reactions (chat_message_id, user_id, emoji) where chat_message_id is not null;
create unique index if not exists message_reactions_party on public.message_reactions (party_key, user_id, emoji) where party_key is not null;
create index if not exists message_reactions_user on public.message_reactions (user_id, created_at desc);
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from public, anon, authenticated;
grant select on public.message_reactions to anon, authenticated;
-- Whoever can read the message sees its emoji. Groups and parties are read through their own functions.
drop policy if exists "message reactions read" on public.message_reactions;
create policy "message reactions read" on public.message_reactions for select to anon, authenticated using (
  (dm_id is not null and exists (select 1 from public.messages m where m.id = dm_id))
  or (chat_message_id is not null and exists (select 1 from public.chat_messages c where c.id = chat_message_id)));

-- ================================================================ what it said before
create table if not exists public.message_edits (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('group', 'room', 'party')),
  message_id uuid not null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists message_edits_message on public.message_edits (message_id, created_at desc);
create index if not exists message_edits_author on public.message_edits (author_id, created_at desc);
alter table public.message_edits enable row level security;
revoke all on public.message_edits from public, anon, authenticated;
comment on table public.message_edits is 'What a group, room or party message said before an edit. Only moderators see it, on a report. Kept 30 days, longer while there is a report.';

-- Old words go after 30 days, unless someone reported the message.
create or replace function public.message_tidy() returns void
language sql security definer set search_path = '' as $$
  delete from public.message_edits e where e.created_at < now() - interval '30 days'
    and not exists (select 1 from public.reports r where r.target_id = e.message_id) and not exists (select 1 from public.chat_reports c where c.message_id = e.message_id);
  delete from public.group_messages g where g.what = 'gone' and g.deleted_at < now() - interval '30 days'
    and not exists (select 1 from public.reports r where r.target_type = 'group_message' and r.target_id = g.id);
$$;
revoke all on function public.message_tidy() from public, anon, authenticated;

-- A reported message as moderators read it: the words now, and what they were before.
create or replace function public.message_story(p_kind text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(concat(coalesce(nullif(x.body, ''), 'A song'), case when x.gone then ' [deleted]' end,
    (select string_agg(' [before an edit: ' || e.body || ']', '' order by e.id desc) from public.message_edits e where e.kind = p_kind and e.message_id = p_id)), 1300)
  from (
    select g.body, g.what = 'gone' as gone from public.group_messages g where p_kind = 'group' and g.id = p_id
    union all select c.body, c.deleted_at is not null from public.chat_messages c where p_kind = 'room' and c.id = p_id
    union all select y.body, false from public.party_messages y where p_kind = 'party' and y.key = p_id) x;
$$;
revoke all on function public.message_story(text, uuid) from public, anon, authenticated;

-- The emoji on one message, for the functions that show groups and parties: [{e, n, me}], the first one first.
create or replace function public.message_marks(p_kind text, p_id uuid, p_me uuid, p_no uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('e', q.emoji, 'n', q.n, 'me', q.me) order by q.first), '[]')
  from (select r.emoji, count(*) n, bool_or(r.user_id = p_me) me, min(r.id) first from public.message_reactions r
        where ((p_kind = 'group' and r.group_message_id = p_id) or (p_kind = 'party' and r.party_key = p_id)) and r.user_id <> all (p_no) group by r.emoji) q;
$$;
revoke all on function public.message_marks(text, uuid, uuid, uuid[]) from public, anon, authenticated;

-- ================================================================ the four actions
create or replace function public.message_edit(p_kind text, p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_body text := btrim(coalesce(p_body, ''), E' \t\r\n'); v_old text; v_song boolean := false; v_other uuid; v_group uuid;
begin
  if char_length(v_body) > (case when p_kind = 'party' then 280 else 2000 end) then raise exception 'That is too long. Make it a little shorter'; end if;
  if p_kind = 'dm' then
    select m.body, m.has_song, m.recipient_id into v_old, v_song, v_other from public.messages m where m.id = p_id and m.sender_id = v_uid and m.deleted_at is null for update;
    if found and public.collab_blocked(v_uid, v_other) then raise exception 'You can''t change this message, because there is a block between you two'; end if;
  elsif p_kind = 'group' then
    select m.body, m.has_song, m.group_id into v_old, v_song, v_group from public.group_messages m where m.id = p_id and m.sender_id = v_uid and m.what = 'say' and m.hidden_at is null for update;
    if found then perform public.group_me(v_group); end if;
  elsif p_kind = 'room' then
    select m.body into v_old from public.chat_messages m join public.chat_rooms r on r.id = m.room_id and r.enabled
      where m.id = p_id and m.source = 'onus' and m.author_id = v_uid and m.deleted_at is null and not m.hidden_by_mod for update of m;
  elsif p_kind = 'party' then
    select m.body into v_old from public.party_messages m join public.parties p on p.id = m.party_id
      where m.key = p_id and m.user_id = v_uid and m.hidden_at is null and p.ends_at + interval '30 minutes' > now() for update of m;
  else raise exception 'That kind of message is not one ONUS knows';
  end if;
  if v_old is null then raise exception 'You can only change your own messages, while they are still there'; end if;
  if v_body = '' and not coalesce(v_song, false) then raise exception 'Write something first'; end if;
  if v_body = v_old then return; end if;
  if p_kind = 'dm' then
    update public.messages set body = v_body, edited_at = clock_timestamp() where id = p_id;
    return;
  end if;
  if (select count(*) from public.message_edits e where e.author_id = v_uid and e.created_at > now() - interval '1 minute') >= 15 then raise exception 'That was quick. Wait a minute'; end if;
  insert into public.message_edits (kind, message_id, author_id, body) values (p_kind, p_id, v_uid, v_old);
  if p_kind = 'group' then update public.group_messages set body = v_body, edited_at = clock_timestamp(), touched_at = clock_timestamp() where id = p_id;
  elsif p_kind = 'room' then update public.chat_messages set body = v_body, edited_at = clock_timestamp() where id = p_id;
  else update public.party_messages set body = v_body, edited_at = clock_timestamp(), touched_at = clock_timestamp() where key = p_id;
  end if;
  perform public.message_tidy();
end $$;
revoke all on function public.message_edit(text, uuid, text) from public, anon;
grant execute on function public.message_edit(text, uuid, text) to authenticated;

create or replace function public.message_delete(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  if p_kind = 'room' then perform public.chat_message_delete(p_id); return;
  elsif p_kind = 'party' then perform public.party_hush(p_id); return;
  elsif p_kind = 'dm' then
    -- Read, so it no longer counts as waiting and an alert that isn't out yet stays in.
    update public.messages set body = '', song_id = null, deleted_at = now(), read_at = coalesce(read_at, now()) where id = p_id and sender_id = v_uid and deleted_at is null;
    if not found then raise exception 'You can only delete your own messages'; end if;
    delete from public.message_reactions where dm_id = p_id;
  elsif p_kind = 'group' then
    update public.group_messages set what = 'gone', deleted_at = now(), touched_at = clock_timestamp() where id = p_id and sender_id = v_uid and what = 'say' and hidden_at is null;
    if not found then raise exception 'You can only delete your own messages'; end if;
    delete from public.message_reactions where group_message_id = p_id;
  else raise exception 'That kind of message is not one ONUS knows';
  end if;
  perform public.message_tidy();
end $$;
revoke all on function public.message_delete(text, uuid) from public, anon;
grant execute on function public.message_delete(text, uuid) to authenticated;

create or replace function public.message_react(p_kind text, p_id uuid, p_emoji text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_who uuid; v_group uuid; v_at timestamptz; v_ok boolean := false;
begin
  if p_kind = 'dm' then
    select true, case when m.sender_id = v_uid then m.recipient_id else m.sender_id end into v_ok, v_who from public.messages m where m.id = p_id and v_uid in (m.sender_id, m.recipient_id) and m.deleted_at is null;
  elsif p_kind = 'group' then
    select m.group_id, m.sender_id, m.created_at into v_group, v_who, v_at from public.group_messages m where m.id = p_id and m.what = 'say' and m.hidden_at is null;
    if found then
      perform public.group_me(v_group);
      v_ok := exists (select 1 from public.group_people g where g.group_id = v_group and g.user_id = v_uid and v_at >= g.joined_at - interval '1 second');
    end if;
  elsif p_kind = 'room' then
    select true, m.author_id into v_ok, v_who from public.chat_messages m join public.chat_rooms r on r.id = m.room_id and r.enabled where m.id = p_id and m.deleted_at is null and not m.hidden_by_mod;
  elsif p_kind = 'party' then
    select not public.collab_blocked(v_uid, p.host_id), m.user_id into v_ok, v_who from public.party_messages m join public.parties p on p.id = m.party_id
      where m.key = p_id and m.hidden_at is null and p.ends_at + interval '30 minutes' > now();
  else raise exception 'That kind of message is not one ONUS knows';
  end if;
  if not coalesce(v_ok, false) then raise exception 'That message is gone already'; end if;
  if coalesce(p_on, true) then
    if v_who is not null and v_who <> v_uid and public.collab_blocked(v_uid, v_who) then raise exception 'You can''t react to this message'; end if;
    if (select count(*) from public.message_reactions r where r.user_id = v_uid and r.created_at > now() - interval '1 minute') >= 40 then raise exception 'That was quick. Wait a minute'; end if;
    insert into public.message_reactions (dm_id, group_message_id, chat_message_id, party_key, user_id, emoji)
      values (case when p_kind = 'dm' then p_id end, case when p_kind = 'group' then p_id end, case when p_kind = 'room' then p_id end, case when p_kind = 'party' then p_id end, v_uid, p_emoji)
      on conflict do nothing;
  else
    delete from public.message_reactions r where r.user_id = v_uid and r.emoji = p_emoji
      and case p_kind when 'dm' then r.dm_id = p_id when 'group' then r.group_message_id = p_id when 'room' then r.chat_message_id = p_id else r.party_key = p_id end;
  end if;
  if not found then return; end if;
  -- Open screens look again: a room hears of the change itself, a group and a party ask what changed.
  if p_kind = 'group' then update public.group_messages set touched_at = clock_timestamp() where id = p_id;
  elsif p_kind = 'room' then update public.chat_messages set touched_at = clock_timestamp() where id = p_id;
  elsif p_kind = 'party' then update public.party_messages set touched_at = clock_timestamp() where key = p_id;
  end if;
end $$;
revoke all on function public.message_react(text, uuid, text, boolean) from public, anon;
grant execute on function public.message_react(text, uuid, text, boolean) to authenticated;

-- p_where: the other person, the group or the party. All the rules of a normal message still hold: this sends one, then ties it.
create or replace function public.message_answer(p_kind text, p_where uuid, p_body text, p_song uuid, p_reply uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_id uuid; v_n bigint;
begin
  if p_kind = 'dm' then
    insert into public.messages (sender_id, recipient_id, body, song_id, reply_to) values (v_uid, p_where, btrim(coalesce(p_body, ''), E' \t\r\n'), p_song, p_reply);
  elsif p_kind = 'group' then
    v_id := public.group_say(p_where, p_body, p_song);
    update public.group_messages m set reply_to = p_reply where m.id = v_id and exists (select 1 from public.group_messages y join public.group_people g on g.group_id = y.group_id and g.user_id = v_uid
      where y.id = p_reply and y.group_id = p_where and y.what in ('say', 'gone') and y.created_at >= g.joined_at - interval '1 second');
  elsif p_kind = 'party' then
    v_n := public.party_say(p_where, p_body);
    update public.party_messages m set reply_to = p_reply where m.id = v_n and exists (select 1 from public.party_messages y where y.key = p_reply and y.party_id = p_where);
  else raise exception 'That kind of message is not one ONUS knows';
  end if;
end $$;
revoke all on function public.message_answer(text, uuid, text, uuid, uuid) from public, anon;
grant execute on function public.message_answer(text, uuid, text, uuid, uuid) to authenticated;

-- ================================================================ Discord: edits made on ONUS
create or replace function chat_private.pending_edits(p_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', m.id, 'discord_message_id', m.discord_message_id, 'body', m.body, 'edited_at', m.edited_at,
      'reply', case when r.id is null or r.deleted_at is not null or r.hidden_by_mod then null
               else jsonb_build_object('discord_message_id', r.discord_message_id, 'author_name', coalesce(r.discord_author_name, nullif(btrim(rp.display_name), ''), rp.handle, 'ONUS member'), 'body', left(r.body, 200)) end) as x
    from public.chat_messages m left join public.chat_messages r on r.id = m.reply_to and r.room_id = m.room_id left join public.profiles rp on rp.id = r.author_id
    where m.room_id = p_room and m.source = 'onus' and m.edited_at > now() - interval '1 day' and m.edited_at is distinct from m.relay_edited_at
      and m.discord_message_id is not null and m.deleted_at is null and not m.hidden_by_mod
    order by m.edited_at limit 10) q;
$$;
revoke all on function chat_private.pending_edits(uuid) from public, anon, authenticated;

-- ================================================================ the functions that show messages
-- Changed in place, at lines that must be there, so nothing else in them can go back to an older version.
do $do$
declare r record; v_def text;
begin
  perform set_config('check_function_bodies', 'off', true);
  for r in select * from (values
    ('group_look', $a$and (p_after is null or m.created_at > p_after - interval '5 seconds')$a$, $a$and (p_after is null or m.created_at > p_after - interval '5 seconds' or m.touched_at > p_after - interval '5 seconds')$a$),
    ('group_look', $a$'what', l.what, 'sender'$a$, $a$'what', case when l.what = 'gone' then 'say' else l.what end, 'deleted', l.what = 'gone', 'edited', l.edited_at is not null and l.what = 'say', 'reply', l.reply_to, 'marks', public.message_marks('group', l.id, v_uid, v_no), 'sender'$a$),
    ('group_look', $a$'body', case when l.hidden_at is null then l.body$a$, $a$'body', case when l.hidden_at is null and l.what <> 'gone' then l.body$a$),
    ('group_look', $a$'has_song', l.has_song and l.hidden_at is null, 'song', case when l.song_id is not null and l.hidden_at is null then$a$, $a$'has_song', l.has_song and l.hidden_at is null and l.what <> 'gone', 'song', case when l.song_id is not null and l.hidden_at is null and l.what <> 'gone' then$a$),
    ('group_list', $a$jsonb_build_object('what', l.what, 'body', left(l.body, 160), 'has_song', l.has_song,$a$, $a$jsonb_build_object('what', case when l.what = 'gone' then 'say' else l.what end, 'deleted', l.what = 'gone', 'body', case when l.what = 'gone' or l.hidden_at is not null then '' else left(l.body, 160) end, 'has_song', l.has_song and l.what <> 'gone',$a$),
    ('group_say', $a$m.sender_id = v_uid and m.what = 'say' and$a$, $a$m.sender_id = v_uid and m.what in ('say', 'gone') and$a$),
    ('group_report', $a$m.id = p_message and m.what = 'say'$a$, $a$m.id = p_message and m.what in ('say', 'gone')$a$),
    ('party_look', $a$and y.id > coalesce(p_after, 0) and y.hidden_at$a$, $a$and (y.id > coalesce(p_after, 0) or y.touched_at > now() - interval '60 seconds') and y.hidden_at$a$),
    ('party_look', $a$'body', m.body, 'at', m.created_at,$a$, $a$'body', m.body, 'edited', m.edited_at is not null, 'reply', m.reply_to, 'marks', public.message_marks('party', m.key, v_uid, public.blocked_with(v_uid)), 'at', m.created_at,$a$),
    ('chat_bridge_pending', $a$'body', m.body, 'created_at', m.created_at,$a$, $a$'body', m.body, 'created_at', m.created_at, 'edited_at', m.edited_at,$a$),
    ('chat_bridge_pending', $a$'messages', v_msgs, 'deletes', v_dels)$a$, $a$'messages', v_msgs, 'deletes', v_dels, 'edits', chat_private.pending_edits(v_room.id))$a$),
    ('chat_bridge_mark_relayed', $a$if v_r->>'kind' = 'release' then$a$, $a$if v_r->>'kind' = 'edit' then
      update public.chat_messages set relay_edited_at = (v_r->>'edited_at')::timestamptz where id = v_id and room_id = v_room and source = 'onus';
    elsif v_r->>'kind' = 'release' then$a$),
    ('chat_bridge_mark_relayed', $a$set relayed_at = now(), discord_message_id = v_r->>'discord_message_id'$a$, $a$set relayed_at = now(), relay_edited_at = (v_r->>'edited_at')::timestamptz, discord_message_id = v_r->>'discord_message_id'$a$),
    ('admin_mod_data', $a$(select left(coalesce(nullif(gm.body, ''), 'A song'), 1300) from public.group_messages gm where gm.id = g.target_id)$a$, $a$public.message_story('group', g.target_id) when g.target_type = 'party_message' then public.message_story('party', g.target_id)$a$),
    ('admin_mod_data', $a$(select left(m.body, 140) from public.chat_messages m where m.id = g.target_id)$a$, $a$public.message_story('room', g.target_id)$a$),
    ('admin_mod_data', $a$(select gm.sender_id from public.group_messages gm where gm.id = g.target_id)$a$, $a$(select gm.sender_id from public.group_messages gm where gm.id = g.target_id) when g.target_type = 'party_message' then (select pm.user_id from public.party_messages pm where pm.key = g.target_id)$a$)) x(f, old, new)
  loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.f;
    if position(r.new in v_def) > 0 then continue; end if;
    if position(r.old in v_def) = 0 then raise exception '% has changed, look at it first: %', r.f, r.old; end if;
    execute replace(v_def, r.old, r.new);
  end loop;
end $do$;
