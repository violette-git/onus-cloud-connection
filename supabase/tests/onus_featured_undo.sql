-- Undo for 20261226040000_onus_featured.sql. Run by hand, once, only if ONUS Featured has to go.
-- Takes the channel off and puts back radio_channel_pool(). The adds themselves are kept, in radio_private.
begin;
do $$
declare r record; n int := 0;
begin
  for r in select definition from radio_private.backup_20261226_featured_functions loop execute r.definition; n := n + 1; end loop;
  if n <> 1 then raise exception 'The function backup is incomplete (% of 1)', n; end if;
end $$;
delete from public.radio_channels where id = 'featured'; -- its schedule goes with it
alter table public.radio_channels drop constraint radio_channels_pool_check;
alter table public.radio_channels add constraint radio_channels_pool_check check (pool in ('genres', 'curator_picks', 'human_label'));
drop function public.featured_mine(), public.featured_add(uuid), public.featured_remove(uuid), public.featured_month();
create table radio_private.featured_adds_kept as select * from public.featured_adds;
drop table public.featured_adds;
commit;
