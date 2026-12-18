-- Android Auto: add the playing song to a playlist, or make a new playlist from the car.
-- Additive only. Security invoker: row level security on playlists and playlist_songs
-- already limits writes to the playlist owner.

create or replace function public.car_playlist_add(p_playlist uuid, p_song uuid)
returns boolean
language plpgsql
set search_path to ''
as $$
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
end $$;

create or replace function public.car_playlist_create(p_name text, p_song uuid default null)
returns uuid
language plpgsql
set search_path to ''
as $$
declare v_uid uuid := auth.uid(); v_name text := left(btrim(coalesce(p_name, '')), 100); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to make a playlist'; end if;
  if v_name = '' then v_name := 'Car mix'; end if;
  insert into public.playlists (owner_id, title) values (v_uid, v_name) returning id into v_id;
  if p_song is not null and exists (select 1 from public.songs where id = p_song) then
    insert into public.playlist_songs (playlist_id, song_id, position) values (v_id, p_song, 0)
    on conflict do nothing;
  end if;
  return v_id;
end $$;

revoke all on function public.car_playlist_add(uuid, uuid) from public, anon;
revoke all on function public.car_playlist_create(text, uuid) from public, anon;
grant execute on function public.car_playlist_add(uuid, uuid) to authenticated;
grant execute on function public.car_playlist_create(text, uuid) to authenticated;
