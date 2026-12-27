-- Alerts on the phone while ONUS is closed (Dec 27 2026).
--
-- push_devices: the phones that asked for alerts (first written in 20261224120000 on the app branch; the same words here,
-- so whichever runs first makes it). push_prefs: which kinds a person wants.
-- A new notification, message or group message calls the send-push function through pg_net, and only when phone alerts are
-- switched on (feature flag phone_alerts, off until the Firebase key is in place) and the person has a phone waiting. A
-- failed call never holds up the message itself.
-- The send-push function shows it was called by this database with a secret that only the two of them ever see, asks
-- push_job what to say and to which phones, and sends. An alert never quotes a message: it shows on a locked screen.
-- Additive, safe to run twice. Needs 20261228000000. Undo: supabase/tests/phone_alerts_undo.sql

create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique check (char_length(token) between 20 and 512 and token ~ '^[A-Za-z0-9_:-]+$'),
  platform text not null default 'android' check (platform in ('android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
alter table public.push_devices enable row level security;
create index if not exists push_devices_user_idx on public.push_devices (user_id, last_seen_at desc);
revoke all on public.push_devices from public, anon, authenticated;
grant select, delete on public.push_devices to authenticated;
grant select, delete on public.push_devices to service_role;
comment on table public.push_devices is
  'Phones that get push notifications. token is a Firebase installation id: private to its owner and the send-push function.';
drop policy if exists "push devices read own" on public.push_devices;
create policy "push devices read own" on public.push_devices for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "push devices remove own" on public.push_devices;
create policy "push devices remove own" on public.push_devices for delete to authenticated using (user_id = (select auth.uid()));

-- Saves the caller's phone, or marks it as seen. A phone keeps its id when someone else signs in on it, so the
-- id moves to the person using the phone now and the last person's pushes stop going there.
create or replace function public.push_device_save(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in to turn on push notifications.'; end if;
  insert into public.push_devices as d (user_id, token) values (v_uid, p_token)
  on conflict (token) do update set
    user_id = excluded.user_id,
    last_seen_at = now(),
    created_at = case when d.user_id = excluded.user_id then d.created_at else now() end;
  -- Ten phones each: the ones not seen for longest go first.
  delete from public.push_devices where id in (
    select x.id from public.push_devices x where x.user_id = v_uid order by x.last_seen_at desc, x.id offset 10);
end $$;
revoke all on function public.push_device_save(text) from public, anon;
grant execute on function public.push_device_save(text) to authenticated;
comment on function public.push_device_save(text) is
  'Saves the caller''s phone for push notifications (token = its Firebase installation id), or marks it as seen.';

create table if not exists public.push_prefs (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  messages boolean not null default true,
  talk boolean not null default true,
  likes boolean not null default true,
  rest boolean not null default true,
  updated_at timestamptz not null default now()
);
comment on table public.push_prefs is 'Which alerts a person wants on their phone. talk = comments, replies and tags; likes = likes and reposts; rest = everything else on the Notifications page. No row means all.';
alter table public.push_prefs enable row level security;
revoke all on public.push_prefs from public, anon, authenticated;
grant select, insert, update on public.push_prefs to authenticated;
drop policy if exists "push prefs read own" on public.push_prefs;
create policy "push prefs read own" on public.push_prefs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "push prefs add own" on public.push_prefs;
create policy "push prefs add own" on public.push_prefs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "push prefs change own" on public.push_prefs;
create policy "push prefs change own" on public.push_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ================================================================ the call
create schema if not exists push_private;
revoke all on schema push_private from public, anon, authenticated;
create table if not exists push_private.settings (
  id boolean primary key default true check (id),
  url text not null,
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
revoke all on push_private.settings from public, anon, authenticated;
insert into push_private.settings (url) values ('https://lskrhgtxospgnjucjtdp.supabase.co/functions/v1/send-push') on conflict (id) do nothing;
insert into public.feature_flags (key, enabled, label, description) values ('phone_alerts', false, 'Phone alerts', 'Likes, comments and messages reach people''s phones while ONUS is closed. Turn it on once the Firebase key is in place.') on conflict (key) do nothing;

create or replace function public.push_call() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  -- A flag that isn't there counts as on everywhere else. Here it has to be on.
  if not coalesce((select f.enabled from public.feature_flags f where f.key = 'phone_alerts'), false) then return null; end if;
  if tg_table_name = 'notifications' then
    if not exists (select 1 from public.push_devices d where d.user_id = (to_jsonb(new) ->> 'user_id')::uuid) then return null; end if;
  elsif tg_table_name = 'messages' then
    if not exists (select 1 from public.push_devices d where d.user_id = (to_jsonb(new) ->> 'recipient_id')::uuid) then return null; end if;
  elsif not exists (select 1 from public.group_people g join public.push_devices d on d.user_id = g.user_id where g.group_id = (to_jsonb(new) ->> 'group_id')::uuid and g.state = 'in' and not g.quiet and g.user_id <> (to_jsonb(new) ->> 'sender_id')::uuid) then return null;
  end if;
  select s.url, s.secret into v_url, v_secret from push_private.settings s;
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
      using v_url, jsonb_build_object('table', tg_table_name, 'id', new.id), jsonb_build_object('content-type', 'application/json', 'x-push-secret', v_secret);
  exception when others then
    raise warning 'push_call: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.push_call() from public, anon, authenticated;
create or replace trigger zz_push_call after insert on public.notifications for each row execute function public.push_call();
create or replace trigger zz_push_call after insert on public.messages for each row execute function public.push_call();
create or replace trigger zz_push_call after insert on public.group_messages for each row when (new.what = 'say') execute function public.push_call();

-- What to say and to which phones, for the send-push function alone. Empty phones: nothing to send (read already, blocked,
-- quiet, that kind is off, or gone).
create or replace function public.push_job(p_secret text, p_table text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n jsonb; v_from uuid; v_want text; v_to uuid[]; v_more jsonb := '{}';
begin
  if not coalesce((select sha256(convert_to(s.secret, 'UTF8')) = sha256(convert_to(p_secret, 'UTF8')) from push_private.settings s), false) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_table = 'notifications' then
    select to_jsonb(x), x.actor_id, array[x.user_id] into n, v_from, v_to from public.notifications x where x.id = p_id and x.read_at is null;
    v_want := case when n ->> 'kind' in ('comment', 'reply', 'tag', 'forum_reply') then 'talk' when n ->> 'kind' in ('song_like', 'post_like', 'repost', 'seal_reaction') then 'likes' else 'rest' end;
  elsif p_table = 'messages' then
    select jsonb_build_object('kind', 'message', 'has_song', x.has_song), x.sender_id, array[x.recipient_id] into n, v_from, v_to from public.messages x where x.id = p_id and x.read_at is null;
    v_want := 'messages';
  elsif p_table = 'group_messages' then
    select jsonb_build_object('kind', 'group_message', 'has_song', x.has_song, 'group_id', x.group_id, 'group_name', m.name), x.sender_id,
        array(select g.user_id from public.group_people g where g.group_id = x.group_id and g.state = 'in' and not g.quiet and g.user_id <> x.sender_id and g.seen_at < x.created_at and g.joined_at <= x.created_at)
      into n, v_from, v_to from public.group_messages x join public.message_groups m on m.id = x.group_id where x.id = p_id and x.what = 'say' and x.hidden_at is null;
    v_want := 'messages';
  end if;
  if n is null then return jsonb_build_object('phones', '[]'::jsonb); end if;
  return jsonb_build_object('about', n, 'from', case when v_from is not null then public.together_person(v_from) end, 'phones', (
    select coalesce(jsonb_agg(d.token), '[]') from public.push_devices d left join public.push_prefs f on f.user_id = d.user_id
    where d.user_id = any (v_to) and (v_from is null or not public.collab_blocked(v_from, d.user_id))
      and coalesce(case v_want when 'messages' then f.messages when 'talk' then f.talk when 'likes' then f.likes else f.rest end, true)));
end $$;
revoke all on function public.push_job(text, text, uuid) from public, anon, authenticated;
grant execute on function public.push_job(text, text, uuid) to service_role;
