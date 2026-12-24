-- Checks for 20261224010000_onus_admin_song_genres.sql (local test only). Any failed assert stops the run.
insert into public.profiles (id, handle) values ('00000000-0000-0000-0000-0000000000a1', 'boss'), ('00000000-0000-0000-0000-0000000000a2', 'artist');
insert into public.test_admins values ('00000000-0000-0000-0000-0000000000a1');
insert into public.songs (id, owner_id, title, genres, style, ai_level, model_version, created_at) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'Bare', '{}', null, null, null, now()),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'Two', '{Rock,Swamp Rock}', 'swampy', 'no_ai', 'v5', now() - interval '1 min'),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'Full', '{Pop,Rock,Jazz,Soul,Folk,Metal}', null, null, 'v5', now() - interval '2 min');
insert into public.radio_tracks (song_id, status) values
  ('00000000-0000-0000-0000-000000000001', 'active'), ('00000000-0000-0000-0000-000000000002', 'hidden');

create function pg_temp.fails(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'wrong error for %: %', p_sql, sqlerrm; end if; return; end;
  raise exception 'should have failed: %', p_sql;
end $$;

do $$ begin
  assert not has_function_privilege('anon', 'public.admin_song_genres_set(uuid[],text[],text[],text[],text)', 'execute'), 'anon cannot set';
  assert not has_function_privilege('anon', 'public.admin_song_labels(text,text,int,int)', 'execute'), 'anon cannot list';
  assert not has_function_privilege('authenticated', 'public.admin_genres_clean(text[])', 'execute'), 'helper is internal';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.fails($q$select public.admin_song_genres_set(array['00000000-0000-0000-0000-000000000001']::uuid[], '{Pop}')$q$, 'Only ONUS admins%');
select pg_temp.fails($q$select public.admin_song_labels()$q$, 'Only ONUS admins%');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);

do $$
declare
  one uuid[] := array['00000000-0000-0000-0000-000000000001']; two uuid[] := array['00000000-0000-0000-0000-000000000002'];
  full3 uuid[] := array['00000000-0000-0000-0000-000000000003']; j jsonb; r jsonb;
  g1 text[]; g2 text[]; g3 text[]; st text;
begin
  -- list
  j := public.admin_song_labels();
  assert (j->>'total')::int = 3, 'any lists all';
  r := j->'rows'->0;
  assert r ?& array['id','title','handle','created_at','made_with','model_version','ai_level','genres','style','has_file'], 'row keys';
  assert (r->>'title') = 'Bare' and r->'genres' = '[]' and (r->>'has_file')::boolean, 'bare row';
  assert j->'rows'->1->'genres' = '["Rock","Swamp Rock"]' and j->'rows'->1->>'style' = 'swampy' and not (j->'rows'->1->>'has_file')::boolean, 'hidden file is not a file';
  assert (public.admin_song_labels(null, 'genres')->>'total')::int = 1, 'genres filter';
  assert (public.admin_song_labels(null, 'either')->>'total')::int = 2, 'either is unchanged';
  perform pg_temp.fails($q$select public.admin_song_labels(null, 'nope')$q$, 'That filter%');

  -- add: preset spelling, no repeats, custom spelling on the song stays, cap at 6
  j := public.admin_song_genres_set(one || two || full3, array[' hip  HOP ', 'swamp rock', 'Hip hop', '']);
  assert j->>'songs' = '3' and j->>'changed' = '2' and j->>'capped' = '1', 'add counts ' || j::text;
  select genres into g1 from public.songs where id = one[1]; select genres into g2 from public.songs where id = two[1]; select genres into g3 from public.songs where id = full3[1];
  assert g1 = '{Hip hop,swamp rock}', g1::text;
  assert g2 = '{Rock,Swamp Rock,Hip hop}', g2::text;
  assert g3 = '{Pop,Rock,Jazz,Soul,Folk,Metal}', g3::text;
  assert j->'previous' = jsonb_build_array(jsonb_build_object('id', one[1], 'genres', '[]'::jsonb), jsonb_build_object('id', two[1], 'genres', '["Rock","Swamp Rock"]'::jsonb)), 'previous ' || (j->'previous')::text;

  -- remove, any case; then the same again changes nothing
  j := public.admin_song_genres_set(one || two, null, array['SWAMP ROCK']);
  assert j->>'changed' = '2', 'remove';
  j := public.admin_song_genres_set(one || two, null, array['swamp rock']);
  assert j->>'changed' = '0' and j->'previous' = '[]', 'second remove changes nothing';

  -- replace, clear, style
  j := public.admin_song_genres_set(two, null, null, array['experimental', 'Noise wall'], E'  tape loops \n');
  select genres, style into g2, st from public.songs where id = two[1];
  assert g2 = '{Experimental,Noise wall}' and st = 'tape loops', 'replace and style';
  assert j->'previous'->0->>'style' = 'swampy', 'previous style kept';
  j := public.admin_song_genres_set(two, p_style => '');
  select genres, style into g2, st from public.songs where id = two[1];
  assert g2 = '{Experimental,Noise wall}' and st is null, 'style cleared, genres left';
  j := public.admin_song_genres_set(two, p_replace => '{}');
  select genres into g2 from public.songs where id = two[1];
  assert g2 = '{}', 'cleared';
  -- undo with the previous list
  perform public.admin_song_genres_set(two, p_replace => array(select jsonb_array_elements_text(j->'previous'->0->'genres')));
  select genres into g2 from public.songs where id = two[1];
  assert g2 = '{Experimental,Noise wall}', 'undo';

  -- plain errors
  perform pg_temp.fails($q$select public.admin_song_genres_set('{}', '{Pop}')$q$, 'Pick at least one song');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array(select gen_random_uuid() from generate_series(1,201)), '{Pop}')$q$, 'Pick 200 songs%');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array[gen_random_uuid()])$q$, 'Pick a genre or type%');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array[gen_random_uuid()], array[' '])$q$, 'Pick a genre or type%');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array[gen_random_uuid()], '{Pop}', null, '{Rock}')$q$, 'Replace the genres%');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array[gen_random_uuid()], p_replace => '{a,b,c,d,e,f,g}')$q$, 'A song can have up to 6%');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array[gen_random_uuid()], array[repeat('x', 31)])$q$, 'Keep each genre to 30%');
  perform pg_temp.fails($q$select public.admin_song_genres_set(array[gen_random_uuid()], p_style => repeat('x', 1001))$q$, 'Keep the style to 1000%');
end $$;
reset role;

do $$
declare d jsonb;
begin
  assert (select count(*) from public.admin_audit where action = 'song.genres' and target_id = 'bulk' and actor = '00000000-0000-0000-0000-0000000000a1') = 7, 'audit rows';
  select detail into d from public.admin_audit order by id limit 1;
  assert d->'add' = '["Hip hop","swamp rock"]' and jsonb_array_length(d->'previous') = 2, 'audit detail ' || d::text;
  assert (select ai_level from public.songs where title = 'Two') = 'no_ai' and (select ai_level from public.songs where title = 'Bare') is null, 'AI labels untouched';
end $$;
select 'song genres checks passed' as result;
