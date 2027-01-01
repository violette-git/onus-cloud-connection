-- Checks for 20261225190000_onus_rush.sql. Run by scripts/radio-rush-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create function pg_temp.dial() returns text language sql as $$
  select string_agg(c->>'id', ',' order by o) from jsonb_array_elements(public.radio_lineup()->'channels') with ordinality x(c, o) $$;
grant execute on function pg_temp.dial() to anon;
do $$ declare v jsonb; u uuid; begin
  -- the four songs, and nothing else
  assert (select genres from public.songs where title = 'zoom zoom') = '{Drum and bass,Hardstyle,Experimental}';
  assert (select genres from public.songs where title = 'zoom zoom?') = '{Jungle}';
  assert (select genres from public.songs where title = 'spaghett') = '{Drum and bass,Electronic,Gospel,Lo-fi,Experimental}';
  assert (select genres from public.songs where title = 'general booty') = '{Comedy}', 'a song changed since was overwritten';
  -- closed: not on the dial, listed as opening, asking for it plays the main station
  v := public.radio_lineup();
  assert position('rush' in pg_temp.dial()) = 0, pg_temp.dial();
  assert jsonb_array_length(v->'opening') = 1 and v->'opening'->0->>'id' = 'rush' and (v->'opening'->0->>'have')::int = 0 and (v->'opening'->0->>'need')::int = 5, v->>'opening';
  assert public.radio_channel_now('rush')->'channel'->>'id' = 'onus';
  -- a linked song without audio does not count; four with audio are one short
  insert into public.songs (id, owner_id, title, genres) values (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 'Link only', '{Hardstyle}');
  perform public.t_song('Fast ' || g, array[(array['Drum and bass', 'Hardstyle', 'jungle', 'Drum and bass'])[g]]) from generate_series(1, 4) g;
  v := public.radio_lineup();
  assert (v->'opening'->0->>'have')::int = 4 and position('rush' in pg_temp.dial()) = 0, v->>'opening';
  -- the fifth opens it, by itself, between Heavy and Beats
  u := public.t_song('Fast 5', '{Hardstyle}');
  v := public.radio_lineup();
  assert v->'opening' = '[]' and position('heavy,rush,beats' in pg_temp.dial()) > 0, pg_temp.dial();
  assert (select (c->>'track_count')::int from jsonb_array_elements(v->'channels') c where c->>'id' = 'rush') = 5;
  v := public.radio_channel_now('rush');
  assert v->'channel'->>'id' = 'rush' and (v->>'on_air')::boolean and jsonb_array_length(v->'items') > 0;
  assert not exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id
    where p.channel_id = 'rush' and not s.genres && '{Drum and bass,Hardstyle,Jungle,jungle}'), 'a song of another genre plays on rush';
  -- and it closes again when one goes
  update public.radio_tracks set status = 'removed' where song_id = u;
  assert (public.radio_lineup()->'opening'->0->>'have')::int = 4;
  assert public.radio_channel_now('rush')->'channel'->>'id' = 'onus';
  -- spelling
  assert public.admin_genres_clean('{drum AND bass,HARDSTYLE, jungle ,hardstyle}') = '{Drum and bass,Hardstyle,Jungle}';
  -- human is closed too, and is not shown
  assert (select count(*) from jsonb_array_elements(public.radio_lineup()->'opening') o where o->>'id' = 'human') = 0;
end $$;
set role anon;
do $$ begin assert public.radio_lineup() ? 'opening'; end $$;
do $$ begin perform 1 from radio_private.backup_20261225_rush_songs; raise exception 'open'; exception when insufficient_privilege then null; end $$;
reset role;
