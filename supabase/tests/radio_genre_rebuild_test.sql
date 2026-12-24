-- Checks for 20261224020000_onus_radio_genre_rebuild.sql. Run by scripts/radio-rebuild-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\o /dev/null
create function pg_temp.fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'expected error like %, got %', p_like, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error like % from %', p_like, p_sql;
end $$;
grant execute on function pg_temp.fail(text, text) to anon, authenticated;
create function pg_temp.dial() returns text language sql as $$
  select string_agg(c->>'id', ',' order by o) from jsonb_array_elements(public.radio_lineup()->'channels') with ordinality x(c, o) $$;
grant execute on function pg_temp.dial() to anon;
create function pg_temp.pool(p text) returns int language sql as $$ select count(*)::int from public.radio_channel_pool(p) $$;

\echo '2. backups are private; the new helpers are not callable by listeners'
set role anon;
select pg_temp.fail('select * from radio_private.backup_20261224_channels', '%permission denied%');
select pg_temp.fail('select * from radio_private.backup_20261224_song_genres', '%permission denied%');
select pg_temp.fail('select public.radio_channel_open(''onus'')', '%permission denied%');
select pg_temp.fail('select public.radio_title_stem(''x'')', '%permission denied%');
select pg_temp.fail('select public.radio_extend_channel(''onus'', now())', '%permission denied%');
select pg_temp.fail('select * from public.radio_channel_pool(''human'')', '%permission denied%');
set role authenticated;
select pg_temp.fail('select * from radio_private.backup_20261224_blocks', '%permission denied%');
reset role;
do $$ begin
  assert not has_table_privilege('anon', 'radio_private.backup_20261224_song_genres', 'select');
  assert not has_table_privilege('authenticated', 'radio_private.backup_20261224_functions', 'select');
  assert (select count(*) from radio_private.backup_20261224_song_genres) = (select count(*) from public.songs);
end $$;

\echo '3. pools, and which channels are on the dial'
do $$ begin
  assert pg_temp.pool('heavy') = 10, 'heavy: metal and odd metal, no cinematic: ' || pg_temp.pool('heavy');
  assert pg_temp.pool('experimental') = 9, 'experimental pool ' || pg_temp.pool('experimental');
  assert pg_temp.pool('beats') = 6 and pg_temp.pool('drift') = 18;
  assert pg_temp.pool('human') = 4, 'human pool ' || pg_temp.pool('human');
  assert pg_temp.pool('indie') = 4 and pg_temp.pool('country') = 4, 'folk plays on indie and backroads';
  assert pg_temp.pool('onus') = (select count(*) from public.songs) - 5, 'the main station plays everything allowed';
  assert not exists (select 1 from public.radio_channels c, public.radio_channel_pool(c.id) p join public.radio_tracks t on t.id = p.track_id
    join public.songs s on s.id = t.song_id where s.title like 'Never%'), 'a song that must not play is in a pool';
  assert pg_temp.dial() = 'onus,experimental,heavy,beats,drift', 'dial: ' || pg_temp.dial();
  assert (select 'Experimental' = any(genres) and cardinality(genres) = 6 from public.radio_blocks where channel_id = 'onus' and id = 'late_night');
  assert (select count(*) from public.radio_channels where live) = 1;
  assert (select not enabled and pool = 'curator_picks' and min_songs = 1 from public.radio_channels where id = 'picks'), 'picks was touched';
  assert position('radio_channel_open' in pg_get_functiondef('public.admin_health()'::regprocedure)) > 0, 'admin health counts closed channels';
end $$;

\echo '4. a closed, unknown or switched off channel plays the main station; five Human labels open ONUS Human'
set role anon;
do $$ declare ch text; r jsonb; begin
  foreach ch in array array['human', 'indie', 'picks', 'nope', ''] loop
    r := public.radio_channel_now(ch);
    assert r->'channel'->>'id' = 'onus' and (r->>'on_air')::boolean and jsonb_array_length(r->'items') > 0, 'asked for ' || ch || ': ' || (r->'channel')::text;
  end loop;
  assert public.radio_channel_now(null)->'channel'->>'id' = 'onus';
  assert public.radio_now()->'channel'->>'id' = 'onus';
end $$;
reset role;
do $$ begin
  assert public.t_song('Tagged AI+Human', '{Pop}', 'ai_core') is not null and public.t_song('No label', '{Pop}', null) is not null;
  assert pg_temp.pool('human') = 4, 'only the Human label counts';
  perform public.t_song('Hand 5', '{Folk}', 'no_ai');
end $$;
set role anon;
do $$ declare r jsonb; begin
  assert pg_temp.dial() = 'onus,experimental,heavy,beats,drift,indie,country,human', 'dial: ' || pg_temp.dial();
  r := public.radio_channel_now('human');
  assert r->'channel'->>'id' = 'human' and (r->>'on_air')::boolean, 'human is on';
  assert not exists (select 1 from jsonb_array_elements(r->'items') i where i->'track'->>'title' not like 'Hand%'), 'a song without the Human label is on ONUS Human';
end $$;
reset role;
-- a label taken off closes it again
update public.songs set ai_level = 'ai_core' where title = 'Hand 5';
do $$ begin
  assert pg_temp.dial() not like '%human%' and public.radio_channel_now('human')->'channel'->>'id' = 'onus';
  update public.songs set ai_level = 'no_ai' where title = 'Hand 5';
  -- no live channel at all: the first open one; nothing open: null, never a dead id
  update public.radio_channels set live = false where id = 'onus';
  update public.radio_channels set enabled = false where id = 'onus';
  assert public.radio_resolve_channel('nope') = 'experimental', public.radio_resolve_channel('nope');
  update public.radio_channels set enabled = false;
  assert public.radio_resolve_channel('heavy') is null and jsonb_array_length(public.radio_lineup()->'channels') = 0;
  assert (public.radio_channel_now('heavy')->>'on_air')::boolean = false;
  update public.radio_channels set enabled = id <> 'picks', live = id = 'onus';
end $$;

\echo '5. title stems'
do $$ declare a text; b text; begin
  for a, b in values ('run', 'Run'), ('a fragile existence', 'a fragile existence ( abridged )'), ('Bounce Back On Boba', 'Bounce Back On Boba (Cover)'),
    ('Night Bus', 'Night Bus - Remix'), ('Night Bus', 'NIGHT  BUS! [v2]') loop
    assert public.radio_title_stem(a) = public.radio_title_stem(b), a || ' / ' || b;
  end loop;
  assert public.radio_title_stem('🔥') <> public.radio_title_stem('🌙'), 'emoji titles collapse';
  assert public.radio_title_stem('🔥') <> '' and public.radio_title_stem('') <> '' and public.radio_title_stem(null) is not null;
  assert public.radio_title_stem('(Reprise) Home') = 'reprisehome' and public.radio_title_stem('(Intro) Sea') <> public.radio_title_stem('(Intro) Sky');
  assert public.radio_title_stem('Re-run') = 'rerun' and public.radio_title_stem('Run') <> public.radio_title_stem('Run Away');
end $$;

\echo '6. three days on every channel: no gaps, no overlaps, no empty slots, titles apart'
insert into public.songs (id, owner_id, title, genres, ai_level) select gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 'unused', '{}', null where false;
do $$ declare x text; begin foreach x in array array['🔥', '🌙', '✨', '🌊'] loop perform public.t_song(x, '{Ambient}'); end loop; end $$;
create temp table report (channel text, songs int, pool int, stems int, title_clashes int, early_repeats int, min_gap int);
do $$
declare ch text; i int; t0 timestamptz := now(); t timestamptz; v_bad int; v_pool int; v_stems int; v_win int; r record;
begin
  for ch in select id from public.radio_channels where public.radio_channel_open(id) order by sort loop
    delete from public.radio_plays where channel_id = ch;
    v_pool := pg_temp.pool(ch); v_win := floor(v_pool * 0.75);
    for i in 0..(3 * 24 * 6) loop
      t := t0 + i * interval '10 minutes';
      perform public.radio_extend_channel(ch, t);
      assert exists (select 1 from public.radio_plays where channel_id = ch and starts_at <= t and ends_at > t), ch || ' is silent at step ' || i;
      assert (select count(*) >= 8 and max(ends_at) >= t + interval '20 minutes' from public.radio_plays where channel_id = ch and ends_at > t), ch || ': plan too short at step ' || i;
    end loop;
    select count(*) into v_bad from (select ends_at, lead(starts_at) over (order by starts_at, id) n from public.radio_plays where channel_id = ch) q where n is not null and n <> ends_at;
    assert v_bad = 0, ch || ': gaps or overlaps ' || v_bad;
    select count(*) into v_bad from (select kind, track_id, lag(kind) over w pk, lag(track_id) over w pt from public.radio_plays where channel_id = ch window w as (order by starts_at)) q
    where track_id is null or (kind = 'song' and (pk is distinct from 'host' or pt is distinct from track_id));
    assert v_bad = 0, ch || ': a song without its break, or an empty slot';
    assert not exists (select 1 from public.radio_plays where channel_id = ch and host_line like '%{%'), ch || ': unrendered line';
    select count(distinct public.radio_title_stem(s.title)) into v_stems
    from public.radio_channel_pool(ch) p join public.radio_tracks k on k.id = p.track_id join public.songs s on s.id = k.song_id;
    create temp table seq as select row_number() over (order by p.starts_at) n, p.track_id, p.block_id, public.radio_title_stem(s.title) stem
      from public.radio_plays p join public.radio_tracks k on k.id = p.track_id join public.songs s on s.id = k.song_id where p.channel_id = ch and p.kind = 'song';
    insert into report select ch, (select count(*) from seq), v_pool, v_stems,
      (select count(*) from seq a where a.block_id is distinct from 'people' and exists (select 1 from seq b where b.n between a.n - 3 and a.n - 1 and b.stem = a.stem)),
      (select count(*) from seq a where a.block_id is distinct from 'people' and exists (select 1 from seq b where b.n between a.n - v_win and a.n - 1 and b.track_id = a.track_id)),
      (select min(a.n - b.n) from seq a join lateral (select max(b.n) n from seq b where b.track_id = a.track_id and b.n < a.n) b on b.n is not null where a.block_id is distinct from 'people');
    drop table seq;
  end loop;
  for r in select * from report loop
    if r.stems >= 4 then
      assert r.title_clashes = 0, r.channel || ': the same title within 3 songs, ' || r.title_clashes || ' times';
      assert r.min_gap > 3, r.channel || ': the same song again after ' || r.min_gap;
    end if;
    assert r.early_repeats <= r.songs * 0.02, r.channel || ': songs back inside the no-repeat window: ' || r.early_repeats || ' of ' || r.songs;
  end loop;
end $$;
\o
select * from report;
\o /dev/null

\echo '7. title pairs stay apart in small pools; one, two and three songs keep playing'
insert into public.radio_channels (id, name, genres) values ('tiny', 'Tiny', '{Tiny}');
create function pg_temp.play(p_steps int) returns text[] language plpgsql as $$
declare i int; begin
  delete from public.radio_plays where channel_id = 'tiny';
  for i in 0..p_steps loop perform public.radio_extend_channel('tiny', now() + i * interval '15 minutes'); end loop;
  assert not exists (select 1 from (select ends_at, lead(starts_at) over (order by starts_at, id) n from public.radio_plays where channel_id = 'tiny') q where n is not null and n <> ends_at), 'tiny: gaps';
  return (select array_agg(s.title order by p.starts_at) from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id
    where p.channel_id = 'tiny' and p.kind = 'song');
end $$;
do $$ declare a text[]; i int; begin
  perform public.radio_extend_channel('tiny', now());
  assert not exists (select 1 from public.radio_plays where channel_id = 'tiny'), 'an empty pool planned something';
  assert public.radio_resolve_channel('tiny') = 'onus';
  perform public.t_song('T1', '{Tiny}');
  a := pg_temp.play(40); assert cardinality(a) > 100 or cardinality(a) >= 4, 'one song'; assert (select bool_and(x = 'T1') from unnest(a) x);
  perform public.t_song('T1 (Cover)', '{Tiny}');
  a := pg_temp.play(40); for i in 2..cardinality(a) loop assert a[i] <> a[i - 1], 'two songs do not take turns'; end loop;
  perform public.t_song('T2', '{Tiny}');
  a := pg_temp.play(40); for i in 3..cardinality(a) loop assert a[i] <> a[i - 1] and a[i] <> a[i - 2], 'three songs do not take turns'; end loop;
  -- three pairs of versions (3 stems, 6 songs): it still plays, never the same song back to back
  perform public.t_song(x, '{Tiny}') from unnest(array['T2 (Remix)', 'T3', 'T3 [Live]']) x;
  a := pg_temp.play(60); for i in 2..cardinality(a) loop assert a[i] <> a[i - 1], 'six songs, back to back'; end loop;
  -- with a fourth title there is always something else to play, so versions stay 3 songs apart
  perform public.t_song('T4', '{Tiny}');
  a := pg_temp.play(200);
  for i in 4..cardinality(a) loop
    assert public.radio_title_stem(a[i]) not in (public.radio_title_stem(a[i - 1]), public.radio_title_stem(a[i - 2]), public.radio_title_stem(a[i - 3])), 'versions too close: ' || a[i];
  end loop;
end $$;

\echo '8. freeform: the next song shares no genre with the last one when the pool allows it'
do $$ declare i int; prev text[]; nxt text[]; n int; begin
  for i in 1..60 loop
    delete from public.radio_plays where channel_id = 'experimental';
    insert into public.radio_plays (kind, track_id, starts_at, ends_at, channel_id)
    select 'song', p.track_id, now() - interval '3 minutes', now() - interval '1 second', 'experimental' from public.radio_channel_pool('experimental') p order by random() limit 1;
    perform public.radio_extend_channel('experimental', now());
    select s.genres into prev from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id
      where p.channel_id = 'experimental' and p.kind = 'song' order by p.starts_at limit 1;
    select s.genres into nxt from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id
      where p.channel_id = 'experimental' and p.kind = 'song' order by p.starts_at offset 1 limit 1;
    assert not public.radio_genres_match(array_remove(prev, 'Experimental'), nxt) , 'freeform: ' || prev::text || ' then ' || nxt::text;
  end loop;
  -- every song alike: it plays on all the same
  update public.radio_channels set freeform = true where id = 'tiny';
  update public.songs set genres = '{Tiny,Metal,Experimental}' where 'Tiny' = any(genres);
  assert cardinality(pg_temp.play(40)) > 20;
end $$;
delete from public.radio_channels where id = 'tiny';
delete from public.songs where 'Tiny' = any(genres) or title in ('🔥', '🌙', '✨', '🌊', 'Hand 5', 'Tagged AI+Human', 'No label');
\o
\echo 'pools, dial, titles, freeform and tiny pools passed'
