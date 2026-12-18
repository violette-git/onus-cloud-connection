-- Extra stand-ins for the song files migration (local test only), on top of radio_stub.sql.
alter table public.profiles add column display_name text;
create table public.song_likes (
  song_id uuid not null references public.songs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (song_id, user_id)
);
alter table public.song_likes enable row level security;
create policy "song_likes read" on public.song_likes for select using (true);
create policy "song_likes insert own" on public.song_likes for insert with check (user_id = (select auth.uid()));
create policy "song_likes delete own" on public.song_likes for delete using (user_id = (select auth.uid()));
create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  created_at timestamptz not null default now()
);
alter table public.playlists enable row level security;
create policy "playlists read" on public.playlists for select using (true);
create policy "playlists insert own" on public.playlists for insert with check (owner_id = (select auth.uid()));
create table public.playlist_songs (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  position integer not null,
  added_at timestamptz not null default now(),
  primary key (playlist_id, song_id)
);
alter table public.playlist_songs enable row level security;
create policy "playlist_songs read" on public.playlist_songs for select using (true);
create policy "playlist_songs write own" on public.playlist_songs for insert with check (
  exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = (select auth.uid())));
