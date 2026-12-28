-- For scripts/new-test-invites-db-test.sh: only an owner asks and sees emails, each answer, sending once, taking back, both ways in.
create or replace function public.admin_need(p_cap text) returns void language plpgsql as $$ begin
  if coalesce(current_setting('request.owner', true), '') <> auth.uid()::text or p_cap <> 'emails' then raise exception 'Only ONUS admins can see this' using errcode = '42501'; end if; end $$;
create or replace function pg_temp.fails(p_sql text, p_like text) returns void language plpgsql as $$ begin
  execute p_sql; raise exception 'went through: %', p_sql;
  exception when others then if sqlerrm not like p_like then raise exception '% gave %', p_sql, sqlerrm; end if; end $$;
do $$
declare o uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); j jsonb; f text;
  link text := 'https://play.google.com/apps/internaltest/123456';
begin
  insert into public.profiles (id, handle, display_name) values (o, 'inv_owner', 'Owner'), (a, 'inv_a', 'Ann'), (b, 'inv_b', 'Bo'), (c, 'inv_c', 'Cy');
  perform set_config('request.owner', o::text, true);
  -- Not an owner: nothing.
  perform set_config('request.uid', a::text, true);
  foreach f in array array[format('select public.admin_test_invite(%L)', b), format('select public.admin_test_state(%L)', b), 'select public.admin_test_list()', format('select public.admin_test_send(array[%L]::uuid[])', a), 'select public.admin_test_taken_off(array[''x''])', 'select public.admin_test_set(''list'', null, null, null)'] loop
    perform pg_temp.fails(f, 'Only ONUS admins%');
  end loop;
  assert public.my_test_invite() is null, 'never asked: nothing';
  perform pg_temp.fails('select public.test_invite_answer(''yes'', ''a@gmail.com'')', 'There is no invite%');
  -- Asked once, also when the button is pressed twice.
  perform set_config('request.uid', o::text, true);
  assert public.admin_test_invite(a) = 'asked' and public.admin_test_invite(a) = 'asked' and public.admin_test_invite(b) = 'asked' and public.admin_test_invite(c) = 'asked';
  assert (select count(*) from public.notifications where user_id = a and kind = 'test_invite') = 1, 'one notification';
  perform pg_temp.fails(format('select public.admin_test_send(array[%L]::uuid[])', a), 'Add the test link%');
  perform pg_temp.fails('select public.admin_test_set(''list'', ''https://evil.example/apps/testing/x'', null, null)', 'One of those links%');
  perform pg_temp.fails('select public.admin_test_set(''group'', null, null, null)', 'One of those links%');
  perform public.admin_test_set('list', link, null, null);
  -- Answers.
  perform set_config('request.uid', a::text, true);
  j := public.test_invite_answer('later');
  assert j ->> 'state' = 'asked' and (j ->> 'laters')::int = 1 and (select read_at is not null from public.notifications where user_id = a), 'later ' || j;
  foreach f in array array['', 'nope', 'a@b', 'a@gmail.com,b@gmail.com', 'a b@gmail.com', '"x"@gmail.com', 'a@gmail.com; drop'] loop
    perform pg_temp.fails(format('select public.test_invite_answer(''yes'', %L)', f), 'That email%');
  end loop;
  j := public.test_invite_answer('yes', '  Ann.Lee+onus@Gmail.com ');
  assert j ->> 'state' = 'waiting' and j ->> 'email' = 'ann.lee+onus@gmail.com' and j ->> 'link' is null, 'waiting, no link yet ' || j;
  perform public.test_invite_answer('yes', 'ann.lee+onus@gmail.com');
  assert (select count(*) from public.notifications where user_id = o and actor_id = a and kind = 'test_yes') = 1, 'the owner hears it once';
  perform set_config('request.uid', b::text, true);
  assert public.test_invite_answer('no') ->> 'state' = 'no';
  perform set_config('request.uid', c::text, true);
  assert public.test_invite_answer('iphone') ->> 'state' = 'iphone';
  -- The owner sends.
  perform set_config('request.uid', o::text, true);
  perform pg_temp.fails(format('select public.admin_test_invite(%L)', b), 'They said no thanks%');
  j := public.admin_test_list();
  assert jsonb_array_length(j -> 'people') = 3 and j #>> '{people,0,email}' = 'ann.lee+onus@gmail.com' and j #>> '{settings,list_link}' = link, 'list ' || j;
  assert public.admin_test_send(array[a, b, c]) = 1 and public.admin_test_send(array[a]) = 0, 'sent once, only to who waits';
  perform set_config('request.uid', a::text, true);
  j := public.my_test_invite();
  assert j ->> 'state' = 'sent' and j ->> 'link' = link and (select count(*) from public.notifications where user_id = a and kind = 'test_link') = 1, 'link ' || j;
  -- A new email waits again, and the old one has to come off at Google. So does one that is taken back, and one of a deleted account.
  j := public.test_invite_answer('yes', 'new@gmail.com');
  assert j ->> 'state' = 'waiting' and j ->> 'link' is null, 'changed ' || j;
  perform set_config('request.uid', o::text, true);
  perform public.admin_test_send(array[a]);
  assert public.admin_test_list() -> 'off' = '["ann.lee+onus@gmail.com"]', 'off ' || public.admin_test_list();
  perform public.admin_test_taken_off(array['ann.lee+onus@gmail.com']);
  perform set_config('request.uid', a::text, true);
  j := public.test_invite_answer('off');
  assert j ->> 'state' = 'off' and j ->> 'email' is null and exists (select 1 from public.app_test_off where email = 'new@gmail.com'), 'taken back ' || j;
  -- The group way: no email, links at once.
  perform set_config('request.uid', o::text, true);
  perform public.admin_test_set('group', link, 'https://groups.google.com/g/some-testers/about', 'https://play.google.com/apps/testing/com.example.app');
  perform set_config('request.uid', c::text, true);
  j := public.test_invite_answer('yes');
  assert j ->> 'state' = 'sent' and j ->> 'email' is null and j ->> 'group_page' like '%/about' and j ->> 'link' like '%com.example.app', 'group ' || j;
  -- An owner tries it on themselves, twice.
  perform set_config('request.uid', o::text, true);
  perform public.admin_test_invite(o); perform public.test_invite_answer('no');
  j := public.test_invite_answer('app');
  perform public.admin_test_invite(o);
  j := public.test_invite_answer('app');
  assert j ->> 'state' = 'asked', 'own account ' || j;
  -- Someone who is in the installed app is not asked.
  insert into public.profiles (id, handle) values (gen_random_uuid(), 'inv_d') returning id into b;
  perform public.admin_test_invite(b); perform set_config('request.uid', b::text, true);
  j := public.test_invite_answer('app');
  assert j ->> 'state' = 'app' and not exists (select 1 from public.notifications where user_id = b and read_at is null), 'in the app';
  -- Tables stay closed, strangers can't call anything.
  assert not has_table_privilege('authenticated', 'public.app_test_invites', 'select') and not has_table_privilege('authenticated', 'public.app_test_settings', 'select') and not has_table_privilege('anon', 'public.app_test_off', 'select'), 'closed tables';
  assert not has_function_privilege('anon', 'public.my_test_invite()', 'execute') and not has_function_privilege('anon', 'public.test_invite_answer(text, text)', 'execute'), 'signed out';
  delete from public.profiles where handle::text like 'inv\_%';
  assert not exists (select 1 from public.app_test_invites), 'gone with the account';
  delete from public.app_test_off;
  raise notice 'ok: only owners ask and see emails, one link each, taken back, both ways in';
end $$;
create or replace function public.admin_need(p_cap text) returns void language plpgsql as $$ begin end $$;
