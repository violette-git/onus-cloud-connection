-- Invites to the Android test (Dec 28 2026).
--
-- An owner presses one button on a member's page. The member is asked in a pop-up, says yes and leaves the Google email of
-- their phone. Google has no way for a program to add an email to a tester list, so the owner copies the emails over by hand
-- and then sends the link from the admin panel. Once testers can join the Google Group themselves, the owner flips "way" to
-- 'group' and everyone who says yes gets the links at once, with no email asked.
--
--   app_test_invites   one row for each member who was asked. The email is private: only its owner and ONUS owners read it.
--   app_test_off       emails that have to come off Google's list by hand (changed, taken back, or the account is gone).
--   app_test_settings  one row: which way is on, and the links. Never in the code, which is public.
--
-- Nobody reads the tables directly, only through the functions below. No link or email goes into the audit log.
-- It adds 'test_invite', 'test_link' and 'test_yes' to the kinds of notification, which replaces that one check (no rows change).
-- Safe to run twice. Needs 20261221200000. Undo: supabase/tests/test_invites_undo.sql

create table if not exists public.app_test_invites (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'waiting', 'sent', 'no', 'iphone', 'app', 'off')),
  email text check (email is null or char_length(email) between 6 and 254),
  way text check (way in ('list', 'group')),
  laters smallint not null default 0,
  invited_by uuid references public.profiles(id) on delete set null,
  invited_at timestamptz not null default now(),
  answered_at timestamptz,
  sent_at timestamptz,
  opened_at timestamptz,
  check (state <> 'waiting' or email is not null)
);
create index if not exists app_test_invites_by on public.app_test_invites (invited_by);
create table if not exists public.app_test_off (email text primary key, at timestamptz not null default now());
create table if not exists public.app_test_settings (
  id boolean primary key default true check (id),
  way text not null default 'list' check (way in ('list', 'group')),
  list_link text check (list_link is null or list_link ~ '^https://play\.google\.com/apps/(internaltest|testing)/[A-Za-z0-9._-]{3,120}$'),
  group_page text check (group_page is null or group_page ~ '^https://groups\.google\.com/(u/\d+/)?g/[A-Za-z0-9._-]{2,80}(/about)?$'),
  group_link text check (group_link is null or group_link ~ '^https://play\.google\.com/apps/testing/[A-Za-z0-9._-]{3,120}$'),
  check (way = 'list' or (group_page is not null and group_link is not null))
);
insert into public.app_test_settings (id) values (true) on conflict (id) do nothing;
alter table public.app_test_invites enable row level security;
alter table public.app_test_off enable row level security;
alter table public.app_test_settings enable row level security;
revoke all on public.app_test_invites, public.app_test_off, public.app_test_settings from public, anon, authenticated;
comment on table public.app_test_invites is 'Who was asked to join the Android test. Emails are private: read only through my_test_invite and the owners'' admin_test_* functions.';

do $$
declare v_def text; v_vals text[]; v_more text[] := array['test_invite', 'test_link', 'test_yes'];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_def is null then raise exception 'notifications_kind_check is missing'; end if;
  select array_agg(distinct w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read notifications_kind_check'; end if;
  if not v_more <@ v_vals then
    alter table public.notifications drop constraint notifications_kind_check;
    execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', (select array_agg(distinct w order by w) from unnest(v_vals || v_more) w));
  end if;
end $$;

-- An email Google already has, that has to come off its list: also when the whole account goes.
create or replace function public.app_test_leaves() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state = 'sent' and old.way = 'list' and old.email is not null
     and (tg_op = 'DELETE' or new.email is distinct from old.email) then
    insert into public.app_test_off (email) values (old.email) on conflict (email) do nothing;
  end if;
  return null;
end $$;
revoke all on function public.app_test_leaves() from public, anon, authenticated;
create or replace trigger app_test_leaves after update or delete on public.app_test_invites for each row execute function public.app_test_leaves();

-- ================================================================ the member
-- What I was asked, and the links once they are mine. Null for everyone who was never asked.
create or replace function public.my_test_invite() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', i.state, 'email', i.email, 'laters', i.laters,
      'way', case when i.state = 'sent' then i.way else s.way end,
      'link', case when i.state = 'sent' then case i.way when 'group' then s.group_link else s.list_link end end,
      'group_page', case when i.state = 'sent' and i.way = 'group' then s.group_page end)
  from public.app_test_invites i, public.app_test_settings s where i.user_id = auth.uid();
$$;

-- p_answer: yes (with the email, or without one when the group is on), later, no, iphone, off (takes the email back),
-- opened (pressed the link), seen (closed the pop-up), app (they are in the installed app already, so it never asks). Gives back what my_test_invite does.
create or replace function public.test_invite_answer(p_answer text, p_email text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_i public.app_test_invites;
  v_way text;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_me is null then raise exception 'Sign in first'; end if;
  select * into v_i from public.app_test_invites where user_id = v_me for update;
  if not found then raise exception 'There is no invite on your account'; end if;
  select way into v_way from public.app_test_settings;
  if p_answer = 'yes' then
    if v_way = 'group' then
      update public.app_test_invites set state = 'sent', way = 'group', email = null, answered_at = now(), sent_at = now() where user_id = v_me;
    else
      -- One plain address: a comma or a quote would end up in the list the owner pastes into Google.
      if v_email !~ '^[a-z0-9._%+''-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' or char_length(v_email) > 254 then raise exception 'That email doesn''t look right. Check it and try again.'; end if;
      if v_i.state <> 'sent' or v_i.email is distinct from v_email then
        update public.app_test_invites set state = 'waiting', way = null, email = v_email, answered_at = now(), sent_at = null, opened_at = null where user_id = v_me;
        -- Whoever asked has something to do now. Once: a corrected email is not news.
        if v_i.state <> 'waiting' and v_i.invited_by is distinct from v_me and v_i.invited_by is not null then
          insert into public.notifications (user_id, actor_id, kind) values (v_i.invited_by, v_me, 'test_yes');
        end if;
      end if;
    end if;
  elsif p_answer = 'later' then
    update public.app_test_invites set laters = least(laters + 1, 100) where user_id = v_me and state = 'asked';
  elsif p_answer in ('no', 'iphone') then
    update public.app_test_invites set state = p_answer, email = null, answered_at = now() where user_id = v_me and state in ('asked', 'no', 'iphone', 'off');
  elsif p_answer = 'off' then
    update public.app_test_invites set state = 'off', email = null, way = null, sent_at = null, opened_at = null, answered_at = now() where user_id = v_me;
  elsif p_answer = 'app' then
    -- An owner who tries it on their own account is asked on the website all the same.
    if v_i.invited_by = v_me then return public.my_test_invite(); end if;
    update public.app_test_invites set state = 'app', answered_at = now() where user_id = v_me and state = 'asked';
  elsif p_answer = 'opened' then
    update public.app_test_invites set opened_at = coalesce(opened_at, now()) where user_id = v_me and state = 'sent';
  elsif p_answer is distinct from 'seen' then
    raise exception 'Unknown answer';
  end if;
  update public.notifications set read_at = now() where user_id = v_me and kind in ('test_invite', 'test_link') and read_at is null;
  return public.my_test_invite();
end $$;

-- ================================================================ the owner
-- Asks one member. Someone who said no is never asked again; someone who took their email back or never answered can be.
create or replace function public.admin_test_invite(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_state text;
begin
  perform public.admin_need('emails');
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'That member was not found'; end if;
  insert into public.app_test_invites (user_id, invited_by) values (p_user, auth.uid()) on conflict (user_id) do nothing;
  if not found then
    select state into v_state from public.app_test_invites where user_id = p_user for update;
    -- An owner can try it on their own account as often as they like.
    if p_user = auth.uid() then v_state := 'off'; end if;
    if v_state = 'no' then raise exception 'They said no thanks, so ONUS won''t ask again'; end if;
    if v_state not in ('asked', 'off') then return v_state; end if;
    if exists (select 1 from public.app_test_invites where user_id = p_user and state = 'asked' and invited_at > now() - interval '7 days') then return 'asked'; end if;
    update public.app_test_invites set state = 'asked', laters = 0, email = null, way = null, answered_at = null, sent_at = null, opened_at = null, invited_by = auth.uid(), invited_at = now() where user_id = p_user;
  end if;
  insert into public.notifications (user_id, kind) values (p_user, 'test_invite');
  perform public.admin_log('test.invite', 'user', p_user::text, '{}'::jsonb);
  return 'asked';
end $$;

-- For the button on a member's page.
create or replace function public.admin_test_state(p_user uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('emails');
  return (select i.state from public.app_test_invites i where i.user_id = p_user);
end $$;

create or replace function public.admin_test_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('emails');
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' from public.app_test_settings s),
    'off', (select coalesce(jsonb_agg(o.email order by o.at), '[]') from public.app_test_off o),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', p.handle::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
        'state', i.state, 'email', i.email, 'way', i.way, 'laters', i.laters, 'invited_at', i.invited_at, 'answered_at', i.answered_at, 'sent_at', i.sent_at, 'opened_at', i.opened_at)
        order by i.state = 'waiting' desc, coalesce(i.answered_at, i.invited_at) desc), '[]')
      from public.app_test_invites i join public.profiles p on p.id = i.user_id));
end $$;

-- "Added, send the link": only to people who wait, so pressing it twice sends nothing twice. Says how many got it.
create or replace function public.admin_test_send(p_users uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_s public.app_test_settings; v_n integer;
begin
  perform public.admin_need('emails');
  select * into v_s from public.app_test_settings;
  if v_s.way = 'list' and v_s.list_link is null then raise exception 'Add the test link first, under How people get in'; end if;
  with sent as (
    update public.app_test_invites i set state = 'sent', way = v_s.way, sent_at = now(), email = case v_s.way when 'list' then i.email end
    where i.user_id = any (p_users) and i.state = 'waiting' returning i.user_id),
  back as (delete from public.app_test_off o using public.app_test_invites i where v_s.way = 'list' and i.user_id = any (p_users) and i.state = 'waiting' and o.email = i.email),
  told as (insert into public.notifications (user_id, kind) select user_id, 'test_link' from sent returning 1)
  select count(*) into v_n from told;
  if v_n > 0 then perform public.admin_log('test.send', 'test', 'android', jsonb_build_object('people', v_n)); end if;
  return v_n;
end $$;

-- They are off Google's list now, so ONUS forgets these emails.
create or replace function public.admin_test_taken_off(p_emails text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_need('emails');
  delete from public.app_test_off where email = any (p_emails);
end $$;

create or replace function public.admin_test_set(p_way text, p_list_link text, p_group_page text, p_group_link text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_need('emails');
  begin
    update public.app_test_settings set way = p_way, list_link = nullif(btrim(p_list_link), ''), group_page = nullif(btrim(p_group_page), ''), group_link = nullif(btrim(p_group_link), '');
  exception when check_violation then
    raise exception 'One of those links isn''t a Google Play test link or a Google Group page. The group way needs both of its links.';
  end;
  perform public.admin_log('test.settings', 'test', 'android', jsonb_build_object('way', p_way));
end $$;

do $$ declare f text; begin
  foreach f in array array['my_test_invite()', 'test_invite_answer(text, text)', 'admin_test_invite(uuid)', 'admin_test_state(uuid)', 'admin_test_list()', 'admin_test_send(uuid[])', 'admin_test_taken_off(text[])', 'admin_test_set(text, text, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop; end $$;
