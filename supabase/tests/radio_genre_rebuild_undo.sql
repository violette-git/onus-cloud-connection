-- Undo for 20261224020000_onus_radio_genre_rebuild.sql. Run by hand, once, only if the new channels have to go.
-- Puts back the channels, the shows, the song genres and styles, and the radio functions as they were when
-- the migration ran, then rebuilds the schedule from them.
--
-- Song genres: every song goes back to its genres and style from the backup, so tags changed after the
-- migration (by an admin or by the artist) are lost too. Songs added since keep theirs.
-- To undo the channels only, leave out the "song genres" step.
-- The backup tables stay. Drop them by hand once nobody needs them (they hold a copy of every song's style):
--   drop table radio_private.backup_20261224_channels, radio_private.backup_20261224_blocks,
--     radio_private.backup_20261224_song_genres, radio_private.backup_20261224_functions;
-- Running the migration again needs them dropped first.
begin;

-- functions, exactly as they were
do $$
declare r record; n int := 0;
begin
  for r in select signature, definition from radio_private.backup_20261224_functions loop
    execute r.definition;
    n := n + 1;
  end loop;
  if n < 4 then raise exception 'The function backup is incomplete (% of 4)', n; end if;
end $$;
drop function if exists public.radio_channel_open(text);
drop function if exists public.radio_title_stem(text);

-- channels: the four new ones go, with their schedule
delete from public.radio_plays p
where p.channel_id in ('experimental', 'indie', 'country', 'human')
  and not exists (select 1 from radio_private.backup_20261224_channels b where b.id = p.channel_id);
delete from public.radio_channels c
where c.id in ('experimental', 'indie', 'country', 'human')
  and not exists (select 1 from radio_private.backup_20261224_channels b where b.id = c.id);
update public.radio_channels set live = false
where live and id not in (select id from radio_private.backup_20261224_channels where live);
insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, updated_at, pool)
select id, name, tagline, genres, live, enabled, sort, updated_at, pool from radio_private.backup_20261224_channels
on conflict (id) do update set name = excluded.name, tagline = excluded.tagline, genres = excluded.genres, live = excluded.live,
  enabled = excluded.enabled, sort = excluded.sort, updated_at = excluded.updated_at, pool = excluded.pool;
alter table public.radio_channels drop constraint if exists radio_channels_pool_check;
alter table public.radio_channels add constraint radio_channels_pool_check check (pool in ('genres', 'curator_picks'));
alter table public.radio_channels drop column if exists min_songs;
alter table public.radio_channels drop column if exists freeform;
comment on column public.radio_channels.pool is 'How the channel fills its pool: genres (match radio_channels.genres, the v1 rule) or curator_picks (songs a curator picked, plus challenge winners).';

-- shows
delete from public.radio_blocks b where exists (select 1 from radio_private.backup_20261224_channels c where c.id = b.channel_id);
insert into public.radio_blocks (channel_id, id, name, tagline, start_min, end_min, days, genres, lean, human_only)
select channel_id, id, name, tagline, start_min, end_min, days, genres, lean, human_only from radio_private.backup_20261224_blocks;

-- song genres
update public.songs s set genres = b.genres, style = b.style
from radio_private.backup_20261224_song_genres b
where b.id = s.id and (s.genres is distinct from b.genres or s.style is distinct from b.style);

-- a fresh schedule from the old lists (the song on air now plays out)
select public.radio_replan();

commit;
