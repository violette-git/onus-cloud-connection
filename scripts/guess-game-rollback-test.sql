do $t$
declare v_log text := ''; v_a uuid; v_b uuid; v_owner uuid; v_r jsonb; v_item uuid; v_secret text; v_exp bigint; v_tk text; v_n int; v_song uuid;
begin
  -- label every song with a file so the pool has songs (rolled back)
  update public.songs s set ai_level = (array['ai_generated','ai_core','ai_production','no_ai'])[1 + (abs(hashtext(s.id::text)) % 4)];
  select count(*) into v_n from game_private.pool();
  v_log := v_log || format('pool=%s; ', v_n);
  -- two players: pick two profiles who own no songs if possible, else any
  select id into v_a from public.profiles p where not exists (select 1 from public.songs where owner_id = p.id) limit 1;
  select id into v_b from public.profiles p where p.id <> v_a limit 1;
  select owner_id into v_owner from public.songs group by owner_id order by count(*) desc limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
  v_r := public.game_daily();
  v_log := v_log || format('daily_items=%s pool=%s; ', jsonb_array_length(v_r->'items'), v_r->>'pool');
  if (v_r->'items'->0->'song') <> 'null'::jsonb then raise exception 'song leaked before guess'; end if;
  -- same round again
  if public.game_daily()->'items' <> v_r->'items' then raise exception 'daily changed'; end if;
  v_item := (v_r->'items'->0->>'id')::uuid;
  v_r := public.game_guess(v_item, 'ai', 3);
  v_log := v_log || format('guess1 truth=%s pts=%s title?=%s; ', v_r->>'truth', v_r->>'points', (v_r->'song'->>'title') is not null);
  -- second guess changes nothing
  if public.game_guess(v_item, 'human', 1)->>'guess' <> 'ai' then raise exception 'guess changed'; end if;
  -- finish daily
  for v_n in 1..4 loop perform public.game_guess(((public.game_daily())->'items'->v_n->>'id')::uuid, 'ai_human', 2); end loop;
  v_r := public.game_me();
  v_log := v_log || format('me=%s; ', v_r);
  v_r := public.game_next();
  v_log := v_log || format('next item? %s; ', (v_r->'item') is not null and v_r->'item' <> 'null'::jsonb);
  -- no repeats: songs unique per player is a table constraint; check own songs not served
  select count(*) into v_n from game_private.items i join public.songs s on s.id = i.song_id where i.player = v_a and s.owner_id = v_a;
  if v_n > 0 then raise exception 'own song served'; end if;
  -- other player cannot guess A's item
  perform set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
  begin perform public.game_guess(v_item, 'ai', 1); raise exception 'B guessed A item'; exception when others then
    if sqlerrm = 'B guessed A item' then raise; end if; v_log := v_log || 'B blocked; '; end;
  -- clip source with ticket
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  v_exp := extract(epoch from now())::bigint + 60;
  v_tk := v_exp || '.' || encode(extensions.hmac(format('gc1|clip|%s|%s', v_item, v_exp), v_secret, 'sha256'), 'hex');
  v_r := public.game_clip_source(v_item, v_tk);
  v_log := v_log || format('clip=%s; ', v_r - 'key');
  begin perform public.game_clip_source(v_item, v_exp || '.' || repeat('0', 64)); raise exception 'bad ticket passed'; exception when others then
    if sqlerrm = 'bad ticket passed' then raise; end if; v_log := v_log || 'bad ticket blocked; '; end;
  -- stats and leaderboard
  select song_id into v_song from game_private.items where id = v_item;
  v_log := v_log || format('stats=%s; lb=%s; ', public.game_song_stats(v_song), jsonb_array_length(public.game_leaderboard()));
  -- artist hook set
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  select s.id into v_song from public.songs s where s.owner_id = v_owner and exists (select 1 from public.radio_tracks t where t.song_id = s.id and t.duration_ms > 60000) limit 1;
  v_log := v_log || format('set=%s; status=%s; ', public.song_game_set(v_song, 20000, 25000, false), public.song_game_status(v_song));
  begin perform public.song_game_set(v_song, 20000, 45000, false); raise exception 'long clip passed'; exception when others then
    if sqlerrm = 'long clip passed' then raise; end if; v_log := v_log || 'long clip blocked; '; end;
  -- radio channel
  select count(*) into v_n from public.radio_channel_pool('people');
  v_log := v_log || format('people_pool=%s onus_pool=%s; ', v_n, (select count(*) from public.radio_channel_pool('onus')));
  -- admin
  begin v_r := public.admin_game_overview(); v_log := v_log || format('admin=%s; ', v_r - 'flags'); exception when others then v_log := v_log || 'admin: ' || sqlerrm || '; '; end;
  raise exception 'RESULT:%', v_log;
end $t$;
