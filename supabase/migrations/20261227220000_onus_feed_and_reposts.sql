-- A fuller home feed, and passing a song on (Dec 27 2026).
--
-- Reposts: a post with is_repost passes someone else's song on to the followers, with or without words. It is a post, so
-- likes, comments, reports, hiding and blocks already work on it. One per person per song, never your own song.
-- Feed: home_feed_items answers posts, reposts, new songs, likes and playlists of the people you follow, with everything
-- the page draws, in one request. Songs and likes of one person on one day are one entry.
-- Likes in the feed are for signed-in followers only, and each person can keep theirs out (social_prefs.likes_in_feed).
-- Additive, safe to run twice. Needs 20261227210000. Undo: supabase/tests/feed_and_reposts_undo.sql

-- ================================================================ reposts
alter table public.posts add column if not exists is_repost boolean not null default false;
alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check check (char_length(body) <= 2000 and (is_repost or char_length(body) >= 1));
create unique index if not exists posts_repost_once on public.posts (author_id, song_id) where is_repost;

create or replace function public.posts_repost_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if tg_op = 'UPDATE' then
    -- A repost stays one, of the same song. The song going away is the one change it follows (posts_repost_gone).
    new.is_repost := old.is_repost;
    if new.is_repost then
      if new.song_id is not null then new.song_id := old.song_id; end if;
      new.body := btrim(new.body);
      if char_length(new.body) > 500 then raise exception 'Keep the words under 500 characters'; end if;
    end if;
    return new;
  end if;
  if not new.is_repost then return new; end if;
  select s.owner_id into v_owner from public.songs s where s.id = new.song_id and s.hidden_at is null;
  if v_owner is null then raise exception 'That song isn''t on ONUS right now.'; end if;
  if v_owner = new.author_id then raise exception 'That''s your own song. Write a post about it instead.'; end if;
  if public.collab_blocked(new.author_id, v_owner) then raise exception 'You can''t repost this artist''s songs.'; end if;
  new.body := btrim(new.body);
  if char_length(new.body) > 500 then raise exception 'Keep the words under 500 characters'; end if;
  if exists (select 1 from public.posts p where p.author_id = new.author_id and p.song_id = new.song_id and p.is_repost) then
    raise exception 'You already reposted this song.';
  end if;
  if (select count(*) from public.posts p where p.author_id = new.author_id and p.is_repost and p.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That is 20 reposts this hour. Try again in a little while.';
  end if;
  return new;
end $$;
revoke all on function public.posts_repost_guard() from public, anon, authenticated;
create or replace trigger posts_repost_guard before insert or update on public.posts
  for each row execute function public.posts_repost_guard();

-- A repost without its song says nothing, so it goes with it.
create or replace function public.posts_repost_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.posts where id = new.id;
  return null;
end $$;
revoke all on function public.posts_repost_gone() from public, anon, authenticated;
create or replace trigger posts_repost_gone after update of song_id on public.posts
  for each row when (new.is_repost and new.song_id is null) execute function public.posts_repost_gone();

-- The kinds of alert this file and the next ones add, one helper so each can be run twice. Kept out of reach of the API.
create or replace function public.notification_kinds_add(p_kinds text[]) returns void
language plpgsql set search_path = '' as $$
declare v_def text; v_vals text[];
begin
  select pg_catalog.pg_get_constraintdef(c.oid) into v_def from pg_catalog.pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  v_vals := string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',');
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read notifications_kind_check'; end if;
  if v_vals @> p_kinds then return; end if;
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', (select array_agg(distinct w order by w) from unnest(v_vals || p_kinds) w));
end $$;
revoke all on function public.notification_kinds_add(text[]) from public, anon, authenticated;
select public.notification_kinds_add('{repost}');

-- The artist hears about it once a week at most for the same person and song, so taking it back and again is quiet.
create or replace function public.posts_repost_tell() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, actor_id, kind, song_id, post_id)
  select s.owner_id, new.author_id, 'repost', new.song_id, new.id from public.songs s
  where s.id = new.song_id and s.owner_id <> new.author_id
    and not exists (select 1 from public.notifications n where n.user_id = s.owner_id and n.actor_id = new.author_id and n.kind = 'repost' and n.song_id = new.song_id and n.created_at > now() - interval '7 days');
  return null;
end $$;
revoke all on function public.posts_repost_tell() from public, anon, authenticated;
create or replace trigger posts_repost_tell after insert on public.posts
  for each row when (new.is_repost) execute function public.posts_repost_tell();

-- For the repost box on a song: how many passed it on, and the caller's own.
create or replace function public.repost_look(p_song uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'count', (select count(*) from public.posts p where p.song_id = p_song and p.is_repost and p.hidden_at is null),
    'mine', (select jsonb_build_object('id', p.id, 'body', p.body, 'created_at', p.created_at) from public.posts p where p.song_id = p_song and p.is_repost and p.author_id = (select auth.uid())));
$$;
revoke all on function public.repost_look(uuid) from public, anon;
grant execute on function public.repost_look(uuid) to authenticated;

-- ================================================================ whose likes show
alter table public.social_prefs add column if not exists likes_in_feed boolean not null default true;

create or replace function public.feed_likes_shown(p_who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.likes_in_feed from public.social_prefs s where s.user_id = p_who), true);
$$;
revoke all on function public.feed_likes_shown(uuid) from public, anon;
grant execute on function public.feed_likes_shown(uuid) to authenticated;

-- ================================================================ the feed
create index if not exists song_likes_user_day on public.song_likes (user_id, created_at desc);

-- A song as the pages draw it, for the caller. Null when the caller can't see it.
create or replace function public.feed_song(p_song uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'song', (to_jsonb(s) - 'hidden_at' - 'hidden_by' - 'hidden_reason') || jsonb_build_object('owner', (select jsonb_build_object('id', o.id, 'handle', o.handle::text, 'display_name', o.display_name, 'avatar_url', o.avatar_url) from public.profiles o where o.id = s.owner_id)),
    'stats', (select to_jsonb(x) from public.song_stats x where x.song_id = s.id),
    'liked', exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = (select auth.uid())))
  from public.songs s where s.id = p_song and s.hidden_at is null;
$$;
revoke all on function public.feed_song(uuid) from public, anon;
grant execute on function public.feed_song(uuid) to authenticated;

-- Runs as the caller, so hidden posts and blocked people stay out by the tables' own rules.
create or replace function public.home_feed_items(p_before timestamptz default null, p_limit integer default 20) returns jsonb
language sql stable set search_path = '' as $$
  with me as materialized (select (select auth.uid()) uid, (select public.my_blocks()) no),
  who as materialized (
    select f.followee_id pid from me join public.follows f on f.follower_id = me.uid where f.followee_id <> all (me.no)
    union select uid from me where uid is not null),
  ev as (
    select case when p.is_repost then 'repost' else 'post' end kind, p.author_id actor, p.created_at at, p.id::text k, array[p.id] ids, 1::bigint n
      from who join public.posts p on p.author_id = who.pid left join public.songs s on s.id = p.song_id cross join me
      where p.hidden_at is null and (p_before is null or p.created_at < p_before) and (not p.is_repost or (s.id is not null and s.hidden_at is null and s.owner_id <> all (me.no)))
    union all
    select 'songs', s.owner_id, max(s.created_at), 'songs:' || s.owner_id || ':' || (s.created_at at time zone 'America/Chicago')::date, (array_agg(s.id order by s.created_at desc, s.id))[1:3], count(*)
      from who join public.songs s on s.owner_id = who.pid where s.hidden_at is null and s.created_at > now() - interval '180 days'
      group by s.owner_id, (s.created_at at time zone 'America/Chicago')::date
    union all
    select 'likes', l.user_id, max(l.created_at), 'likes:' || l.user_id || ':' || (l.created_at at time zone 'America/Chicago')::date, (array_agg(s.id order by l.created_at desc, s.id))[1:3], count(*)
      from me join who on who.pid <> me.uid and public.feed_likes_shown(who.pid) join public.song_likes l on l.user_id = who.pid
      join public.songs s on s.id = l.song_id and s.hidden_at is null and s.owner_id <> l.user_id and s.owner_id <> all (me.no)
      where l.created_at > now() - interval '180 days'
      group by l.user_id, (l.created_at at time zone 'America/Chicago')::date
    union all
    select 'playlist', p.owner_id, p.created_at, p.id::text, array[p.id], c.n
      from who join public.playlists p on p.owner_id = who.pid
      cross join lateral (select count(*) n from public.playlist_songs x join public.songs s on s.id = x.song_id and s.hidden_at is null where x.playlist_id = p.id) c
      where c.n > 0 and p.created_at > now() - interval '180 days'),
  page as (select * from ev where p_before is null or at < p_before order by at desc, k limit least(greatest(coalesce(p_limit, 20), 1), 50))
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(jsonb_build_object('kind', g.kind, 'key', g.k, 'at', g.at, 'n', g.n,
        'actor', (select jsonb_build_object('id', a.id, 'handle', a.handle::text, 'display_name', a.display_name, 'avatar_url', a.avatar_url) from public.profiles a where a.id = g.actor))
      || case
        when g.kind in ('post', 'repost') then (select jsonb_build_object(
            'post', to_jsonb(p) - 'hidden_at' - 'hidden_by' - 'hidden_reason',
            'song', case when p.song_id is not null then public.feed_song(p.song_id) end,
            'stats', (select to_jsonb(x) from public.post_stats x where x.post_id = p.id),
            'liked', exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = (select uid from me))) from public.posts p where p.id = g.ids[1])
        when g.kind = 'playlist' then (select jsonb_build_object(
            'playlist', jsonb_build_object('id', p.id, 'title', p.title, 'description', p.description, 'kind', p.kind, 'owner_id', p.owner_id, 'cover_song_id', p.cover_song_id),
            'songs', (select coalesce(jsonb_agg(public.feed_song(z.song_id) order by z.position, z.song_id), '[]') from (
              select x.song_id, x.position from public.playlist_songs x join public.songs s on s.id = x.song_id and s.hidden_at is null where x.playlist_id = p.id order by x.position, x.song_id limit 3) z)) from public.playlists p where p.id = g.ids[1])
        else jsonb_build_object('songs', (select coalesce(jsonb_agg(public.feed_song(i) order by o), '[]') from unnest(g.ids) with ordinality u(i, o)))
        end order by g.at desc, g.k), '[]'),
    'next', case when count(*) >= least(greatest(coalesce(p_limit, 20), 1), 50) then min(g.at) end)
  from page g;
$$;
revoke all on function public.home_feed_items(timestamptz, integer) from public, anon;
grant execute on function public.home_feed_items(timestamptz, integer) to authenticated;
