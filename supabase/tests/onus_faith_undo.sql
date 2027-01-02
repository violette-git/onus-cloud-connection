-- Takes ONUS Faith off and gives every function back as it was. Its songs play on the other channels again.
-- Leaves behind, unused: the keeps column, radio_song_home and the radio_kept_songs() family.
update public.radio_channels set enabled = false, keeps = false where id = 'faith';
do $$ declare r record; begin
  for r in select definition from radio_private.backup_20270102_faith_functions loop execute r.definition; end loop;
end $$;
select public.radio_replan();
