-- Undo for 20261225190000_onus_rush.sql. Run by hand, once, only if ONUS Rush has to go.
-- Takes the channel off, puts back radio_lineup() and the genre spelling list, and gives the four songs that were
-- tagged with it their old genres (only where nobody changed them since). Songs tagged Drum and bass, Hardstyle or
-- Jungle by anyone else keep those genres. The backup tables stay.
begin;
do $$
declare r record; n int := 0;
begin
  for r in select definition from radio_private.backup_20261225_rush_functions loop execute r.definition; n := n + 1; end loop;
  if n <> 2 then raise exception 'The function backup is incomplete (% of 2)', n; end if;
end $$;
delete from public.radio_channels where id = 'rush'; -- its schedule goes with it
alter table public.radio_channels drop column show_closed;
update public.songs s set genres = b.genres
from radio_private.backup_20261225_rush_songs b
where s.id = b.id and s.genres && '{Drum and bass,Hardstyle,Jungle}'::text[];
commit;
