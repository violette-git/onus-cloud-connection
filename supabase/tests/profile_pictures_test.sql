create function pg_temp.ok(what text, good boolean) returns void language plpgsql as $$ begin
  if good is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.says(q text) returns text language plpgsql as $$ begin execute q; return 'nothing'; exception when others then return sqlerrm; end $$;
create function pg_temp.k(n int) returns text language sql as $$ select 'pics/' || lpad(to_hex(n), 32, '0') || '.jpg' $$;
create function pg_temp.put(who int, kind text, n int, sz int default 90000, late int default 600, spoil text default '') returns json language plpgsql as $$
declare u uuid := ('00000000-0000-4000-8000-00000000000' || who)::uuid; e bigint := floor(extract(epoch from now()))::bigint + late; begin
  perform set_config('request.uid', u::text, false);
  return public.profile_picture_set(kind, pg_temp.k(n), sz, e, encode(extensions.hmac(format('pic1|%s|%s|%s|%s|%s', u, kind, pg_temp.k(n), sz, e), repeat('s', 40), 'sha256'), 'hex') || spoil);
end $$;
do $$
declare j json; a uuid := '00000000-0000-4000-8000-000000000001'; b uuid := '00000000-0000-4000-8000-000000000002'; m uuid := '00000000-0000-4000-8000-000000000004'; p public.profiles; keys text[];
begin
  j := pg_temp.put(1, 'avatar', 1);
  select * into p from public.profiles where id = a;
  perform pg_temp.ok('a picture goes on the profile', p.avatar_url = 'https://onus.social/api/picture/' || substr(pg_temp.k(1), 6) and j->>'url' = p.avatar_url and p.banner_url is null and j->>'old' = '[]');
  j := pg_temp.put(1, 'avatar', 2);
  perform pg_temp.ok('a new one replaces it and hands back the old file', (j->'old'->>0) = pg_temp.k(1) and json_array_length(j->'old') = 1);
  j := pg_temp.put(1, 'banner', 3);
  perform pg_temp.ok('a banner leaves the picture alone, and a file still waiting is handed back again', (select avatar_url like '%2.jpg' and banner_url like '%3.jpg' from public.profiles where id = a) and (j->'old'->>0) = pg_temp.k(1));
  perform pg_temp.ok('someone else cannot mark the file gone', (select set_config('request.uid', b::text, false)) is not null and public.profile_pictures_purged(array[pg_temp.k(1)]) = 0);
  perform set_config('request.uid', a::text, false);
  perform pg_temp.ok('its owner can, once, and never one in use', public.profile_pictures_purged(array[pg_temp.k(1), pg_temp.k(2)]) = 1 and public.profile_pictures_purged(array[pg_temp.k(1)]) = 0);
  perform pg_temp.ok('a changed ticket is refused', pg_temp.says($q$select pg_temp.put(1, 'avatar', 4, 9, 600, 'x')$q$) like 'This upload could not be checked%');
  perform pg_temp.ok('an old ticket is refused', pg_temp.says($q$select pg_temp.put(1, 'avatar', 4, 9, -5)$q$) like 'The upload took too long%');
  perform pg_temp.ok('an unknown kind is refused', pg_temp.says($q$select pg_temp.put(1, 'cover', 4)$q$) like 'Pick the profile picture%');
  perform pg_temp.ok('too large is refused', pg_temp.says($q$select pg_temp.put(1, 'avatar', 4, 2000000)$q$) like '%byte_size%');
  perform pg_temp.ok('a refusal changes nothing', (select avatar_url like '%2.jpg' from public.profiles where id = a) and (select count(*) = 3 from public.profile_pictures));
  perform pg_temp.ok('a file cannot be used by two people', pg_temp.says($q$select pg_temp.put(2, 'avatar', 2)$q$) like '%duplicate key%');
  for i in 10..29 loop perform pg_temp.put(2, 'avatar', i); end loop;
  perform pg_temp.ok('20 changes a day', pg_temp.says($q$select pg_temp.put(2, 'banner', 30)$q$) like 'You can change your pictures 20 times a day%' and (select count(*) = 1 from public.profile_pictures where owner_id = b and in_use));
  update public.profile_pictures set created_at = now() - interval '3 days', purged_at = case when in_use then null else now() - interval '3 days' end where owner_id = b;
  perform pg_temp.put(2, 'banner', 30);
  perform pg_temp.ok('old notes are tidied, the picture in use stays', (select count(*) = 2 from public.profile_pictures where owner_id = b));
  -- a linked picture
  update public.profiles set avatar_url = 'https://example.com/me.png' where id = '00000000-0000-4000-8000-000000000003';
  perform set_config('request.uid', '00000000-0000-4000-8000-000000000003', false);
  j := public.profile_picture_clear('avatar');
  perform pg_temp.ok('a linked picture can be taken off', j->>'old' = '[]' and (select avatar_url is null from public.profiles where id = '00000000-0000-4000-8000-000000000003'));
  -- moderators
  perform pg_temp.ok('members cannot remove other pictures', pg_temp.says(format('select public.admin_picture_remove(%L, ''avatar'')', a)) = 'Not for you');
  insert into public.reports (target_type, target_id, reason) values ('profile', a, 'Bad banner'), ('profile', b, 'other'), ('song', a, 'other');
  perform set_config('request.uid', m::text, false);
  j := public.admin_picture_remove(a, 'banner', 'not ok');
  perform pg_temp.ok('a moderator can, and gets the file to delete', (j->'old'->>0) = pg_temp.k(3) and (select banner_url is null and avatar_url is not null from public.profiles where id = a));
  perform pg_temp.ok('that settles the reports on that profile only', (select count(*) = 1 from public.reports where status = 'actioned' and target_id = a and target_type = 'profile') and (select count(*) = 2 from public.reports where status = 'open'));
  perform pg_temp.ok('and is in the audit log', (select detail->>'kind' = 'banner' and detail->>'was_link' = 'false' from public.audit where action = 'picture.remove'));
  perform pg_temp.ok('a moderator can mark the file gone', public.profile_pictures_purged(array[pg_temp.k(3)]) = 1);
  perform pg_temp.ok('twice says it is gone', pg_temp.says(format('select public.admin_picture_remove(%L, ''banner'')', a)) = 'That picture is already gone');
  -- the account
  insert into public.songs values ('10000000-0000-4000-8000-000000000001', a);
  insert into public.radio_tracks values ('10000000-0000-4000-8000-000000000001', a, 'radio/' || repeat('a', 32) || '.wav', null);
  perform set_config('request.uid', a::text, false);
  keys := public.delete_my_account('artist1');
  perform pg_temp.ok('deleting the account hands back its song file and its picture', (select array_agg(x order by x) from unnest(keys) x) = array[pg_temp.k(2), 'radio/' || repeat('a', 32) || '.wav']);
  perform pg_temp.ok('and nothing of it stays', not exists (select 1 from public.profile_pictures where owner_id = a) and (select count(*) = 2 from public.account_deleted_files where account_id = a));
  perform pg_temp.ok('both leave the list', public.account_files_purged(keys) = 2);
  perform pg_temp.ok('once the files are gone', not exists (select 1 from public.account_deleted_files));
end $$;
set role authenticated;
do $$ begin
  perform pg_temp.ok('members cannot read the file list', pg_temp.says('select * from public.profile_pictures') like 'permission denied%');
  perform pg_temp.ok('or call the inner step', pg_temp.says('select public.profile_picture_drop(gen_random_uuid(), ''avatar'')') like 'permission denied%');
end $$;
reset role; set role anon;
do $$ begin
  perform pg_temp.ok('signed-out visitors can change nothing', pg_temp.says('select public.profile_picture_clear(''avatar'')') like 'permission denied%' and pg_temp.says('select public.profile_picture_set(''avatar'', '''', 1, 1, '''')') like 'permission denied%');
end $$;
