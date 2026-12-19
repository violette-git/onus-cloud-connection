-- Live updates for likes, and full old rows so moved heat and deleted comments reach listeners.
alter publication supabase_realtime add table public.song_likes;
alter table public.heat_votes replica identity full;
alter table public.comments replica identity full;
