-- Takes 20261227020000_onus_artist_tools.sql back. Albums become plain playlists again; press kits and version tests are deleted.
drop function if exists public.my_stats(int);
drop function if exists public.few(bigint);
drop function if exists public.version_close(uuid), public.version_vote(uuid, text, text[]), public.version_start(uuid, uuid), public.version_list(), public.version_get(uuid);
drop function if exists public.version_open(public.version_tests);
drop function if exists public.version_flip(uuid, uuid), public.version_file(uuid);
drop table if exists public.version_votes, public.version_tests;
drop function if exists public.press_kit_save(boolean, text, text, text, uuid[]), public.press_kit(text);
drop table if exists public.press_kits;
drop trigger if exists playlist_songs_album on public.playlist_songs;
drop trigger if exists playlists_album on public.playlists;
drop function if exists public.album_songs_guard(), public.album_guard();
drop index if exists public.playlists_albums;
alter table public.playlists drop constraint if exists playlists_kind_check, drop column if exists cover_song_id, drop column if exists released_on, drop column if exists kind;
