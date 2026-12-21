-- ONUS chat with a Discord bridge (Dec 21 2026). Additive only.
--
--   chat_rooms                 a few public chat rooms; each can be linked to one channel in the ONUS Discord server
--   chat_messages              messages written on ONUS (source 'onus') or copied in from Discord (source 'discord')
--   chat_reports               reports on chat messages; 3 people reporting hides a message
--   chat_private.room_webhooks the Discord webhook (id + token) the bridge posts ONUS messages with. SECRET:
--                              no client role can read it; only the security definer bridge functions touch it
--   chat_private.room_sync     when each room last synced with Discord (at most once every 5 seconds)
--
--   chat_message_delete(p_message)          author (or an admin) removes a message
--   chat_message_hide(p_message, p_hidden)  admin hides or shows a message
--   chat_report(p_message, p_reason)        report a message
--   chat_room_link(p_room, p_channel)       admin links a room to a Discord channel id (null unlinks)
--
-- The bridge (Pages worker route POST /api/chat/sync, src/chat/) calls these with the publishable key and an
-- HMAC ticket signed with the shared upload secret (radio_private.settings 'upload_secret', the same value as
-- the worker's RADIO_UPLOAD_SECRET), the same way song_provenance_set checks its ticket. The ticket is
-- '<expires epoch>.<hex HMAC-SHA256>' over 'cb1|<action>|<room slug>|<expires>|<payload>' (chatTicket in
-- src/chat/bridge.ts). They are granted to anon too, because the worker calls them without a person's token
-- (anyone looking at a room may trigger a sync); the ticket is what lets a call through.
--   chat_bridge_begin(p_room, p_ticket)                    claim this room's sync turn; returns the channel id
--   chat_bridge_ingest(p_room, p_payload, p_ticket)        upsert Discord messages by id, edits, deletions
--   chat_bridge_pending(p_room, p_ticket)                  ONUS messages not yet relayed (+ the webhook)
--   chat_bridge_mark_relayed(p_room, p_results, p_ticket)  record what the bridge posted or deleted on Discord
--   chat_bridge_set_webhook(p_room, p_id, p_token, p_ticket)  store (or clear) the room's webhook
-- Discord data is used only to run the chat (Discord Developer Policy): nothing here is used for analytics.

-- =====================================================================
-- Rooms
-- =====================================================================
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  about text check (about is null or char_length(about) <= 300),
  sort integer not null default 0,
  enabled boolean not null default true,
  discord_channel_id text check (discord_channel_id is null or discord_channel_id ~ '^[0-9]{15,22}$'),
  linked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists chat_rooms_discord_channel_key on public.chat_rooms (discord_channel_id) where discord_channel_id is not null;
alter table public.chat_rooms enable row level security;
drop policy if exists "chat rooms read" on public.chat_rooms;
create policy "chat rooms read" on public.chat_rooms for select to anon, authenticated
  using (enabled or (select public.radio_is_admin()));
revoke all on public.chat_rooms from anon, authenticated;
grant select on public.chat_rooms to anon, authenticated;

insert into public.chat_rooms (slug, name, about, sort) values
  ('general', 'General', 'Say hi, talk about music, AI tools and what you are making.', 1),
  ('collabs', 'Collabs', 'Find people to make songs with: vocals, lyrics, covers, videos.', 2),
  ('feedback', 'Feedback on songs', 'Share a song and ask for honest, kind feedback.', 3)
on conflict (slug) do nothing;

-- =====================================================================
-- Messages
-- =====================================================================
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  source text not null default 'onus' check (source in ('onus', 'discord')),
  author_id uuid default auth.uid() references public.profiles(id) on delete cascade,
  discord_message_id text unique check (discord_message_id is null or discord_message_id ~ '^[0-9]{15,22}$'),
  discord_author_name text check (discord_author_name is null or char_length(discord_author_name) between 1 and 80),
  discord_author_avatar_url text check (discord_author_avatar_url is null or discord_author_avatar_url ~ '^https://cdn\.discordapp\.com/[A-Za-z0-9_./?=-]{1,200}$'),
  body text not null check (char_length(body) between 1 and 2000 and char_length(btrim(body)) >= 1),
  reply_to uuid references public.chat_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  hidden_by_mod boolean not null default false,
  -- relay state (ONUS messages posted to Discord by the bridge)
  relayed_at timestamptz,
  relay_attempts smallint not null default 0,
  relay_deleted_at timestamptz,
  check (
    (source = 'onus' and author_id is not null and discord_author_name is null and discord_author_avatar_url is null)
    or (source = 'discord' and author_id is null and discord_message_id is not null and discord_author_name is not null)
  )
);
create index if not exists chat_messages_room_created_idx on public.chat_messages (room_id, created_at desc);
create index if not exists chat_messages_author_created_idx on public.chat_messages (author_id, created_at desc) where author_id is not null;
create index if not exists chat_messages_pending_idx on public.chat_messages (room_id, created_at)
  where source = 'onus' and relayed_at is null;
create index if not exists chat_messages_reply_idx on public.chat_messages (reply_to) where reply_to is not null;

alter table public.chat_messages enable row level security;
drop policy if exists "chat messages read" on public.chat_messages;
create policy "chat messages read" on public.chat_messages for select to anon, authenticated
  using (deleted_at is null and not hidden_by_mod
         and exists (select 1 from public.chat_rooms r where r.id = room_id and r.enabled));
drop policy if exists "chat messages write own" on public.chat_messages;
create policy "chat messages write own" on public.chat_messages for insert to authenticated
  with check (source = 'onus' and author_id = (select auth.uid())
              and exists (select 1 from public.chat_rooms r where r.id = room_id and r.enabled));
-- Clients read, and insert only these columns; everything else goes through the functions below.
revoke all on public.chat_messages from anon, authenticated;
grant select on public.chat_messages to anon, authenticated;
grant insert (room_id, body, reply_to, author_id, source) on public.chat_messages to authenticated;

-- ONUS messages: relay state starts empty, the time is the server's, replies stay in the room,
-- and nobody sends more than 10 messages a minute.
create or replace function public.chat_messages_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_recent int;
begin
  if new.source = 'onus' then
    new.created_at := now();
    new.edited_at := null; new.deleted_at := null; new.hidden_by_mod := false;
    new.relayed_at := null; new.relay_attempts := 0; new.relay_deleted_at := null;
    new.discord_message_id := null; new.discord_author_name := null; new.discord_author_avatar_url := null;
    new.body := btrim(new.body, E' \t\r\n');
    select count(*) into v_recent from public.chat_messages m
    where m.author_id = new.author_id and m.source = 'onus' and m.created_at > now() - interval '1 minute';
    if v_recent >= 10 then
      raise exception 'Slow down a little: you can send 10 chat messages a minute' using errcode = 'P0001';
    end if;
  end if;
  if new.reply_to is not null
     and not exists (select 1 from public.chat_messages p where p.id = new.reply_to and p.room_id = new.room_id) then
    new.reply_to := null;
  end if;
  return new;
end $$;
revoke all on function public.chat_messages_guard() from public, anon, authenticated;
drop trigger if exists chat_messages_guard on public.chat_messages;
create trigger chat_messages_guard before insert on public.chat_messages
for each row execute function public.chat_messages_guard();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

-- Author (or an admin) removes a message. Relayed messages are also removed from Discord by the bridge.
create or replace function public.chat_message_delete(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  update public.chat_messages set deleted_at = now()
  where id = p_message and deleted_at is null
    and ((source = 'onus' and author_id = v_uid) or public.radio_is_admin());
  if not found then raise exception 'You can only remove your own messages'; end if;
end $$;
revoke all on function public.chat_message_delete(uuid) from public, anon;
grant execute on function public.chat_message_delete(uuid) to authenticated;

create or replace function public.chat_message_hide(p_message uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.radio_is_admin() then raise exception 'Only ONUS admins can hide chat messages'; end if;
  update public.chat_messages set hidden_by_mod = coalesce(p_hidden, true) where id = p_message;
  if not found then raise exception 'That message was not found'; end if;
end $$;
revoke all on function public.chat_message_hide(uuid, boolean) from public, anon;
grant execute on function public.chat_message_hide(uuid, boolean) to authenticated;

-- =====================================================================
-- Reports (the site-wide reports table only takes a fixed list of kinds, so chat has its own)
-- =====================================================================
create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);
alter table public.chat_reports enable row level security;
drop policy if exists "chat reports read own" on public.chat_reports;
create policy "chat reports read own" on public.chat_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.radio_is_admin()));
revoke all on public.chat_reports from anon, authenticated;
grant select on public.chat_reports to authenticated;

create or replace function public.chat_report(p_message uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n int; v_hidden boolean := false;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Tell us a little more, at least 3 characters';
  end if;
  if not exists (select 1 from public.chat_messages where id = p_message and deleted_at is null) then
    raise exception 'That message was not found';
  end if;
  insert into public.chat_reports (message_id, reporter_id, reason) values (p_message, v_uid, btrim(p_reason))
  on conflict (message_id, reporter_id) do update set reason = excluded.reason;
  select count(*) into v_n from public.chat_reports where message_id = p_message;
  if v_n >= 3 then
    update public.chat_messages set hidden_by_mod = true where id = p_message;
    v_hidden := true;
  end if;
  return jsonb_build_object('hidden', v_hidden);
end $$;
revoke all on function public.chat_report(uuid, text) from public, anon;
grant execute on function public.chat_report(uuid, text) to authenticated;

-- =====================================================================
-- Linking a room to Discord (admins only, the same check as /admin/radio)
-- =====================================================================
create schema if not exists chat_private;
revoke all on schema chat_private from public, anon, authenticated;

-- SECRET: each room's Discord webhook. No grants, RLS on and no policies.
create table if not exists chat_private.room_webhooks (
  room_id uuid primary key references public.chat_rooms(id) on delete cascade,
  webhook_id text not null check (webhook_id ~ '^[0-9]{15,22}$'),
  webhook_token text not null check (webhook_token ~ '^[A-Za-z0-9_-]{20,200}$'),
  updated_at timestamptz not null default now()
);
alter table chat_private.room_webhooks enable row level security;
revoke all on chat_private.room_webhooks from public, anon, authenticated;

create table if not exists chat_private.room_sync (
  room_id uuid primary key references public.chat_rooms(id) on delete cascade,
  last_sync_at timestamptz not null default '-infinity'
);
alter table chat_private.room_sync enable row level security;
revoke all on chat_private.room_sync from public, anon, authenticated;

create or replace function public.chat_room_link(p_room uuid, p_channel text) returns public.chat_rooms
language plpgsql security definer set search_path = '' as $$
declare v_row public.chat_rooms%rowtype; v_channel text := nullif(btrim(coalesce(p_channel, '')), '');
begin
  if not public.radio_is_admin() then raise exception 'Only ONUS admins can link chat rooms to Discord'; end if;
  if v_channel is not null and v_channel !~ '^[0-9]{15,22}$' then
    raise exception 'A Discord channel id is a long number, like 112233445566778899';
  end if;
  if v_channel is not null and exists (select 1 from public.chat_rooms where discord_channel_id = v_channel and id <> p_room) then
    raise exception 'That Discord channel is already linked to another room';
  end if;
  select * into v_row from public.chat_rooms where id = p_room for update;
  if not found then raise exception 'That room was not found'; end if;
  if v_row.discord_channel_id is distinct from v_channel then
    -- a webhook belongs to one channel: forget the old one
    delete from chat_private.room_webhooks where room_id = p_room;
    update public.chat_rooms set discord_channel_id = v_channel, linked_at = case when v_channel is null then null else now() end
    where id = p_room returning * into v_row;
  end if;
  return v_row;
end $$;
revoke all on function public.chat_room_link(uuid, text) from public, anon;
grant execute on function public.chat_room_link(uuid, text) to authenticated;

-- =====================================================================
-- The bridge (server only, HMAC ticket)
-- =====================================================================
create or replace function chat_private.bridge_check(p_action text, p_room text, p_payload text, p_ticket text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret text; v_exp bigint; v_sig text; v_expect text;
begin
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'The chat bridge is not switched on'; end if;
  if p_ticket is null or p_ticket !~ '^[0-9]{10}\.[0-9a-f]{64}$' then raise exception 'This bridge call could not be verified'; end if;
  v_exp := split_part(p_ticket, '.', 1)::bigint;
  v_sig := split_part(p_ticket, '.', 2);
  if v_exp < extract(epoch from now()) or v_exp > extract(epoch from now()) + 300 then
    raise exception 'This bridge call took too long';
  end if;
  v_expect := encode(extensions.hmac(format('cb1|%s|%s|%s|%s', p_action, p_room, v_exp, coalesce(p_payload, '')), v_secret, 'sha256'), 'hex');
  if v_sig <> v_expect then raise exception 'This bridge call could not be verified'; end if;
end $$;
revoke all on function chat_private.bridge_check(text, text, text, text) from public, anon, authenticated;

-- Claims this room's sync turn (once every 5 seconds per room). Unlinked rooms answer {linked:false}.
create or replace function public.chat_bridge_begin(p_room text, p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_room public.chat_rooms%rowtype; v_last timestamptz; v_newest text; v_hook text;
begin
  perform chat_private.bridge_check('begin', p_room, '', p_ticket);
  select * into v_room from public.chat_rooms where slug = p_room and enabled;
  if not found or v_room.discord_channel_id is null then return jsonb_build_object('linked', false); end if;
  insert into chat_private.room_sync (room_id) values (v_room.id) on conflict (room_id) do nothing;
  select last_sync_at into v_last from chat_private.room_sync where room_id = v_room.id for update;
  if v_last > now() - interval '5 seconds' then return jsonb_build_object('linked', true, 'busy', true); end if;
  update chat_private.room_sync set last_sync_at = now() where room_id = v_room.id;
  select discord_message_id into v_newest from public.chat_messages
  where room_id = v_room.id and source = 'discord'
  order by char_length(discord_message_id) desc, discord_message_id desc limit 1;
  select webhook_id into v_hook from chat_private.room_webhooks where room_id = v_room.id;
  return jsonb_build_object('linked', true, 'busy', false, 'channel_id', v_room.discord_channel_id,
                            'webhook_id', v_hook, 'newest_id', v_newest);
end $$;

-- p_payload is the JSON text the ticket signs:
--   {"window_from": "<oldest id of the latest page>" | null, "seen": ["<id>", ...],
--    "messages": [{"id","author_name","avatar_url","body","created_at","edited_at","reply_to_id"}]}
-- New ids are inserted, changed bodies updated, and Discord messages in the window that Discord no longer
-- lists are marked deleted. Calling it twice with the same messages changes nothing.
create or replace function public.chat_bridge_ingest(p_room text, p_payload text, p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.chat_rooms%rowtype; v_doc jsonb; v_m jsonb; v_body text; v_name text; v_avatar text; v_at timestamptz;
  v_edit timestamptz; v_reply uuid; v_ins int := 0; v_upd int := 0; v_del int := 0; v_n int; v_from text;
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
  if v_from ~ '^[0-9]{1,22}$' then
    update public.chat_messages
    set deleted_at = now()
    where room_id = v_room.id and source = 'discord' and deleted_at is null
      and discord_message_id::numeric >= v_from::numeric
      and not (discord_message_id = any (array(select jsonb_array_elements_text(coalesce(v_doc->'seen', '[]'::jsonb)))));
    get diagnostics v_del = row_count;
  end if;
  return jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'deleted', v_del);
end $$;

-- ONUS messages waiting for Discord (oldest first, 10 a round, only those written after the room was linked
-- and in the last day), removals of relayed messages, and the room's webhook.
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
                              'display_name', p.display_name, 'handle', p.handle, 'avatar_url', p.avatar_url) as x
    from public.chat_messages m join public.profiles p on p.id = m.author_id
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

-- p_results is the JSON text the ticket signs: [{"id": "<chat message uuid>", "kind": "post"|"delete",
-- "ok": true|false, "discord_message_id": "<id>"|null}]. A post that fails 3 times is given up on.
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
    if v_r->>'kind' = 'delete' then
      update public.chat_messages set relay_deleted_at = now()
      where id = v_id and room_id = v_room and source = 'onus' and relay_deleted_at is null and coalesce((v_r->>'ok')::boolean, false);
    elsif coalesce((v_r->>'ok')::boolean, false) and coalesce(v_r->>'discord_message_id', '') ~ '^[0-9]{15,22}$' then
      update public.chat_messages set relayed_at = now(), discord_message_id = v_r->>'discord_message_id'
      where id = v_id and room_id = v_room and source = 'onus' and relayed_at is null
        and not exists (select 1 from public.chat_messages o where o.discord_message_id = v_r->>'discord_message_id');
    else
      update public.chat_messages
      set relay_attempts = relay_attempts + 1,
          relayed_at = case when relay_attempts + 1 >= 3 then now() else null end
      where id = v_id and room_id = v_room and source = 'onus' and relayed_at is null;
    end if;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end loop;
  return v_total;
end $$;

-- Stores the webhook the bridge made for a room, or clears it (both null) when Discord says it is gone.
create or replace function public.chat_bridge_set_webhook(p_room text, p_webhook_id text, p_webhook_token text, p_ticket text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  perform chat_private.bridge_check('webhook', p_room, format('%s|%s', coalesce(p_webhook_id, ''), coalesce(p_webhook_token, '')), p_ticket);
  select id into v_room from public.chat_rooms where slug = p_room and discord_channel_id is not null;
  if not found then raise exception 'That room is not linked to Discord'; end if;
  if p_webhook_id is null then
    delete from chat_private.room_webhooks where room_id = v_room;
    return;
  end if;
  insert into chat_private.room_webhooks (room_id, webhook_id, webhook_token) values (v_room, p_webhook_id, p_webhook_token)
  on conflict (room_id) do update set webhook_id = excluded.webhook_id, webhook_token = excluded.webhook_token, updated_at = now();
end $$;

revoke all on function public.chat_bridge_begin(text, text) from public;
revoke all on function public.chat_bridge_ingest(text, text, text) from public;
revoke all on function public.chat_bridge_pending(text, text) from public;
revoke all on function public.chat_bridge_mark_relayed(text, text, text) from public;
revoke all on function public.chat_bridge_set_webhook(text, text, text, text) from public;
grant execute on function public.chat_bridge_begin(text, text) to anon, authenticated;
grant execute on function public.chat_bridge_ingest(text, text, text) to anon, authenticated;
grant execute on function public.chat_bridge_pending(text, text) to anon, authenticated;
grant execute on function public.chat_bridge_mark_relayed(text, text, text) to anon, authenticated;
grant execute on function public.chat_bridge_set_webhook(text, text, text, text) to anon, authenticated;
