-- Song style: the Suno style prompt of a song (comma separated style words, metadata.tags on the
-- song's public Suno page). Filled on the Add song form and the radio form from GET /radio/lyrics,
-- and editable by the owner on the song page ("Edit style and genres"). Genres are pre-picked from it
-- in the app (src/lib/genres.ts); the database does not pick them.
--
-- Readable like the other song columns: songs rows are readable by everyone and the app reads songs
-- with select *. Writes go through the existing songs owner update policy (row level, owner_id =
-- auth.uid()), which already covers new columns: the app updates title, description, genres and
-- share_lyrics through it with no column grants. Nothing new is granted here.

alter table public.songs add column if not exists style text null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'songs_style_length' and conrelid = 'public.songs'::regclass) then
    alter table public.songs add constraint songs_style_length check (style is null or char_length(style) <= 1000);
  end if;
end $$;

comment on column public.songs.style is 'Suno style prompt of the song (comma separated style words, up to 1000 characters), filled from the song''s public Suno page and editable by the owner. Null when unknown.';
