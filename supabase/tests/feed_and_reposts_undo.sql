-- Takes 20261227220000_onus_feed_and_reposts.sql out again. Put the older website and app back FIRST. Undo the later social
-- files before this one (phone_alerts, group_messages, shared_playlists). Reposts are deleted.
drop function if exists public.home_feed_items(timestamptz, integer);
drop function if exists public.feed_song(uuid);
drop function if exists public.feed_likes_shown(uuid);
drop function if exists public.repost_look(uuid);
drop index if exists public.song_likes_user_day;
alter table if exists public.social_prefs drop column if exists likes_in_feed;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'is_repost') then
    delete from public.posts where is_repost;
  end if;
end $$;
drop trigger if exists posts_repost_tell on public.posts;
drop trigger if exists posts_repost_gone on public.posts;
drop trigger if exists posts_repost_guard on public.posts;
drop function if exists public.posts_repost_tell();
drop function if exists public.posts_repost_gone();
drop function if exists public.posts_repost_guard();
drop index if exists public.posts_repost_once;
alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check check (char_length(body) >= 1 and char_length(body) <= 2000);
alter table public.posts drop column if exists is_repost;
delete from public.notifications where kind = 'repost';
do $$
declare v_vals text[];
begin
  select string_to_array((regexp_match(pg_get_constraintdef(c.oid), '''\{([a-z_,]+)\}'''))[1], ',') into v_vals from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_vals is null or not 'repost' = any (v_vals) then return; end if;
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', array_remove(v_vals, 'repost'));
end $$;
drop function if exists public.notification_kinds_add(text[]);
