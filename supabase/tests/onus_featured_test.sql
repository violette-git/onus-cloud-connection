-- Checks for 20261226040000_onus_featured.sql. Run by scripts/radio-featured-db-test.sh on a throwaway cluster.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create function pg_temp.dial() returns text language sql as $$
  select string_agg(c->>'id', ',' order by o) from jsonb_array_elements(public.radio_lineup()->'channels') with ordinality x(c, o) $$;
create function pg_temp.be(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false) $$;
-- What a call says no with, or null when it goes through.
create function pg_temp.no(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null; exception when others then return sqlerrm; end $$;
do $$
declare a uuid := '00000000-0000-4000-8000-000000000001'; b uuid := '00000000-0000-4000-8000-0000000000b2';
        s1 uuid; s2 uuid; s3 uuid; s4 uuid; bs uuid; link uuid := gen_random_uuid(); v jsonb; m text; nxt text; said text; m0 date := public.featured_month();
begin
  insert into public.profiles (id, handle) values (b, 'second_artist');
  s1 := public.t_song('Best one', '{Pop}'); s2 := public.t_song('Second best', '{Metal}'); s3 := public.t_song('Third', '{Pop}'); s4 := public.t_song('Fourth', '{Pop}');
  bs := public.t_song('Theirs', '{Pop}');
  update public.songs set owner_id = b where id = bs;
  insert into public.songs (id, owner_id, title, genres) values (link, a, 'Link only', '{Pop}');
  m := to_char(m0, 'FMMonth'); nxt := to_char(m0 + interval '1 month', 'FMMonth FMDD');

  -- closed, second on the dial's waiting list, and asking for it plays the main station
  v := public.radio_lineup();
  assert position('featured' in pg_temp.dial()) = 0;
  assert v->'opening'->0->>'id' = 'featured' and (v->'opening'->0->>'need')::int = 1, v->>'opening';
  assert public.radio_channel_now('featured')->'channel'->>'id' = 'onus';

  -- who may add what
  perform pg_temp.be(null);
  assert pg_temp.no(format('select public.featured_add(%L)', s1)) = 'Sign in first';
  perform pg_temp.be(a);
  assert pg_temp.no(format('select public.featured_add(%L)', bs)) = 'You can only add your own songs';
  assert pg_temp.no(format('select public.featured_add(%L)', gen_random_uuid())) = 'You can only add your own songs';
  assert pg_temp.no(format('select public.featured_add(%L)', link)) like 'Only songs that can play on ONUS Radio%';
  v := public.featured_mine();
  assert not (v->>'used')::boolean and v->>'month' = m0::text and v->'this_month' = 'null' and v->'on_station' = '[]';
  assert exists (select 1 from jsonb_array_elements(v->'can_add') x where x->>'song_id' = s1::text);
  assert not exists (select 1 from jsonb_array_elements(v->'can_add') x where x->>'song_id' in (link::text, bs::text));

  -- the first add opens the station
  v := public.featured_add(s1);
  assert (v->>'used')::boolean and v->'this_month'->>'title' = 'Best one' and (v->'this_month'->>'on')::boolean;
  assert (v->'on_station'->0->>'playing')::boolean and v->'on_station'->0->>'song_id' = s1::text;
  assert pg_temp.dial() like 'onus,featured,%', pg_temp.dial();
  v := public.radio_channel_now('featured');
  assert v->'channel'->>'id' = 'featured' and (v->>'on_air')::boolean and v->'items'->0->'track'->>'title' = 'Best one';

  -- the second in the same month is refused, in words
  said := pg_temp.no(format('select public.featured_add(%L)', s2));
  assert said = format('You already added "Best one" for %s. Your next one opens %s', m, nxt), said;
  assert pg_temp.no(format('select public.featured_add(%L)', s1)) = said, 'the same song again';
  assert (select count(*) from public.featured_adds where user_id = a) = 1;
  -- around the function too: the table itself holds the rule
  assert pg_temp.no(format('insert into public.featured_adds (user_id, song_id, month) values (%L, %L, %L)', a, s2, m0)) like '%featured_adds_one_a_month%';

  -- another artist has their own month; the station plays only what was added
  perform pg_temp.be(b);
  perform public.featured_add(bs);
  perform public.radio_extend_channel('featured', now() + interval '3 hours');
  assert (select count(*) from public.radio_channel_pool('featured')) = 2;
  assert not exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id where p.channel_id = 'featured' and t.song_id not in (s1, bs)), 'a song nobody added plays';
  assert exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id where p.channel_id = 'featured' and t.song_id = bs);
  assert pg_temp.no(format('select public.featured_remove(%L)', s1)) = 'This song is not on ONUS Featured', 'took off someone else''s song';

  -- taking it off: gone from the plan, and the month stays used
  perform pg_temp.be(a);
  v := public.featured_remove(s1);
  assert (v->>'used')::boolean and not (v->'this_month'->>'on')::boolean and v->'on_station' = '[]';
  assert not exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id
    where p.channel_id = 'featured' and t.song_id = s1 and p.starts_at > (select min(ends_at) from public.radio_plays where channel_id = 'featured' and kind = 'song' and ends_at > now())), 'still planned';
  assert pg_temp.no(format('select public.featured_add(%L)', s2)) like 'You already added "Best one" for %';
  assert (select count(*) from public.radio_channel_pool('featured')) = 1;

  -- deleting the song does not give the month back either
  delete from public.songs where id = s1;
  assert pg_temp.no(format('select public.featured_add(%L)', s2)) = format('You already used your song for %s. Your next one opens %s', m, nxt);

  -- next month (this month's row moved back one): a new add, and last month's song plays on
  update public.featured_adds set month = (m0 - interval '1 month')::date where user_id = a;
  perform public.featured_add(s2);
  update public.featured_adds set month = (m0 - interval '2 months')::date where user_id = a and song_id = s2;
  assert pg_temp.no(format('select public.featured_add(%L)', s2)) = 'This song is already on ONUS Featured. Pick another one';
  v := public.featured_add(s3);
  assert jsonb_array_length(v->'on_station') = 2 and v->'on_station'->0->>'title' = 'Third', v->>'on_station';
  assert (select count(*) from public.radio_channel_pool('featured')) = 3;

  -- a hidden song, or one whose file came off the radio, does not play
  update public.songs set hidden_at = now() where id = s3;
  update public.radio_tracks set on_radio = false where song_id = s2;
  assert (select count(*) from public.radio_channel_pool('featured')) = 1;
  assert not (public.featured_mine()->'on_station'->0->>'playing')::boolean;
  -- a song that changes hands leaves the station
  update public.songs set owner_id = a where id = bs;
  assert (select count(*) from public.radio_channel_pool('featured')) = 0;
  assert position('featured' in pg_temp.dial()) = 0 and public.radio_channel_now('featured')->'channel'->>'id' = 'onus';
  -- the month is the station's month, not UTC's
  assert m0 = date_trunc('month', now() at time zone 'America/Chicago')::date;
end $$;
-- nobody reads or writes the table directly, and only signed-in people can call in
set role authenticated;
do $$ begin perform 1 from public.featured_adds; raise exception 'open'; exception when insufficient_privilege then null; end $$;
do $$ begin insert into public.featured_adds (user_id, month) values ('00000000-0000-4000-8000-000000000001', '2030-01-01'); raise exception 'open'; exception when insufficient_privilege then null; end $$;
do $$ begin assert public.featured_mine() ? 'can_add'; end $$;
set role anon;
do $$ begin perform public.featured_mine(); raise exception 'open'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.featured_add(gen_random_uuid()); raise exception 'open'; exception when insufficient_privilege then null; end $$;
do $$ begin assert public.radio_lineup() ? 'opening'; end $$;
reset role;
