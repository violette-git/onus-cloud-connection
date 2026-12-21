-- Rolled-back test for supabase/migrations/20261221200000_onus_admin_console.sql.
-- Run as ONE query: `begin;` + the migration file + this file. The final raise rolls everything back:
--   (echo 'begin;'; cat supabase/migrations/20261221200000_onus_admin_console.sql scripts/admin-db-test.sql) > /tmp/admin-test.sql
-- Expected: ERROR P0001 RESULT:{"bad": [], "ok_count": 40+, ...}. The query updates auth.users and deletes
-- auth.sessions rows for a throwaway member inside the transaction, so the Supabase tool may ask to confirm.
-- Owner below is the first radio_admins row (funkfuture). A throwaway member is created and rolled back.

create or replace function pg_temp.trim_json(j jsonb, n int default 3) returns jsonb language sql as $$
  select case jsonb_typeof(j)
    when 'array' then coalesce((select jsonb_agg(pg_temp.trim_json(e, n) order by o) from jsonb_array_elements(j) with ordinality x(e, o) where o <= n), '[]'::jsonb)
    when 'object' then (select jsonb_object_agg(k, pg_temp.trim_json(v, n)) from jsonb_each(j) y(k, v))
    else j end;
$$;

do $$
declare
  v_owner uuid := '9c592475-f8f6-448c-9a17-eafe7a322f90';
  v_owner_claims text := '{"sub":"9c592475-f8f6-448c-9a17-eafe7a322f90","role":"authenticated"}';
  v_t uuid := gen_random_uuid(); v_t_claims text; v_t_handle text;
  v_song uuid; v_comment uuid; v_fake uuid := gen_random_uuid(); v_track uuid; v_prov_song uuid; v_prov_track uuid;
  v_j json; v_n int; v_fp text; v_b boolean; v_txt text; v_ts timestamptz;
  s jsonb := '{}'::jsonb;  -- samples
  ok text[] := array[]::text[]; bad text[] := array[]::text[];
begin
  -- ---------- setup as postgres ----------
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (v_t, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admtest-' || left(v_t::text, 8) || '@example.invalid',
          jsonb_build_object('handle', 'admtest' || left(replace(v_t::text, '-', ''), 6)), now(), now());
  select handle::text into v_t_handle from public.profiles where id = v_t;
  v_t_claims := json_build_object('sub', v_t, 'role', 'authenticated')::text;
  insert into public.songs (owner_id, suno_url, title) values (v_t, 'https://suno.com/song/' || gen_random_uuid(), 'Admin test song') returning id into v_song;
  insert into public.comments (author_id, song_id, body) values (v_t, v_song, 'Admin test comment') returning id into v_comment;
  insert into public.reports (reporter_id, target_type, target_id, reason) values
    (v_owner, 'song', v_song, 'test reason one'), (v_owner, 'comment', v_comment, 'test reason two'),
    (v_owner, 'forum_topic', v_fake, 'test reason three');
  select id into v_track from public.radio_tracks where uploader_id <> v_owner and status <> 'removed' limit 1;
  if v_track is null then select id into v_track from public.radio_tracks limit 1; end if;
  if v_track is not null then
    insert into public.radio_reports (track_id, reporter_id, reason) values (v_track, v_t, 'test radio report') on conflict do nothing;
  end if;
  select t.song_id, t.id into v_prov_song, v_prov_track from public.radio_tracks t where t.status = 'active' and t.on_radio order by t.created_at desc limit 1;
  ok := ok || format('setup user %s song %s track %s prov %s', v_t_handle, v_song is not null, v_track is not null, v_prov_song is not null);

  -- ---------- as the owner ----------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_owner_claims, true);

  begin
    v_n := public.track_events(jsonb_build_array(
      jsonb_build_object('kind', 'page_view', 'anon_id', 'testanon_123', 'path', '/songs/:id', 'ref', 'https://www.tiktok.com/@x/video/1?utm=y'),
      jsonb_build_object('kind', 'page_view', 'anon_id', 'testanon_123', 'path', '/'),
      jsonb_build_object('kind', 'page_view', 'anon_id', 'testanon_456', 'path', '/radio'),
      jsonb_build_object('kind', 'song_play', 'anon_id', 'testanon_123', 'song_id', v_song),
      jsonb_build_object('kind', 'radio_listen', 'anon_id', 'testanon_123', 'channel_id', 'onus'),
      jsonb_build_object('kind', 'radio_listen', 'anon_id', 'testanon_123', 'channel_id', 'onus'),
      jsonb_build_object('kind', 'radio_listen', 'anon_id', 'testanon_456', 'channel_id', 'nope'),
      jsonb_build_object('kind', 'bogus', 'anon_id', 'testanon_123'),
      jsonb_build_object('kind', 'page_view', 'anon_id', 'bad id!'),
      '"not an object"'::jsonb));
    if v_n = 5 then ok := ok || text 'track_events kept 5 of 10'; else bad := bad || format('track_events kept %s, wanted 5', v_n); end if;
    perform public.log_client_error(jsonb_build_object('source', 'web', 'anon_id', 'testanon_123', 'message', 'Cannot read x of undefined (id 1234) mail me a@b.co',
      'stack', E'TypeError: x\n    at Foo (https://onus.social/assets/index-abc12345.js?v=1:10:20)', 'path', '/songs/:id?x=1', 'release', '0.1.2'));
    perform public.log_client_error(jsonb_build_object('source', 'web', 'anon_id', 'testanon_123', 'message', 'Cannot read x of undefined (id 99) mail me z@q.io',
      'stack', E'TypeError: x\n    at Foo (https://onus.social/assets/index-def67890.js:11:2)', 'path', '/songs/:id'));
    v_fp := public.admin_errors('open')::jsonb -> 0 ->> 'fingerprint';
    v_j := public.admin_errors('open');
    if exists (select 1 from json_array_elements(v_j) e where (e->>'count')::int = 2 and e->>'message' like '%[email]%') then ok := ok || text 'errors grouped (count 2, email stripped)';
    else bad := bad || ('errors not grouped: ' || left(v_j::text, 300)); end if;
    s := s || jsonb_build_object('admin_errors', v_j);
    s := s || jsonb_build_object('admin_error_events', public.admin_error_events(v_fp));
  exception when others then bad := bad || ('tracking: ' || sqlerrm); end;

  begin
    s := s || jsonb_build_object('admin_whoami', public.admin_whoami());
    if (s->'admin_whoami'->>'role') = 'owner' then ok := ok || text 'whoami owner'; else bad := bad || text 'whoami not owner'; end if;
    s := s || jsonb_build_object('admin_overview', public.admin_overview());
    if jsonb_array_length(s->'admin_overview'->'series') = 30 and (s->'admin_overview'->'kpis'->>'listeners_now')::int >= 1
       and (s->'admin_overview'->'kpis'->>'open_reports')::int >= 3 then ok := ok || text 'overview shape';
    else bad := bad || ('overview: ' || left((s->'admin_overview'->'kpis')::text, 300)); end if;
    s := s || jsonb_build_object('admin_analytics', public.admin_analytics(30));
    if jsonb_array_length(s->'admin_analytics'->'series') = 30 and jsonb_array_length(s->'admin_analytics'->'funnel') = 4
       and (s->'admin_analytics'->'sources'->0->>'ref') = 'tiktok.com' then ok := ok || text 'analytics shape';
    else bad := bad || ('analytics: ' || left((s->'admin_analytics' - 'series')::text, 400)); end if;
    s := s || jsonb_build_object('admin_listeners', public.admin_listeners());
    if (s->'admin_listeners'->>'total_now')::int >= 1 and jsonb_array_length(s->'admin_listeners'->'hourly') = 24 then ok := ok || text 'listeners shape';
    else bad := bad || ('listeners: ' || left((s->'admin_listeners' - 'hourly')::text, 300)); end if;
    s := s || jsonb_build_object('admin_users', public.admin_users(null, 50, 0));
    s := s || jsonb_build_object('admin_users_search', public.admin_users(v_t_handle, 5, 0));
    if (s->'admin_users_search'->>'total')::int = 1 and (s->'admin_users_search'->'rows'->0->>'email') like 'admtest-%' then ok := ok || text 'users search + owner email';
    else bad := bad || ('users search: ' || left((s->'admin_users_search')::text, 300)); end if;
    s := s || jsonb_build_object('admin_user_detail', public.admin_user_detail(v_t));
    s := s || jsonb_build_object('admin_songs', public.admin_songs(null, 'all', 50, 0));
    s := s || jsonb_build_object('admin_provenance_queue', public.admin_provenance_queue());
    s := s || jsonb_build_object('admin_mod_queue', public.admin_mod_queue('open'));
    if jsonb_array_length(s->'admin_mod_queue') >= 3 then ok := ok || text 'mod queue has the test reports'; else bad := bad || text 'mod queue short'; end if;
    s := s || jsonb_build_object('admin_health', public.admin_health());
    s := s || jsonb_build_object('admin_roles_list', public.admin_roles_list());
    if jsonb_array_length(s->'admin_roles_list') = 2 then ok := ok || text 'roles list 2 owners'; else bad := bad || ('roles list: ' || (s->'admin_roles_list')::text); end if;
  exception when others then bad := bad || ('reads: ' || sqlerrm); end;

  -- flags
  begin
    perform public.admin_flag_set('hosts', false);
    if not (select enabled from public.feature_flags where key = 'hosts') then ok := ok || text 'flag off'; else bad := bad || text 'flag still on'; end if;
    perform public.admin_flag_set('hosts', true);
    begin perform public.admin_flag_set('nope', true); bad := bad || text 'unknown flag accepted';
    exception when others then ok := ok || text 'unknown flag refused'; end;
  exception when others then bad := bad || ('flags: ' || sqlerrm); end;

  -- moderation: hide the song and the comment, dismiss the fake and radio reports
  begin
    perform public.admin_mod_resolve('song', v_song, 'hide', 'test hide');
    perform public.admin_mod_resolve('comment', v_comment, 'hide', null);
    perform public.admin_mod_resolve('other', v_fake, 'dismiss', 'not real');
    if v_track is not null then perform public.admin_mod_resolve('radio_track', v_track, 'dismiss', null); end if;
    begin perform public.admin_mod_resolve('profile', v_t, 'hide', null); bad := bad || text 'profile hide accepted';
    exception when others then ok := ok || text 'profile hide refused'; end;
    if jsonb_array_length(public.admin_mod_queue('open')::jsonb) = 0 then ok := ok || text 'queue empty after resolve';
    else bad := bad || ('queue after resolve: ' || left(public.admin_mod_queue('open')::text, 300)); end if;
    s := s || jsonb_build_object('admin_mod_queue_actioned', public.admin_mod_queue('actioned'));
    v_j := public.admin_songs('admin test', 'hidden', 10, 0);
    if (v_j->>'total')::int = 1 then ok := ok || text 'songs hidden filter'; else bad := bad || ('songs hidden filter: ' || left(v_j::text, 200)); end if;
    begin v_j := public.admin_song_detail(v_song)::jsonb; if v_j is not null then ok := ok || text 'song detail'; s := s || jsonb_build_object('admin_song_detail', v_j); else bad := bad || text 'song detail null'; end if;
    exception when others then bad := bad || ('song detail: ' || sqlerrm); end;
    -- moderators still see hidden rows through RLS
    if exists (select 1 from public.songs where id = v_song) then ok := ok || text 'owner sees hidden song'; else bad := bad || text 'owner cannot see hidden song'; end if;
  exception when others then bad := bad || ('moderation: ' || sqlerrm); end;

  -- provenance reject then approve
  if v_prov_song is not null then
    begin
      perform public.admin_provenance_set(v_prov_song, 'reject', 'test');
      reset role;
      select on_radio into v_b from public.radio_tracks where id = v_prov_track;
      select provenance_status into v_txt from public.songs where id = v_prov_song;
      if not v_b and v_txt = 'no_record' then ok := ok || text 'provenance reject took file off radio'; else bad := bad || format('reject: on_radio %s status %s', v_b, v_txt); end if;
      set local role authenticated; perform set_config('request.jwt.claims', v_owner_claims, true);
      perform public.admin_provenance_set(v_prov_song, 'approve', null);
      reset role;
      select on_radio into v_b from public.radio_tracks where id = v_prov_track;
      select provenance_status || '/' || provenance_source into v_txt from public.songs where id = v_prov_song;
      if v_b and v_txt = 'verified/admin_review' then ok := ok || text 'provenance approve restored radio'; else bad := bad || format('approve: on_radio %s status %s', v_b, v_txt); end if;
      set local role authenticated; perform set_config('request.jwt.claims', v_owner_claims, true);
      perform public.admin_provenance_set(v_prov_song, 'reset', null);
    exception when others then bad := bad || ('provenance: ' || sqlerrm); end;
  end if;

  -- errors status
  begin
    perform public.admin_error_set(v_fp, 'resolved');
    if jsonb_array_length(public.admin_errors('resolved')::jsonb) >= 1 then ok := ok || text 'error resolved'; else bad := bad || text 'error not resolved'; end if;
  exception when others then bad := bad || ('error_set: ' || sqlerrm); end;

  -- roles: make the test user a moderator, check caps, remove; last owner guard
  begin
    perform public.admin_role_set('@' || v_t_handle, 'moderator');
    perform set_config('request.jwt.claims', v_t_claims, true);
    v_j := public.admin_whoami();
    if v_j->>'role' = 'moderator' and not public.admin_can('analytics') and public.admin_can('ban') then ok := ok || text 'moderator caps';
    else bad := bad || ('moderator whoami: ' || v_j::text); end if;
    perform public.admin_overview();
    begin perform public.admin_analytics(7); bad := bad || text 'moderator got analytics';
    exception when others then if sqlerrm like 'Only ONUS admins%' then ok := ok || text 'moderator refused analytics'; else bad := bad || sqlerrm; end if; end;
    perform set_config('request.jwt.claims', v_owner_claims, true);
    perform public.admin_role_set(v_t_handle, null);
    perform public.admin_role_set('xperimentalist', 'curator');
    begin perform public.admin_role_set('funkfuture', null); bad := bad || text 'last owner removed';
    exception when others then if sqlerrm like '%at least one owner%' then ok := ok || text 'last owner kept'; else bad := bad || ('last owner: ' || sqlerrm); end if; end;
    s := s || jsonb_build_object('admin_roles_list_after', public.admin_roles_list());
  exception when others then bad := bad || ('roles: ' || sqlerrm); end;

  -- bans
  begin
    begin perform public.admin_user_ban((select id from public.profiles where handle::text = 'xperimentalist'), 7, 'x'); bad := bad || text 'admin banned';
    exception when others then ok := ok || text 'admin ban refused'; end;
    perform public.admin_user_ban(v_t, 7, 'test ban');
    reset role;
    select banned_until into v_ts from auth.users where id = v_t;
    if v_ts > now() + interval '6 days' then ok := ok || text 'auth.users banned_until set'; else bad := bad || format('banned_until %s', v_ts); end if;
    set local role authenticated; perform set_config('request.jwt.claims', v_owner_claims, true);
    s := s || jsonb_build_object('admin_user_detail_banned', public.admin_user_detail(v_t));
    perform public.admin_user_unban(v_t);
    reset role;
    select banned_until into v_ts from auth.users where id = v_t;
    if v_ts is null then ok := ok || text 'unban cleared'; else bad := bad || text 'unban left banned_until'; end if;
    set local role authenticated; perform set_config('request.jwt.claims', v_owner_claims, true);
  exception when others then bad := bad || ('bans: ' || sqlerrm); end;

  begin
    s := s || jsonb_build_object('admin_audit_list', (select jsonb_agg(x) from public.admin_audit_list(20, null) x));
    if jsonb_array_length(s->'admin_audit_list') >= 8 then ok := ok || text 'audit rows written'; else bad := bad || text 'few audit rows'; end if;
  exception when others then bad := bad || ('audit: ' || sqlerrm); end;

  -- ---------- as the plain member ----------
  perform set_config('request.jwt.claims', v_t_claims, true);
  begin
    perform public.admin_overview(); bad := bad || text 'member got overview';
  exception when others then if sqlerrm like 'Only ONUS admins can see this%' then ok := ok || text 'member refused'; else bad := bad || ('member: ' || sqlerrm); end if; end;
  begin
    if (public.admin_whoami()->>'role') is null then ok := ok || text 'member whoami null'; else bad := bad || text 'member has a role'; end if;
    if exists (select 1 from public.songs where id = v_song) then ok := ok || text 'author sees own hidden song'; else bad := bad || text 'author cannot see own hidden song'; end if;
    update public.songs set title = 'Admin test song 2', hidden_at = null where id = v_song;
    reset role;
    if (select hidden_at is not null and title = 'Admin test song 2' from public.songs where id = v_song) then ok := ok || text 'author cannot unhide'; else bad := bad || text 'author unhid'; end if;
    set local role authenticated; perform set_config('request.jwt.claims', v_t_claims, true);
    begin perform 1 from public.analytics_events limit 1; bad := bad || text 'member read analytics';
    exception when others then ok := ok || text 'analytics table closed'; end;
  exception when others then bad := bad || ('member checks: ' || sqlerrm); end;

  -- ---------- signed out ----------
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    if not exists (select 1 from public.songs where id = v_song) then ok := ok || text 'anon cannot see hidden song'; else bad := bad || text 'anon sees hidden song'; end if;
    if (select count(*) from public.feature_flags) = 4 then ok := ok || text 'anon reads flags'; else bad := bad || text 'anon flags'; end if;
    v_n := public.track_events(jsonb_build_array(jsonb_build_object('kind', 'page_view', 'anon_id', 'testanon_anon', 'path', '/')));
    if v_n = 1 then ok := ok || text 'anon tracks'; else bad := bad || text 'anon track failed'; end if;
    begin perform public.admin_whoami(); bad := bad || text 'anon ran admin_whoami';
    exception when others then ok := ok || text 'anon has no admin rpc'; end;
  exception when others then bad := bad || ('anon: ' || sqlerrm); end;
  reset role;

  -- song_files flag stops non-owner inserts
  begin
    update public.feature_flags set enabled = false where key = 'song_files';
    begin
      insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms, rights_confirmed_at)
      values (v_song, v_t, 'radio/' || md5(random()::text) || '.mp3', 'audio/mpeg', 1000, 60000, now());
      bad := bad || text 'song file added while paused';
    exception when others then
      if sqlerrm like '%paused%' then ok := ok || text 'song_files flag blocks'; else bad := bad || ('flag insert: ' || sqlerrm); end if;
    end;
  exception when others then bad := bad || ('flag guard: ' || sqlerrm); end;

  -- rate limit: 240 per anon id per 10 minutes
  begin
    insert into public.analytics_events (kind, anon_id) select 'page_view', 'ratelimit_1' from generate_series(1, 239);
    v_n := public.track_events(jsonb_build_array(
      jsonb_build_object('kind', 'page_view', 'anon_id', 'ratelimit_1'), jsonb_build_object('kind', 'page_view', 'anon_id', 'ratelimit_1')));
    if v_n = 1 then ok := ok || text 'rate limit 240'; else bad := bad || format('rate limit kept %s', v_n); end if;
  exception when others then bad := bad || ('rate: ' || sqlerrm); end;

  raise exception 'RESULT:%', jsonb_build_object('bad', to_jsonb(bad), 'ok_count', cardinality(ok), 'ok', to_jsonb(ok),
    'samples', pg_temp.trim_json(s, 3));
end $$;
