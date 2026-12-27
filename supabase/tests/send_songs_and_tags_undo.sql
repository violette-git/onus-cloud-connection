-- Takes 20261227210000_onus_send_songs_and_tags.sql out again. Put the older website and app back FIRST: the new ones ask
-- for comment_tags with every comment. Songs people sent are lost from their messages; the words stay.
drop trigger if exists tag_people on public.comments;
drop function if exists public.comment_tag_people();
drop function if exists public.tag_people(text, uuid, uuid);
drop function if exists public.may_tag(uuid, uuid);
drop table if exists public.comment_tags;
delete from public.notifications where kind = 'tag';
drop index if exists public.notifications_tag_idx;
alter table public.notifications drop column if exists comment_id;
do $$
declare v_vals text[];
begin
  select string_to_array((regexp_match(pg_get_constraintdef(c.oid), '''\{([a-z_,]+)\}'''))[1], ',') into v_vals from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_vals is null or not 'tag' = any (v_vals) then return; end if;
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', array_remove(v_vals, 'tag'));
end $$;
drop function if exists public.send_song(uuid, uuid[], text);
drop function if exists public.song_friends(uuid);
drop trigger if exists messages_song_guard on public.messages;
drop function if exists public.messages_song_guard();
drop function if exists public.song_send_no(uuid, uuid);
alter table public.messages drop constraint if exists messages_body_check;
update public.messages set body = 'Sent you a song.' where body = '';
alter table public.messages add constraint messages_body_check check (char_length(body) >= 1 and char_length(body) <= 2000);
drop index if exists public.messages_song_idx;
alter table public.messages drop column if exists has_song, drop column if exists song_id;
drop table if exists public.social_prefs;
