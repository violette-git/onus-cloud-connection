-- Rolled-back test for 20261221063000_onus_challenges_curators_videos.sql (never commits).
-- Run as: begin; <this file's PRE part>; <migration>; <this file's CHECK part>.
-- The DO block always ends with raise exception 'RESULT:...', so the whole transaction rolls back.
-- PRE (stub for the core migration when it is not applied yet; harmless when it is):
--   alter table public.songs add column if not exists radio_ok boolean not null default true;
--   create temp table _t_before as select c.id, (select count(*) from public.radio_channel_pool(c.id))::int n from public.radio_channels c;

-- CHECK:
do $$
declare
  log text := '';
  v_admin uuid; v_artist uuid; v_req_user uuid; v_cur uuid;
  v_songs uuid[]; v_admin_song uuid; v_req uuid; v_ch public.challenges%rowtype; v_e public.challenge_entries%rowtype;
  v_q public.curator_queue%rowtype; v_n int; v_j jsonb; r record; v_ok boolean;
  procedure_as text;
begin
  -- actors: an admin, the artist with the most radio-ready songs (not the admin), two other profiles
  select user_id into v_admin from public.radio_admins limit 1;
  select s.owner_id, array_agg(distinct s.id) into v_artist, v_songs
  from public.songs s where public.song_radio_ready(s.id) and s.owner_id <> v_admin
  group by s.owner_id order by count(*) desc limit 1;
  select s.id into v_admin_song from public.songs s where s.owner_id = v_admin limit 1;
  select id into v_req_user from public.profiles where id not in (v_admin, v_artist) order by id limit 1;
  select id into v_cur from public.profiles where id not in (v_admin, v_artist, v_req_user) order by id limit 1;
  log := log || format('actors ok=%s songs=%s; ', v_admin is not null and v_artist is not null and v_req_user is not null and v_cur is not null, cardinality(v_songs));

  -- 1. pools unchanged for existing channels, new channel empty
  for r in select b.id, b.n as before, (select count(*) from public.radio_channel_pool(b.id))::int as after from _t_before b order by b.id loop
    log := log || format('pool %s %s->%s %s; ', r.id, r.before, r.after, case when r.before = r.after then 'SAME' else 'CHANGED!' end);
  end loop;
  select count(*) into v_n from public.radio_channel_pool('picks');
  log := log || format('picks pool=%s; ', v_n);

  -- 2. lineup and now for every channel
  v_j := public.radio_lineup();
  log := log || format('lineup channels=%s ids=%s; ', jsonb_array_length(v_j->'channels'),
    (select string_agg(x->>'id' || ':' || (x->>'track_count'), ',') from jsonb_array_elements(v_j->'channels') x));
  for r in select id from public.radio_channels where enabled order by sort loop
    v_j := public.radio_channel_now(r.id);
    log := log || format('now %s ch=%s on_air=%s items=%s; ', r.id, v_j->'channel'->>'id', v_j->>'on_air', jsonb_array_length(v_j->'items'));
  end loop;

  -- 3. challenges
  insert into public.song_requests (requester_id, title, brief, status) values (v_req_user, 'Test rain song', 'A song about rain on a tin roof', 'open') returning id into v_req;
  perform set_config('request.jwt.claims', json_build_object('sub', v_artist, 'role', 'authenticated')::text, true);
  begin perform public.challenge_from_top_request(); log := log || 'FAIL nonadmin drafted; ';
  exception when others then log := log || 'ok nonadmin blocked; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  v_ch := public.challenge_from_top_request();
  log := log || format('drafted status=%s from_req=%s monday=%s len=%s; ', v_ch.status, v_ch.from_request_id = v_req,
    extract(isodow from v_ch.starts_at at time zone 'America/Chicago') = 1 and (v_ch.starts_at at time zone 'America/Chicago')::time = '00:00', v_ch.ends_at - v_ch.starts_at);
  begin perform public.challenge_from_top_request(); log := log || 'FAIL same request twice; ';
  exception when others then log := log || 'ok one challenge per request; '; end;
  v_ch := public.challenge_set_status(v_ch.id, 'open');
  update public.challenges set starts_at = now() - interval '1 hour', ends_at = now() + interval '6 days' where id = v_ch.id;
  perform set_config('request.jwt.claims', json_build_object('sub', v_artist, 'role', 'authenticated')::text, true);
  v_e := public.challenge_enter(v_ch.id, v_songs[1], 'my entry');
  log := log || format('entered=%s; ', v_e.id is not null);
  begin perform public.challenge_enter(v_ch.id, v_songs[2], null); log := log || 'FAIL second entry; ';
  exception when others then log := log || 'ok one entry each; '; end;
  begin perform public.challenge_shortlist(v_e.id, true); log := log || 'FAIL entrant shortlisted; ';
  exception when others then log := log || 'ok entrant cannot shortlist; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_req_user, 'role', 'authenticated')::text, true);
  begin perform public.challenge_enter(v_ch.id, v_songs[2], null); log := log || 'FAIL judge entered; ';
  exception when others then log := log || 'ok judge cannot enter; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_cur, 'role', 'authenticated')::text, true);
  begin perform public.challenge_enter(v_ch.id, v_songs[2], null); log := log || 'FAIL other''s song entered; ';
  exception when others then log := log || 'ok own songs only; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_req_user, 'role', 'authenticated')::text, true);
  v_e := public.challenge_shortlist(v_e.id, true);
  log := log || format('requester shortlisted=%s; ', v_e.shortlisted_at is not null);
  begin perform public.challenge_pick_winners(v_ch.id, array[v_e.id]); log := log || 'FAIL winners while open; ';
  exception when others then log := log || 'ok no winners while open; '; end;
  v_ch := public.challenge_set_status(v_ch.id, 'judging');
  begin perform public.challenge_pick_winners(v_ch.id, array[v_e.id, v_e.id]); log := log || 'FAIL duplicate winners; ';
  exception when others then log := log || 'ok distinct winners; '; end;
  v_ch := public.challenge_pick_winners(v_ch.id, array[v_e.id]);
  log := log || format('closed=%s; ', v_ch.status);
  select count(*) into v_n from public.profile_badges where profile_id = v_artist and kind = 'challenge_winner';
  log := log || format('badge=%s; ', v_n);
  select count(*) into v_n from public.home_features where profile_id = v_artist;
  log := log || format('home_feature=%s; ', v_n);
  select count(*) into v_n from public.radio_channel_pool('picks');
  log := log || format('picks pool after win=%s; ', v_n);

  -- 4. curator queue
  insert into public.curators (user_id, note) values (v_cur, 'test');
  perform set_config('request.jwt.claims', json_build_object('sub', v_artist, 'role', 'authenticated')::text, true);
  v_q := public.curator_send(v_songs[2], 'hear this');
  log := log || format('sent left=%s; ', public.curator_sends_left());
  begin perform public.curator_send(v_songs[2], null); log := log || 'FAIL resend; ';
  exception when others then log := log || 'ok no resend; '; end;
  begin perform public.curator_send(v_admin_song, null); log := log || 'FAIL sent other''s song; ';
  exception when others then log := log || 'ok own song only; '; end;
  if cardinality(v_songs) >= 5 then
    perform public.curator_send(v_songs[3], null); perform public.curator_send(v_songs[4], null);
    begin perform public.curator_send(v_songs[5], null); log := log || 'FAIL 4th send; ';
    exception when others then log := log || 'ok 3 a week; '; end;
  end if;
  begin perform public.curator_verdict(v_q.id, 'pick', null); log := log || 'FAIL non-curator verdict; ';
  exception when others then log := log || 'ok curators only; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_cur, 'role', 'authenticated')::text, true);
  select count(*) into v_n from public.curator_queue_next(20);
  log := log || format('curator sees=%s; ', v_n);
  perform public.curator_verdict(v_q.id, 'pick', 'great');
  select count(*) into v_n from public.radio_channel_pool('picks');
  log := log || format('picks pool after pick=%s; ', v_n);
  perform public.curator_verdict(v_q.id, 'pass', null);
  select count(*) into v_n from public.radio_channel_pool('picks');
  log := log || format('after change to pass=%s; ', v_n);
  perform public.curator_verdict(v_q.id, 'pick', null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_artist, 'role', 'authenticated')::text, true);
  perform public.curator_withdraw(v_q.id);
  select count(*) into v_n from public.radio_channel_pool('picks');
  log := log || format('after withdraw=%s; ', v_n);

  -- 5. RLS
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', v_artist, 'role', 'authenticated')::text, true);
    insert into public.challenge_entries (challenge_id, entrant_id, song_id) values (v_ch.id, v_artist, v_songs[3]);
    log := log || 'FAIL direct entry insert; ';
  exception when others then log := log || 'ok no direct entry insert; '; end;
  reset role;
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    select count(*) into v_n from public.curator_queue;
    log := log || format('noncurator stranger sees queue=%s; ', v_n);
    perform set_config('request.jwt.claims', json_build_object('sub', v_cur, 'role', 'authenticated')::text, true);
    select count(*) into v_n from public.curator_queue;
    log := log || format('curator sees queue rows=%s; ', v_n);
    reset role;
  exception when others then reset role; log := log || 'FAIL rls read ' || sqlerrm || '; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.challenge_save(null, 'Draft only', 'hidden draft', now(), now() + interval '7 days');
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '', true);
    select count(*) into v_n from public.challenges;
    log := log || format('anon sees challenges=%s (draft hidden); ', v_n);
    select count(*) into v_n from public.profile_badges;
    log := log || format('anon badges=%s; ', v_n);
    select count(*) into v_n from public.home_features;
    log := log || format('anon home=%s; ', v_n);
    v_j := public.radio_lineup();
    log := log || format('anon lineup=%s; ', jsonb_array_length(v_j->'channels'));
    reset role;
  exception when others then reset role; log := log || 'FAIL anon ' || sqlerrm || '; '; end;

  -- 6. videos
  insert into public.videos (owner_id, title, youtube_id) values (v_artist, 'yt', 'dQw4w9WgXcQ');
  select provider into procedure_as from public.videos where owner_id = v_artist and title = 'yt';
  log := log || format('yt default provider=%s; ', procedure_as);
  insert into public.videos (owner_id, title, provider, external_id, song_id, made_with, ai_level)
  values (v_artist, 'tt', 'tiktok', '6718335390845095173', v_songs[1], 'veo', 'ai_generated');
  insert into public.videos (owner_id, title, provider, external_id) values (v_artist, 'vm', 'vimeo', '76979871');
  log := log || 'ok tiktok+vimeo insert; ';
  begin insert into public.videos (owner_id, title, provider, external_id) values (v_artist, 'bad', 'vimeo', 'abc'); log := log || 'FAIL vimeo abc; ';
  exception when others then log := log || 'ok vimeo digits; '; end;
  begin insert into public.videos (owner_id, title, provider, youtube_id, external_id) values (v_artist, 'bad', 'tiktok', 'dQw4w9WgXcQ', '6718335390845095173'); log := log || 'FAIL tiktok with yt id; ';
  exception when others then log := log || 'ok tiktok no yt id; '; end;
  begin insert into public.videos (owner_id, title, youtube_id, song_id) values (v_artist, 'bad', 'dQw4w9WgXcQ', v_admin_song); log := log || 'FAIL other''s song on video; ';
  exception when others then log := log || 'ok own song on video; '; end;
  begin insert into public.videos (owner_id, title, youtube_id, made_with) values (v_artist, 'bad', 'dQw4w9WgXcQ', 'sora'); log := log || 'FAIL made_with sora; ';
  exception when others then log := log || 'ok made_with list; '; end;

  -- 7. existing channels still the same after all of that
  for r in select b.id, b.n as before, (select count(*) from public.radio_channel_pool(b.id))::int as after from _t_before b order by b.id loop
    if r.before <> r.after then log := log || format('CHANGED at end %s %s->%s; ', r.id, r.before, r.after); end if;
  end loop;
  raise exception 'RESULT:%', log;
end $$;
