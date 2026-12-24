-- Demo songs for scripts/radio-rebuild-db-test.sh (local test only): put in before the rebuild runs.
set client_min_messages = warning;
insert into public.profiles (id, handle) values ('00000000-0000-4000-8000-000000000001', 'demo_a'), ('00000000-0000-4000-8000-000000000002', 'demo_b');
insert into radio_private.settings values ('upload_secret', repeat('s3cr3t', 8));

create function public.t_song(p_title text, p_genres text[], p_level text default 'ai_generated', p_ms int default 150000) returns uuid
language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into public.songs (id, owner_id, title, genres, ai_level, style) values (v, '00000000-0000-4000-8000-000000000001', p_title, p_genres, p_level, 'demo style ' || p_title);
  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms, rights_confirmed_at, paid_download_confirmed_at, status, on_radio)
  values (v, '00000000-0000-4000-8000-000000000001', 'radio/' || md5(v::text) || '.mp3', 'audio/mpeg', 1000, p_ms, now(), now(), 'active', true);
  return v;
end $$;

select public.t_song('Metal ' || g, '{Metal}', 'ai_generated', 90000 + g * 7000) from generate_series(1, 7) g;
select public.t_song('Beat ' || g, '{Hip hop}', 'ai_core', 90000 + g * 9000) from generate_series(1, 6) g;
select public.t_song('Drift ' || g, '{Ambient}', 'ai_generated', 90000 + g * 11000) from generate_series(1, 12) g;
select public.t_song('Film ' || g, '{Cinematic}') from generate_series(1, 3) g;
-- experimental songs that also carry another genre
select public.t_song('Odd ' || g, array['Experimental', (array['Metal', 'Pop', 'Jazz'])[1 + g % 3]], 'ai_generated', 100000 + g * 5000) from generate_series(1, 9) g;
-- the real repeat pairs
select public.t_song(x, '{Electronic}') from unnest(array['run', 'run', 'a fragile existence', 'a fragile existence ( abridged )', 'Bounce Back On Boba', 'Bounce Back On Boba (Cover)']) x;
select public.t_song('Folk ' || g, '{Folk}') from generate_series(1, 4) g;
-- songs labeled Human: 4, one short of the channel's 5
select public.t_song('Hand ' || g, '{Pop}', 'no_ai') from generate_series(1, 4) g;
-- songs that must never play: hidden, off the radio, not cleared, a tool that is not allowed, removed
do $$ declare v uuid; begin
  v := public.t_song('Never hidden', '{Metal,Experimental}', 'no_ai');    update public.songs set hidden_at = now() where id = v;
  v := public.t_song('Never off', '{Metal,Experimental}', 'no_ai');       update public.radio_tracks set on_radio = false where song_id = v;
  v := public.t_song('Never uncleared', '{Metal,Experimental}', 'no_ai'); update public.radio_tracks set paid_download_confirmed_at = null where song_id = v;
  v := public.t_song('Never tool', '{Metal,Experimental}', 'no_ai');      update public.songs set radio_ok = false where id = v;
  v := public.t_song('Never removed', '{Metal,Experimental}', 'no_ai');   update public.radio_tracks set status = 'removed' where song_id = v;
end $$;
