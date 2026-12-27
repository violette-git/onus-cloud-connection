-- Group messages (Dec 27 2026).
--
-- A few friends in one conversation, words and songs. The person who starts a group adds people who follow them back, and
-- can take people out. Anyone can leave, and someone who left can't be put back in. New people see what is said from the
-- moment they joined. Two people with a block between them never see each other's messages, and can't be put in one group.
-- Nobody outside the group can read it: the tables are closed, everything goes through the group_ functions. A moderator
-- sees a message only when someone in the group reports it.
-- Additive, safe to run twice. Needs 20261227230000. Undo: supabase/tests/group_messages_undo.sql

create table if not exists public.message_groups (
  id uuid primary key default gen_random_uuid(),
  name text check (name is null or char_length(name) between 1 and 60),
  owner_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.group_people (
  group_id uuid not null references public.message_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  state text not null default 'in' check (state in ('in', 'left')),
  quiet boolean not null default false,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_people_user on public.group_people (user_id) where state = 'in';
create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.message_groups(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  what text not null default 'say' check (what in ('say', 'in', 'out', 'name')),
  about_id uuid references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  song_id uuid references public.songs(id) on delete set null,
  has_song boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  hidden_at timestamptz,
  check (what <> 'say' or has_song or char_length(body) >= 1)
);
create index if not exists group_messages_talk on public.group_messages (group_id, created_at desc);
create index if not exists group_messages_sender on public.group_messages (sender_id, created_at desc);
create index if not exists group_messages_song on public.group_messages (song_id) where song_id is not null;
comment on table public.group_messages is 'What is said in groups. what: say = a message, in/out = about_id joined or left, name = the group got the name in body.';
do $$ declare t text; begin
  foreach t in array array['message_groups', 'group_people', 'group_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

alter table public.notifications add column if not exists group_id uuid references public.message_groups(id) on delete cascade;
create index if not exists notifications_group_idx on public.notifications (group_id) where group_id is not null;
select public.notification_kinds_add('{group_in}');

-- ================================================================ inside
-- The caller, when they are in the group.
create or replace function public.group_me(p_group uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  if not exists (select 1 from public.group_people g where g.group_id = p_group and g.user_id = v_uid and g.state = 'in') then raise exception 'You''re not in this group'; end if;
  return v_uid;
end $$;
revoke all on function public.group_me(uuid) from public, anon, authenticated;

create or replace function public.blocked_with(p_who uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(case when b.blocker_id = p_who then b.blocked_id else b.blocker_id end), '{}') from public.blocks b where b.blocker_id = p_who or b.blocked_id = p_who;
$$;
revoke all on function public.blocked_with(uuid) from public, anon, authenticated;

create or replace function public.group_put_in(p_group uuid, p_by uuid, p_who uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_one uuid; v_why text; v_in jsonb := '[]'; v_no jsonb := '[]';
begin
  for v_one in select distinct x from unnest(p_who) x where x is not null and x <> p_by loop
    v_why := case
      when public.collab_blocked(p_by, v_one) or not exists (select 1 from public.profiles p where p.id = v_one)
        or exists (select 1 from public.group_people g where g.group_id = p_group and g.state = 'in' and public.collab_blocked(g.user_id, v_one)) then 'This person can''t join this group.'
      when not public.friends_both(p_by, v_one) then 'You can add people who follow you back.'
      when exists (select 1 from public.social_prefs s where s.user_id = v_one and s.together_from = 'off') then 'This person isn''t joining groups right now.'
      when exists (select 1 from public.group_people g where g.group_id = p_group and g.user_id = v_one and g.state = 'in') then 'They are in already.'
      when exists (select 1 from public.group_people g where g.group_id = p_group and g.user_id = v_one) then 'They left this group, so they can''t be added again.'
      when (select count(*) from public.group_people g where g.group_id = p_group and g.state = 'in') >= 20 then 'A group has room for 20 people.' end;
    if v_why is not null then v_no := v_no || jsonb_build_object('id', v_one, 'why', v_why); continue; end if;
    insert into public.group_people (group_id, user_id) values (p_group, v_one);
    insert into public.group_messages (group_id, sender_id, what, about_id) values (p_group, p_by, 'in', v_one);
    insert into public.notifications (user_id, actor_id, kind, group_id)
      select v_one, p_by, 'group_in', p_group where (select count(*) from public.notifications n where n.user_id = v_one and n.actor_id = p_by and n.kind = 'group_in' and n.created_at > now() - interval '1 hour') < 3;
    v_in := v_in || to_jsonb(v_one);
  end loop;
  return jsonb_build_object('id', p_group, 'added', v_in, 'refused', v_no);
end $$;
revoke all on function public.group_put_in(uuid, uuid, uuid[]) from public, anon, authenticated;

-- An empty group goes. A group whose starter is gone passes to whoever has been in it longest.
create or replace function public.group_tidy() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_next uuid;
begin
  if tg_op = 'UPDATE' and new.state = 'in' then return null; end if;
  if exists (select 1 from public.message_groups m join public.group_people g on g.group_id = m.id and g.user_id = m.owner_id and g.state = 'in' where m.id = old.group_id) then return null; end if;
  select g.user_id into v_next from public.group_people g join public.profiles p on p.id = g.user_id where g.group_id = old.group_id and g.state = 'in' order by g.joined_at, g.user_id limit 1;
  if v_next is null then delete from public.message_groups where id = old.group_id;
  else update public.message_groups set owner_id = v_next where id = old.group_id; end if;
  return null;
end $$;
revoke all on function public.group_tidy() from public, anon, authenticated;
create or replace trigger group_tidy after update of state or delete on public.group_people
  for each row execute function public.group_tidy();

-- ================================================================ starting and looking after a group
create or replace function public.group_start(p_who uuid[], p_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_name text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')), ''); v_id uuid; v_out jsonb;
begin
  if coalesce(cardinality(p_who), 0) = 0 then raise exception 'Pick who is in the group'; end if;
  if cardinality(p_who) > 19 then raise exception 'A group has room for 20 people'; end if;
  if char_length(v_name) > 60 then raise exception 'Keep the name under 60 characters'; end if;
  perform pg_advisory_xact_lock(hashtextextended('group_start:' || v_uid::text, 0));
  if (select count(*) from public.message_groups m where m.owner_id = v_uid and m.created_at > now() - interval '24 hours') >= 10 then raise exception 'You started 10 groups today. Try again tomorrow'; end if;
  insert into public.message_groups (name, owner_id) values (v_name, v_uid) returning id into v_id;
  insert into public.group_people (group_id, user_id) values (v_id, v_uid);
  v_out := public.group_put_in(v_id, v_uid, p_who);
  if jsonb_array_length(v_out -> 'added') = 0 then raise exception '%', coalesce(v_out #>> '{refused,0,why}', 'Pick who is in the group'); end if;
  return v_out;
end $$;
revoke all on function public.group_start(uuid[], text) from public, anon;
grant execute on function public.group_start(uuid[], text) to authenticated;

create or replace function public.group_owner(p_group uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_me(p_group);
begin
  perform 1 from public.message_groups m where m.id = p_group and m.owner_id = v_uid for update;
  if not found then raise exception 'Only the person who looks after the group can do that'; end if;
  return v_uid;
end $$;
revoke all on function public.group_owner(uuid) from public, anon, authenticated;

create or replace function public.group_add(p_group uuid, p_who uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_owner(p_group);
begin
  if coalesce(cardinality(p_who), 0) = 0 then raise exception 'Pick who to add'; end if;
  if cardinality(p_who) > 19 then raise exception 'A group has room for 20 people'; end if;
  return public.group_put_in(p_group, v_uid, p_who);
end $$;
revoke all on function public.group_add(uuid, uuid[]) from public, anon;
grant execute on function public.group_add(uuid, uuid[]) to authenticated;

-- Without p_who the caller leaves for good. With it, the owner takes that person out.
create or replace function public.group_leave(p_group uuid, p_who uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_me(p_group);
begin
  if p_who is null or p_who = v_uid then
    insert into public.group_messages (group_id, sender_id, what, about_id) values (p_group, v_uid, 'out', v_uid);
    update public.group_people g set state = 'left' where g.group_id = p_group and g.user_id = v_uid;
    delete from public.notifications n where n.user_id = v_uid and n.group_id = p_group;
    return;
  end if;
  perform public.group_owner(p_group);
  delete from public.group_people g where g.group_id = p_group and g.user_id = p_who and g.state = 'in';
  if not found then raise exception 'They are not in this group'; end if;
  insert into public.group_messages (group_id, sender_id, what, about_id) values (p_group, v_uid, 'out', p_who);
  delete from public.notifications n where n.user_id = p_who and n.group_id = p_group;
end $$;
revoke all on function public.group_leave(uuid, uuid) from public, anon;
grant execute on function public.group_leave(uuid, uuid) to authenticated;

create or replace function public.group_rename(p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_owner(p_group); v_name text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if char_length(v_name) > 60 then raise exception 'Keep the name under 60 characters'; end if;
  if v_name is not distinct from (select m.name from public.message_groups m where m.id = p_group) then return; end if;
  if (select count(*) from public.group_messages g where g.group_id = p_group and g.what = 'name' and g.created_at > now() - interval '1 hour') >= 5 then raise exception 'That is a lot of names. Try again in an hour'; end if;
  update public.message_groups set name = v_name where id = p_group;
  insert into public.group_messages (group_id, sender_id, what, body) values (p_group, v_uid, 'name', coalesce(v_name, ''));
end $$;
revoke all on function public.group_rename(uuid, text) from public, anon;
grant execute on function public.group_rename(uuid, text) to authenticated;

-- Quiet: the group doesn't count as unread and sends no phone alerts.
create or replace function public.group_quiet(p_group uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_me(p_group);
begin
  update public.group_people g set quiet = coalesce(p_on, false) where g.group_id = p_group and g.user_id = v_uid;
end $$;
revoke all on function public.group_quiet(uuid, boolean) from public, anon;
grant execute on function public.group_quiet(uuid, boolean) to authenticated;

-- ================================================================ talking
create or replace function public.group_say(p_group uuid, p_body text default null, p_song uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_me(p_group); v_body text := btrim(coalesce(p_body, ''), E' \t\r\n'); v_id uuid;
begin
  if v_body = '' and p_song is null then raise exception 'Write something first'; end if;
  if char_length(v_body) > 2000 then raise exception 'Keep messages under 2000 characters.'; end if;
  if p_song is not null and not exists (select 1 from public.songs s where s.id = p_song and s.hidden_at is null) then raise exception 'That song isn''t on ONUS right now.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('group_say:' || v_uid::text, 0));
  if (select count(*) from public.group_messages m where m.sender_id = v_uid and m.what = 'say' and m.created_at > now() - interval '10 seconds') >= 6 then raise exception 'That was quick. Wait a few seconds'; end if;
  if p_song is not null and (select count(*) from public.group_messages m where m.sender_id = v_uid and m.has_song and m.created_at > now() - interval '1 hour') >= 30 then raise exception 'You sent 30 songs this hour. Try again in a little while.'; end if;
  insert into public.group_messages (group_id, sender_id, body, song_id, has_song) values (p_group, v_uid, v_body, p_song, p_song is not null) returning id into v_id;
  update public.group_people g set seen_at = clock_timestamp() where g.group_id = p_group and g.user_id = v_uid;
  return v_id;
end $$;
revoke all on function public.group_say(uuid, text, uuid) from public, anon;
grant execute on function public.group_say(uuid, text, uuid) to authenticated;

-- The group with its people and its last 200 messages, or with p_after only what came since (a few seconds overlap, so
-- nothing slips between two looks). Looking marks it as seen.
create or replace function public.group_look(p_group uuid, p_after timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.group_me(p_group); v_no uuid[] := public.blocked_with(v_uid); v_out jsonb;
begin
  with me as (select g.joined_at, g.quiet from public.group_people g where g.group_id = p_group and g.user_id = v_uid),
  last as (select m.* from public.group_messages m, me where m.group_id = p_group and m.created_at >= me.joined_at - interval '1 second' and (p_after is null or m.created_at > p_after - interval '5 seconds')
           and m.sender_id <> all (v_no) and (m.about_id is null or m.about_id <> all (v_no)) order by m.created_at desc, m.id limit 200)
  select jsonb_build_object(
    'group', (select jsonb_build_object('id', m.id, 'name', m.name, 'owner_id', m.owner_id, 'quiet', (select quiet from me), 'blocked', exists (select 1 from public.group_people g where g.group_id = m.id and g.state = 'in' and g.user_id = any (v_no))) from public.message_groups m where m.id = p_group),
    'people', (select jsonb_agg(public.together_person(g.user_id) order by g.user_id <> m.owner_id, g.joined_at, g.user_id) from public.group_people g join public.message_groups m on m.id = g.group_id where g.group_id = p_group and g.state = 'in'),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'what', l.what, 'sender', public.together_person(l.sender_id), 'about', case when l.about_id is not null then public.together_person(l.about_id) end,
        'body', case when l.hidden_at is null then l.body else '' end, 'hidden', l.hidden_at is not null, 'has_song', l.has_song and l.hidden_at is null, 'song', case when l.song_id is not null and l.hidden_at is null then public.feed_song(l.song_id) -> 'song' end, 'created_at', l.created_at) order by l.created_at, l.id), '[]') from last l))
  into v_out;
  update public.group_people g set seen_at = now() where g.group_id = p_group and g.user_id = v_uid
    and exists (select 1 from public.group_messages m where m.group_id = p_group and m.created_at > g.seen_at);
  update public.notifications n set read_at = now() where n.user_id = v_uid and n.group_id = p_group and n.read_at is null;
  return v_out;
end $$;
revoke all on function public.group_look(uuid, timestamptz) from public, anon;
grant execute on function public.group_look(uuid, timestamptz) to authenticated;

-- The caller's groups for the inbox, the one with the newest message first.
create or replace function public.group_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as materialized (select auth.uid() uid, public.blocked_with(auth.uid()) no)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'owner_id', m.owner_id, 'quiet', g.quiet, 'at', coalesce(l.created_at, m.created_at),
      'count', (select count(*) from public.group_people y where y.group_id = m.id and y.state = 'in'),
      'people', (select coalesce(jsonb_agg(public.together_person(z.user_id)), '[]') from (select y.user_id from public.group_people y where y.group_id = m.id and y.state = 'in' and y.user_id <> me.uid order by y.joined_at, y.user_id limit 4) z),
      'last', case when l.id is not null then jsonb_build_object('what', l.what, 'body', left(l.body, 160), 'has_song', l.has_song, 'hidden', l.hidden_at is not null, 'sender', public.together_person(l.sender_id), 'about', case when l.about_id is not null then public.together_person(l.about_id) end, 'created_at', l.created_at) end,
      'unread', (select count(*) from public.group_messages u where u.group_id = m.id and u.what = 'say' and u.created_at > g.seen_at and u.sender_id <> me.uid and u.sender_id <> all (me.no))
    ) order by coalesce(l.created_at, m.created_at) desc), '[]')
  from me join public.group_people g on g.user_id = me.uid and g.state = 'in' join public.message_groups m on m.id = g.group_id
  left join lateral (select x.* from public.group_messages x where x.group_id = m.id and x.created_at >= g.joined_at - interval '1 second' and x.sender_id <> all (me.no) and (x.about_id is null or x.about_id <> all (me.no)) order by x.created_at desc, x.id limit 1) l on true;
$$;
revoke all on function public.group_list() from public, anon;
grant execute on function public.group_list() to authenticated;

-- The dot on Messages: unread messages from people and from groups that are not quiet, in one number.
create or replace function public.messages_waiting() returns integer
language sql stable security definer set search_path = '' as $$
  select ((select count(*) from public.messages m where m.recipient_id = auth.uid() and m.read_at is null)
    + (select count(*) from public.group_people g join public.group_messages u on u.group_id = g.group_id and u.what = 'say' and u.created_at > g.seen_at and u.sender_id <> g.user_id
       where g.user_id = auth.uid() and g.state = 'in' and not g.quiet and u.sender_id <> all (public.blocked_with(g.user_id))))::int;
$$;
revoke all on function public.messages_waiting() from public, anon;
grant execute on function public.messages_waiting() to authenticated;

-- People who follow each other with the caller, for a new group (p_group null) or one they look after.
create or replace function public.group_friends(p_group uuid default null)
returns table (id uuid, handle text, display_name text, avatar_url text, state text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle::text, p.display_name, p.avatar_url, (select g.state from public.group_people g where g.group_id = p_group and g.user_id = p.id)
  from public.follows a join public.follows b on b.follower_id = a.followee_id and b.followee_id = a.follower_id join public.profiles p on p.id = a.followee_id
  where a.follower_id = auth.uid() and (p_group is null or exists (select 1 from public.message_groups m where m.id = p_group and m.owner_id = auth.uid()))
    and not public.collab_blocked(auth.uid(), p.id) and not exists (select 1 from public.social_prefs s where s.user_id = p.id and s.together_from = 'off')
  order by lower(coalesce(nullif(p.display_name, ''), p.handle::text)), p.id limit 300;
$$;
revoke all on function public.group_friends(uuid) from public, anon;
grant execute on function public.group_friends(uuid) to authenticated;

-- ================================================================ reports
select public.report_kinds_add('{group_message}');

create or replace function public.group_report(p_message uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_group uuid;
begin
  select m.group_id into v_group from public.group_messages m where m.id = p_message and m.what = 'say';
  if v_group is null then raise exception 'That is gone already'; end if;
  perform public.group_me(v_group);
  if exists (select 1 from public.reports r where r.reporter_id = v_uid and r.target_type = 'group_message' and r.target_id = p_message) then return; end if;
  if (select count(*) from public.reports r where r.reporter_id = v_uid and r.created_at > now() - interval '1 hour') >= 20 then raise exception 'That is a lot of reports in an hour. Try again later'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason) values (v_uid, 'group_message', p_message, coalesce(nullif(btrim(left(p_reason, 500)), ''), 'Reported from the group'));
end $$;
revoke all on function public.group_report(uuid, text) from public, anon;
grant execute on function public.group_report(uuid, text) to authenticated;

-- Nobody reports a message of a group they are not in, whichever door they use.
create or replace function public.reports_group_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.group_messages m join public.group_people g on g.group_id = m.group_id and g.user_id = new.reporter_id and g.state = 'in' where m.id = new.target_id) then raise exception 'That is gone already'; end if;
  return new;
end $$;
revoke all on function public.reports_group_guard() from public, anon, authenticated;
create or replace trigger reports_group_guard before insert on public.reports
  for each row when (new.target_type = 'group_message') execute function public.reports_group_guard();

-- The moderators' list shows a reported group message and a reported playlist's name, and can hide the message. The two
-- functions are changed in place, at lines that must be there, so nothing else in them can go back to an older version.
do $$
declare r record; v_def text;
begin
  perform set_config('check_function_bodies', 'off', true);
  for r in select * from (values
    ('admin_mod_data', $a$from public.swap_reviews sr where sr.id = g.target_id) end, initcap($a$,
      $a$from public.swap_reviews sr where sr.id = g.target_id) when g.target_type = 'group_message' then (select left(coalesce(nullif(gm.body, ''), 'A song'), 1300) from public.group_messages gm where gm.id = g.target_id) when g.target_type = 'playlist' then (select 'Playlist: ' || pl.title from public.playlists pl where pl.id = g.target_id) end, initcap($a$),
    ('admin_mod_data', $a$(select sr.reviewer_id from public.swap_reviews sr where sr.id = g.target_id) end end as author_id$a$,
      $a$(select sr.reviewer_id from public.swap_reviews sr where sr.id = g.target_id) when g.target_type = 'group_message' then (select gm.sender_id from public.group_messages gm where gm.id = g.target_id) when g.target_type = 'playlist' then (select pl.owner_id from public.playlists pl where pl.id = g.target_id) end end as author_id$a$),
    ('admin_mod_data', $a$else false end as hidden$a$,
      $a$else coalesce((select gm.hidden_at is not null from public.group_messages gm where gm.id = g.target_id), false) end as hidden$a$),
    ('admin_mod_resolve', $a$if p_action in ('hide','unhide') and p_kind in ('profile','other')$a$,
      $a$if p_action in ('hide','unhide') and p_kind in ('profile','other') and not (p_kind = 'other' and exists (select 1 from public.group_messages gm where gm.id = p_target))$a$),
    ('admin_mod_resolve', $a$if p_action in ('hide','unhide') then
    if p_kind = 'song' then$a$, $a$if p_action in ('hide','unhide') then
    if p_kind = 'other' then
      update public.group_messages set hidden_at = case when p_action = 'hide' then now() end where id = p_target;
    elsif p_kind = 'song' then$a$)) x(f, old, new)
  loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.f;
    if position(r.new in v_def) > 0 then continue; end if;
    if position(r.old in v_def) = 0 then raise exception '% has changed, look at it first: %', r.f, r.old; end if;
    execute replace(v_def, r.old, r.new);
  end loop;
end $$;
