-- Takes 20261227230000_onus_shared_playlists.sql out again. Put the older website and app back FIRST, and undo group_messages
-- and phone_alerts before this one. Songs friends added stay on the playlists.
drop trigger if exists playlist_people_blocked on public.blocks;
drop function if exists public.playlist_people_blocked();
drop trigger if exists playlist_songs_tell on public.playlist_songs;
drop function if exists public.playlist_songs_tell();
drop trigger if exists playlist_songs_who on public.playlist_songs;
drop function if exists public.playlist_songs_who();
drop policy if exists "playlist_songs add with friends" on public.playlist_songs;
drop policy if exists "playlist_songs take own out" on public.playlist_songs;
create or replace function public.car_playlists() returns jsonb
language sql stable set search_path = '' as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'playable_count', (
      select count(distinct ps.song_id) from public.playlist_songs ps
      join public.radio_tracks t on t.song_id = ps.song_id and t.status = 'active'
      where ps.playlist_id = p.id)) order by p.created_at desc), '[]'::jsonb)
  from public.playlists p
  where p.owner_id = (select auth.uid());
$function$;
create or replace function public.car_playlist_add(p_playlist uuid, p_song uuid) returns boolean
language plpgsql set search_path = '' as $function$
declare v_uid uuid := auth.uid(); v_pos int;
begin
  if v_uid is null then raise exception 'Sign in to add songs to a playlist'; end if;
  if p_playlist is null or not exists (select 1 from public.playlists where id = p_playlist and owner_id = v_uid) then
    raise exception 'That playlist is not yours';
  end if;
  if p_song is null or not exists (select 1 from public.songs where id = p_song) then
    raise exception 'That song is not on ONUS';
  end if;
  if exists (select 1 from public.playlist_songs where playlist_id = p_playlist and song_id = p_song) then
    return false;
  end if;
  select coalesce(max(position), -1) + 1 into v_pos from public.playlist_songs where playlist_id = p_playlist;
  insert into public.playlist_songs (playlist_id, song_id, position)
  values (p_playlist, p_song, v_pos)
  on conflict do nothing;
  return true;
end $function$;
drop function if exists public.playlist_friends(uuid);
drop function if exists public.my_playlists();
drop function if exists public.playlist_leave(uuid, uuid);
drop function if exists public.playlist_answer(uuid, boolean);
drop function if exists public.playlist_ask(uuid, uuid[]);
drop function if exists public.playlist_tell(uuid, uuid, text, uuid, uuid);
drop function if exists public.playlist_mine_too(uuid);
drop function if exists public.friends_both(uuid, uuid);
drop table if exists public.playlist_people;
alter table public.playlist_songs drop column if exists added_by;
delete from public.notifications where kind in ('playlist_ask', 'playlist_in', 'playlist_song');
alter table public.notifications drop column if exists playlist_id;
alter table if exists public.social_prefs drop column if exists together_from;
delete from public.reports where target_type = 'playlist';
do $$
declare r record; v_vals text[];
begin
  for r in select * from (values ('notifications', 'notifications_kind_check', 'kind', '{playlist_ask,playlist_in,playlist_song}'::text[]), ('reports', 'reports_target_type_check', 'target_type', '{playlist}')) x(t, c, col, gone) loop
    select string_to_array((regexp_match(pg_get_constraintdef(c.oid), '''\{([a-z_,]+)\}'''))[1], ',') into v_vals from pg_constraint c where c.conrelid = ('public.' || r.t)::regclass and c.conname = r.c;
    if v_vals is null or not v_vals && r.gone then continue; end if;
    execute format('alter table public.%I drop constraint %I', r.t, r.c);
    execute format('alter table public.%I add constraint %I check (%I = any (%L::text[]))', r.t, r.c, r.col, (select array_agg(w order by w) from unnest(v_vals) w where w <> all (r.gone)));
  end loop;
end $$;
drop function if exists public.report_kinds_add(text[]);
