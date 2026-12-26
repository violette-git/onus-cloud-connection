-- Blocking someone works everywhere on ONUS, not only for collab asks (Google Play asks for this in any app
-- where members can message each other and post in public).
--
-- When you block a person:
--   * neither of you can send the other a private message (what was sent before stays, so it can be reported)
--   * you no longer see their posts, comments, forum topics and replies, collab posts and replies, song requests
--     or pitches
--   * nothing they do makes a notification for you, and the ones you had from them are hidden
-- Chat rooms already hide them in the page, and collab asks and alerts already stop (20261221062000).
-- Their songs stay: the radio plays the same song for everyone. The person gets no notice. Unblocking brings
-- everything back, because nothing is deleted.
--
-- Additive: two functions, two triggers and read rules that only ever hide rows from the person who blocked.
-- Safe to run twice. Undo: supabase/tests/blocking_undo.sql

-- Who the signed-in person blocked. Asked once per query by the rules below.
create or replace function public.my_blocks() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(b.blocked_id), '{}'::uuid[]) from public.blocks b where b.blocker_id = auth.uid()
$$;
revoke all on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;
comment on function public.my_blocks() is 'Ids of the people the signed-in person blocked. Used by the "blocked hidden" read rules.';

do $$
declare r record;
begin
  for r in
    select * from (values
      ('posts', 'author_id'), ('comments', 'author_id'),
      ('forum_topics', 'author_id'), ('forum_replies', 'author_id'),
      ('collab_posts', 'author_id'), ('collab_replies', 'author_id'),
      ('song_requests', 'requester_id'), ('request_pitches', 'creator_id'),
      ('notifications', 'actor_id')
    ) as t(tbl, who)
  loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.tbl and policyname = 'blocked hidden') then
      -- a row without a person (a notification from ONUS itself) is never hidden
      execute format(
        'create policy "blocked hidden" on public.%I as restrictive for select to authenticated using (%I is null or %I <> all ((select public.my_blocks())::uuid[]))',
        r.tbl, r.who, r.who);
    end if;
  end loop;
end $$;

create or replace function public.messages_refuse_blocked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.blocks b where b.blocker_id = new.sender_id and b.blocked_id = new.recipient_id) then
    raise exception 'You blocked this person. Unblock them to send a message.';
  end if;
  if exists (select 1 from public.blocks b where b.blocker_id = new.recipient_id and b.blocked_id = new.sender_id) then
    raise exception 'This person isn''t taking messages from you.';
  end if;
  return new;
end $$;
revoke all on function public.messages_refuse_blocked() from public, anon, authenticated;
create or replace trigger messages_refuse_blocked before insert on public.messages
  for each row execute function public.messages_refuse_blocked();

create or replace function public.notifications_skip_blocked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id is not null
     and exists (select 1 from public.blocks b where b.blocker_id = new.user_id and b.blocked_id = new.actor_id) then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.notifications_skip_blocked() from public, anon, authenticated;
create or replace trigger notifications_skip_blocked before insert on public.notifications
  for each row execute function public.notifications_skip_blocked();
