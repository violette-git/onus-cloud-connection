-- Send a song to a friend, and tag people by name in comments (Dec 27 2026).
--
-- Songs: a private message can carry a song (messages.song_id). Only between people who follow each other, or to someone
-- who already wrote to you. The words are optional. Who sent what to whom stays readable by the two of them only: the
-- read rule on messages does not change. A song that is deleted or hidden leaves the message, without the song.
-- Tags: @name in a comment on a song or a post points at the account (comment_tags), so it survives a new handle, and
-- the person gets one alert. Blocked people can do neither, and social_prefs lets each person narrow both or turn them off.
-- Additive, safe to run twice. Undo: supabase/tests/send_songs_and_tags_undo.sql

-- ================================================================ what each person allows
create table if not exists public.social_prefs (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  songs_from text not null default 'friends' check (songs_from in ('friends', 'off')),
  tags_from text not null default 'anyone' check (tags_from in ('anyone', 'following', 'off')),
  updated_at timestamptz not null default now()
);
comment on table public.social_prefs is 'Who may send this person songs and tag them. No row means the defaults. Only its owner reads it.';
alter table public.social_prefs enable row level security;
revoke all on public.social_prefs from public, anon, authenticated;
grant select, insert, update on public.social_prefs to authenticated;
drop policy if exists "social prefs read own" on public.social_prefs;
create policy "social prefs read own" on public.social_prefs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "social prefs add own" on public.social_prefs;
create policy "social prefs add own" on public.social_prefs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "social prefs change own" on public.social_prefs;
create policy "social prefs change own" on public.social_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ================================================================ songs in messages
alter table public.messages add column if not exists song_id uuid references public.songs(id) on delete set null;
-- Stays true when the song is gone, so the message can say so.
alter table public.messages add column if not exists has_song boolean not null default false;
create index if not exists messages_song_idx on public.messages (song_id) where song_id is not null;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check check (char_length(body) <= 2000 and (has_song or char_length(body) >= 1));

-- Why this person can't get a song from that one, in words, or null when they can. Blocks are messages_refuse_blocked's.
create or replace function public.song_send_no(p_from uuid, p_to uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.social_prefs s where s.user_id = p_to and s.songs_from = 'off') then 'This person isn''t taking songs right now.'
    when exists (select 1 from public.follows a join public.follows b on b.follower_id = a.followee_id and b.followee_id = a.follower_id
                 where a.follower_id = p_from and a.followee_id = p_to) then null
    when exists (select 1 from public.messages m where m.sender_id = p_to and m.recipient_id = p_from) then null
    else 'You can send songs to people who follow you back.' end;
$$;
revoke all on function public.song_send_no(uuid, uuid) from public, anon, authenticated;

create or replace function public.messages_song_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_no text;
begin
  new.has_song := new.song_id is not null;
  if new.song_id is null then return new; end if;
  -- The counts below go by this time, so a sender can't choose it.
  new.created_at := now();
  if not exists (select 1 from public.songs s where s.id = new.song_id and s.hidden_at is null) then
    raise exception 'That song isn''t on ONUS right now.';
  end if;
  v_no := public.song_send_no(new.sender_id, new.recipient_id);
  if v_no is not null then raise exception '%', v_no; end if;
  -- One at a time for each sender, so many at once can't slip past the counts.
  perform pg_advisory_xact_lock(hashtextextended('song_send:' || new.sender_id::text, 0));
  if exists (select 1 from public.messages m where m.sender_id = new.sender_id and m.recipient_id = new.recipient_id
             and m.song_id = new.song_id and m.created_at > now() - interval '24 hours') then
    raise exception 'You already sent them this song today.';
  end if;
  if (select count(*) from public.messages m where m.sender_id = new.sender_id and m.recipient_id = new.recipient_id
      and m.has_song and m.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'That is a lot of songs for one person. Try again in an hour.';
  end if;
  if (select count(*) from public.messages m where m.sender_id = new.sender_id and m.has_song and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'You sent 30 songs this hour. Try again in a little while.';
  end if;
  return new;
end $$;
revoke all on function public.messages_song_guard() from public, anon, authenticated;
-- By name it runs after messages_refuse_blocked, so a block is what the sender hears about first.
create or replace trigger messages_song_guard before insert on public.messages
  for each row execute function public.messages_song_guard();

-- Sends one song to up to 10 people. One refusal doesn't stop the others. Runs as the caller, so the rules on messages hold.
create or replace function public.send_song(p_song uuid, p_to uuid[], p_note text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_note text := btrim(coalesce(p_note, '')); v_one uuid; v_sent jsonb := '[]'; v_no jsonb := '[]';
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_song is null or coalesce(cardinality(p_to), 0) = 0 then raise exception 'Pick who gets the song'; end if;
  if cardinality(p_to) > 10 then raise exception 'Pick 10 people at most'; end if;
  if char_length(v_note) > 500 then raise exception 'Keep the words under 500 characters'; end if;
  for v_one in select distinct x from unnest(p_to) x where x is not null and x <> v_uid loop
    begin
      insert into public.messages (sender_id, recipient_id, body, song_id) values (v_uid, v_one, v_note, p_song);
      v_sent := v_sent || to_jsonb(v_one);
    exception
      when raise_exception then v_no := v_no || jsonb_build_object('id', v_one, 'why', sqlerrm);
      when foreign_key_violation then v_no := v_no || jsonb_build_object('id', v_one, 'why', 'This person isn''t on ONUS.');
    end;
  end loop;
  return jsonb_build_object('sent', v_sent, 'refused', v_no);
end $$;
revoke all on function public.send_song(uuid, uuid[], text) from public, anon;
grant execute on function public.send_song(uuid, uuid[], text) to authenticated;

-- Who the signed-in person can send a song to: the people they talked to last come first, then by name.
create or replace function public.song_friends(p_song uuid default null)
returns table (id uuid, handle text, display_name text, avatar_url text, friend boolean, sent boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() uid),
  friends as (select a.followee_id pid from me join public.follows a on a.follower_id = me.uid
              join public.follows b on b.follower_id = a.followee_id and b.followee_id = me.uid),
  wrote as (select distinct m.sender_id pid from me join public.messages m on m.recipient_id = me.uid),
  everyone as (select pid from friends union select pid from wrote)
  select p.id, p.handle::text, p.display_name, p.avatar_url, exists (select 1 from friends f where f.pid = p.id),
    p_song is not null and exists (select 1 from public.messages m where m.sender_id = me.uid and m.recipient_id = p.id and m.song_id = p_song and m.created_at > now() - interval '24 hours')
  from me cross join everyone e join public.profiles p on p.id = e.pid
  where p.id <> me.uid and not public.collab_blocked(me.uid, p.id)
    and not exists (select 1 from public.social_prefs s where s.user_id = p.id and s.songs_from = 'off')
  order by (select max(m.created_at) from public.messages m where (m.sender_id = me.uid and m.recipient_id = p.id) or (m.sender_id = p.id and m.recipient_id = me.uid)) desc nulls last,
    lower(coalesce(nullif(p.display_name, ''), p.handle::text)), p.id
  limit 300;
$$;
revoke all on function public.song_friends(uuid) from public, anon;
grant execute on function public.song_friends(uuid) to authenticated;

-- ================================================================ tags in comments
create table if not exists public.comment_tags (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  handle text not null,
  primary key (comment_id, user_id)
);
create index if not exists comment_tags_user on public.comment_tags (user_id);
comment on table public.comment_tags is 'Who a comment names with an @. handle is what the comment says; the account is user_id. Written only by the trigger on comments.';
alter table public.comment_tags enable row level security;
revoke all on public.comment_tags from public, anon, authenticated;
grant select on public.comment_tags to anon, authenticated;
grant delete on public.comment_tags to authenticated;
-- Whoever can read the comment can read its tags, so a hidden comment hides them too.
drop policy if exists "comment tags read" on public.comment_tags;
create policy "comment tags read" on public.comment_tags for select to anon, authenticated using (exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "comment tags remove own" on public.comment_tags;
create policy "comment tags remove own" on public.comment_tags for delete to authenticated using (user_id = (select auth.uid()));

-- Goes with its comment, so a deleted comment takes its alert along.
alter table public.notifications add column if not exists comment_id uuid references public.comments(id) on delete cascade;
create index if not exists notifications_tag_idx on public.notifications (actor_id, created_at) where kind = 'tag';
create index if not exists notifications_comment_idx on public.notifications (comment_id) where comment_id is not null;
do $$
declare v_def text; v_vals text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_def is null then raise exception 'notifications_kind_check is missing'; end if;
  select array_agg(distinct w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read notifications_kind_check'; end if;
  if 'tag' = any (v_vals) then return; end if;
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', (select array_agg(w order by w) from unnest(v_vals || 'tag'::text) w));
end $$;

create or replace function public.may_tag(p_by uuid, p_who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_by <> p_who and not public.collab_blocked(p_by, p_who) and case coalesce((select s.tags_from from public.social_prefs s where s.user_id = p_who), 'anyone')
    when 'anyone' then true
    when 'following' then exists (select 1 from public.follows f where f.follower_id = p_who and f.followee_id = p_by)
    else false end;
$$;
revoke all on function public.may_tag(uuid, uuid) from public, anon, authenticated;

-- The same rule as src/lib/features/new/tags.ts: an @ that starts a word, then 3 to 24 letters, digits or _. The first 5 people count.
create or replace function public.comment_tag_people() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; v_owner uuid; v_parent uuid;
begin
  if position('@' in new.body) = 0 then return null; end if;
  if new.song_id is not null then select s.owner_id into v_owner from public.songs s where s.id = new.song_id;
  else select p.author_id into v_owner from public.posts p where p.id = new.post_id; end if;
  if new.parent_id is not null then select c.author_id into v_parent from public.comments c where c.id = new.parent_id; end if;
  for r in
    select p.id, w.name from (
      select (m.g)[2] as name, min(m.n) n from regexp_matches(new.body, '(^|[^A-Za-z0-9_@./])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])', 'g') with ordinality m(g, n) group by 1
    ) w join public.profiles p on lower(p.handle::text) = lower(w.name)
    where public.may_tag(new.author_id, p.id) order by w.n limit 5
  loop
    insert into public.comment_tags (comment_id, user_id, handle) values (new.id, r.id, r.name) on conflict do nothing;
    if not found then continue; end if;
    -- The song's artist, the post's author and the person answered already hear about this comment.
    continue when r.id is not distinct from v_owner or r.id is not distinct from v_parent;
    -- One waiting alert for each song or post, and never a stream of them.
    continue when exists (select 1 from public.notifications n where n.user_id = r.id and n.actor_id = new.author_id and n.kind = 'tag' and n.read_at is null
                          and n.song_id is not distinct from new.song_id and n.post_id is not distinct from new.post_id);
    continue when (select count(*) from public.notifications n where n.user_id = r.id and n.actor_id = new.author_id and n.kind = 'tag' and n.created_at > now() - interval '1 hour') >= 5;
    continue when (select count(*) from public.notifications n where n.actor_id = new.author_id and n.kind = 'tag' and n.created_at > now() - interval '1 hour') >= 40;
    insert into public.notifications (user_id, actor_id, kind, song_id, post_id, comment_id) values (r.id, new.author_id, 'tag', new.song_id, new.post_id, new.id);
  end loop;
  return null;
end $$;
revoke all on function public.comment_tag_people() from public, anon, authenticated;
create or replace trigger tag_people after insert on public.comments
  for each row execute function public.comment_tag_people();

-- The names offered while someone types after an @: people in this talk first, then friends, then the rest.
create or replace function public.tag_people(p_q text default '', p_song uuid default null, p_post uuid default null)
returns table (id uuid, handle text, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() uid, lower(left(btrim(coalesce(p_q, '')), 24)) q),
  here as (select c.author_id pid from public.comments c where (c.song_id = p_song or c.post_id = p_post) and c.hidden_at is null
           union select s.owner_id from public.songs s where s.id = p_song union select p.author_id from public.posts p where p.id = p_post)
  select p.id, p.handle::text, p.display_name, p.avatar_url
  from me cross join public.profiles p
  cross join lateral (select exists (select 1 from here h where h.pid = p.id) talk, exists (select 1 from public.follows f where f.follower_id = me.uid and f.followee_id = p.id) mine) k
  where me.uid is not null
    and case when me.q = '' then k.talk or k.mine else starts_with(lower(p.handle::text), me.q) or starts_with(lower(p.display_name), me.q) or position(' ' || me.q in lower(p.display_name)) > 0 end
    and public.may_tag(me.uid, p.id)
  order by k.talk desc, k.mine desc, starts_with(lower(p.handle::text), me.q) desc, lower(p.handle::text)
  limit 6;
$$;
revoke all on function public.tag_people(text, uuid, uuid) from public, anon;
grant execute on function public.tag_people(text, uuid, uuid) to authenticated;
