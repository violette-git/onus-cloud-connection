-- What waits for you, in one look (Dec 28 2026).
--
-- The counts on the bell, the inbox and the You tab, and the slip that drops in when something arrives while ONUS is open.
-- One call where there were two, so ONUS asks for less when it opens. It reads the caller's own messages and notifications
-- and nothing else, and writes nothing.
--   messages, notes   how many are unread (a quiet group doesn't count)
--   from              the last two people or groups with something unread, for the tile on You
--   kinds             which kinds of notification are unread
--   news              what arrived after p_since, oldest first, at most 12. Empty without p_since.
-- Additive, safe to run twice. Needs 20261228000000. Undo: supabase/tests/whats_waiting_undo.sql

create or replace function public.whats_waiting(p_since timestamptz default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id, greatest(p_since, now() - interval '1 day') as since),
  -- Not materialized: the counts never read a word, only the newest few rows do.
  mail as not materialized (
    select m.id, m.created_at, m.sender_id, null::uuid as group_id, m.body, m.has_song, m.song_id
    from public.messages m, me where m.recipient_id = me.id and m.read_at is null
    union all
    select u.id, u.created_at, u.sender_id, u.group_id, u.body, u.has_song, u.song_id
    from me join public.group_people g on g.user_id = me.id and g.state = 'in' and not g.quiet
      join public.group_messages u on u.group_id = g.group_id and u.what = 'say' and u.hidden_at is null and u.created_at > g.seen_at and u.sender_id <> me.id
    where u.sender_id <> all (public.blocked_with(me.id))
  ),
  notes as not materialized (select n.* from public.notifications n, me where n.user_id = me.id and n.read_at is null),
  talks as (select coalesce(x.group_id, x.sender_id) as id, max(x.created_at) as at, bool_or(x.group_id is not null) as is_group from mail x group by 1 order by 2 desc limit 2),
  fresh as (
    (select x.created_at as at, jsonb_build_object('id', x.id, 'kind', case when x.group_id is null then 'message' else 'group_message' end, 'created_at', x.created_at,
        'actor', public.together_person(x.sender_id), 'body', left(x.body, 160), 'has_song', x.has_song,
        'song_title', (select s.title from public.songs s where s.id = x.song_id),
        'group_id', x.group_id, 'group_name', (select g.name from public.message_groups g where g.id = x.group_id)) as item
      from mail x, me where x.created_at > me.since order by x.created_at desc limit 12)
    union all
    (select n.created_at, to_jsonb(n) || jsonb_build_object('actor', public.together_person(n.actor_id), 'song_title', (select s.title from public.songs s where s.id = n.song_id))
      from notes n, me where n.created_at > me.since order by n.created_at desc limit 12)
  )
  select jsonb_build_object(
    'at', now(),
    'messages', (select public.messages_waiting()),
    'notes', (select count(*) from notes),
    'from', (select coalesce(jsonb_agg(case when t.is_group then (select coalesce(g.name, 'A group') from public.message_groups g where g.id = t.id)
        else (select coalesce(nullif(p.display_name, ''), p.handle::text) from public.profiles p where p.id = t.id) end order by t.at desc), '[]') from talks t),
    'kinds', (select coalesce(jsonb_agg(distinct n.kind), '[]') from notes n),
    'news', case when p_since is null then '[]'::jsonb else (select coalesce(jsonb_agg(f.item order by f.at), '[]') from (select * from fresh order by at desc limit 12) f) end
  ) from me where me.id is not null;
$$;
revoke all on function public.whats_waiting(timestamptz) from public, anon;
grant execute on function public.whats_waiting(timestamptz) to authenticated;
comment on function public.whats_waiting(timestamptz) is 'The caller''s unread counts, and what arrived since p_since, for the counts and the slip inside ONUS.';
