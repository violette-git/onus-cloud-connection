-- Song lyrics, shared by default (the owner can turn sharing off), and always shared for radio songs.
--
-- Why a separate table and not songs.lyrics: Postgres row level security works on whole rows, and
-- songs rows are readable by everyone. A lyrics column on songs would leak through every
-- `select *` and every embed of songs. Column grants would break the many existing selects that
-- name songs columns. So the text lives in public.song_lyrics (one row per song), and its select
-- policy shows a row to everyone only while songs.share_lyrics is true; the owner always sees theirs.
-- songs.share_lyrics sits on songs so lists can show a Lyrics badge without reading the text.
--
-- Radio: sending a song to the radio needs shared lyrics (owner's rule). A trigger on radio_tracks
-- switches share_lyrics on for the song when a live track is created, and a trigger on songs refuses
-- to switch it off while the song has a live (not removed) radio track.

alter table public.songs add column if not exists share_lyrics boolean not null default true;
comment on column public.songs.share_lyrics is 'When true, the song''s lyrics (public.song_lyrics) are readable by everyone. Always true while the song is on the radio.';

create table if not exists public.song_lyrics (
  song_id uuid primary key references public.songs(id) on delete cascade,
  lyrics text not null default '' check (char_length(lyrics) <= 6000),
  updated_at timestamptz not null default now()
);
comment on table public.song_lyrics is 'Lyrics of an ONUS song, filled from its public Suno page and edited by the owner. Empty text means an instrumental. Readable by others only while songs.share_lyrics is true.';

alter table public.song_lyrics enable row level security;

drop policy if exists "song_lyrics read" on public.song_lyrics;
create policy "song_lyrics read" on public.song_lyrics for select using (
  exists (select 1 from public.songs s
          where s.id = song_lyrics.song_id
            and (s.share_lyrics or s.owner_id = (select auth.uid()))));

drop policy if exists "song_lyrics owner insert" on public.song_lyrics;
create policy "song_lyrics owner insert" on public.song_lyrics for insert to authenticated with check (
  exists (select 1 from public.songs s where s.id = song_lyrics.song_id and s.owner_id = (select auth.uid())));

drop policy if exists "song_lyrics owner update" on public.song_lyrics;
create policy "song_lyrics owner update" on public.song_lyrics for update to authenticated
  using (exists (select 1 from public.songs s where s.id = song_lyrics.song_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.songs s where s.id = song_lyrics.song_id and s.owner_id = (select auth.uid())));

drop policy if exists "song_lyrics owner delete" on public.song_lyrics;
create policy "song_lyrics owner delete" on public.song_lyrics for delete to authenticated using (
  exists (select 1 from public.songs s where s.id = song_lyrics.song_id and s.owner_id = (select auth.uid())));

revoke all on public.song_lyrics from anon;
grant select on public.song_lyrics to anon;
grant select, insert, update, delete on public.song_lyrics to authenticated;
revoke truncate, references, trigger on public.song_lyrics from authenticated;

create or replace function public.song_lyrics_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.lyrics := btrim(new.lyrics);
  return new;
end $$;
drop trigger if exists song_lyrics_touch on public.song_lyrics;
create trigger song_lyrics_touch before insert or update on public.song_lyrics
  for each row execute function public.song_lyrics_touch();

-- A song on the radio keeps its lyrics shared.
create or replace function public.songs_share_lyrics_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.share_lyrics is distinct from true and old.share_lyrics is true
     and exists (select 1 from public.radio_tracks t where t.song_id = new.id and t.status <> 'removed') then
    raise exception 'Songs on the radio always share their lyrics. Take the song off the radio first to hide them';
  end if;
  return new;
end $$;
drop trigger if exists songs_share_lyrics_guard on public.songs;
create trigger songs_share_lyrics_guard before update of share_lyrics on public.songs
  for each row execute function public.songs_share_lyrics_guard();

-- Sending a song to the radio switches its lyrics sharing on.
create or replace function public.radio_tracks_share_lyrics() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'removed' then
    update public.songs set share_lyrics = true where id = new.song_id and share_lyrics is not true;
  end if;
  return new;
end $$;
drop trigger if exists radio_tracks_share_lyrics on public.radio_tracks;
create trigger radio_tracks_share_lyrics after insert or update of status on public.radio_tracks
  for each row execute function public.radio_tracks_share_lyrics();

revoke all on function public.song_lyrics_touch() from public, anon, authenticated;
revoke all on function public.songs_share_lyrics_guard() from public, anon, authenticated;
revoke all on function public.radio_tracks_share_lyrics() from public, anon, authenticated;
