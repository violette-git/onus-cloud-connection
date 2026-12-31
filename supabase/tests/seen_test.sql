-- For scripts/seen-db-test.sh: who is told, who isn't, and that nobody's count is wrong. Rolled back at the end.
create function pg_temp.be(p uuid) returns void language sql as $$ select set_config('request.uid', coalesce(p::text, ''), false) $$;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); m uuid; g uuid := gen_random_uuid(); w jsonb; n int;
begin
  insert into public.profiles (id, handle, display_name) values (a, 'seen_a', 'Ann'), (b, 'seen_b', 'Bo'), (c, 'seen_c', 'Cy');
  insert into public.messages (sender_id, recipient_id, body, created_at) values (a, b, 'one', now() - interval '1 minute') returning id into m;
  perform pg_temp.be(b); assert public.messages_waiting() = 1, 'one waits';
  perform public.mark_read(a); assert (select read_at is not null from public.messages where id = m) and public.messages_waiting() = 0, 'seen';
  -- off
  set local role authenticated;
  insert into public.social_prefs (user_id, read_receipts) values (b, false);
  reset role;
  insert into public.messages (sender_id, recipient_id, body, created_at) values (a, b, 'two', now() - interval '1 minute') returning id into m;
  assert public.messages_waiting() = 1 and jsonb_array_length(public.whats_waiting() -> 'from') = 1, 'two waits';
  perform public.mark_read(a);
  assert (select read_at is null from public.messages where id = m), 'the sender isn''t told';
  assert public.messages_waiting() = 0 and jsonb_array_length(public.whats_waiting() -> 'from') = 0, 'and it no longer waits';
  set local role authenticated; select count(*) into n from public.quiet_reads; assert n = 1, 'own quiet reads';
  perform pg_temp.be(a); select count(*) into n from public.quiet_reads; assert n = 0, 'nobody else''s';
  select count(*) into n from public.social_prefs; assert n = 0, 'nor their switch'; reset role;
  -- on again: what was quiet stays quiet, the next one is told
  update public.social_prefs set read_receipts = true where user_id = b;
  insert into public.messages (sender_id, recipient_id, body, created_at) values (a, b, 'three', clock_timestamp() + interval '1 second');
  perform pg_temp.be(b); assert public.messages_waiting() = 1, 'three waits'; perform public.mark_read(a);
  assert (select read_at is null from public.messages where id = m) and (select read_at is not null from public.messages where body = 'three'), 'only the new one';
  -- a block
  insert into public.messages (sender_id, recipient_id, body, created_at) values (c, b, 'four', now() - interval '1 minute');
  insert into public.blocks values (b, c); perform public.mark_read(c);
  assert (select read_at is null from public.messages where body = 'four') and public.messages_waiting() = 0, 'quiet with a block';
  delete from public.blocks;
  raise notice 'ok: two people';
  insert into public.message_groups (id, name, owner_id) values (g, 'Crew', a);
  insert into public.group_people (group_id, user_id, joined_at, seen_at) values (g, a, now() - interval '1 day', now()), (g, b, now() - interval '1 day', now()), (g, c, now() - interval '1 day', now());
  perform pg_temp.be(a); w := public.group_look(g) -> 'people';
  assert (select count(*) from jsonb_array_elements(w) x where x ->> 'seen_at' is not null) = 2 and w #>> '{0,id}' = a::text and w #>> '{0,seen_at}' is null, 'the others ' || w;
  insert into public.social_prefs (user_id, read_receipts) values (c, false);
  w := public.group_look(g) -> 'people'; assert (select string_agg(x ->> 'handle', ',') from jsonb_array_elements(w) x where x ->> 'seen_at' is not null) = 'seen_b', 'not who has it off ' || w;
  perform pg_temp.be(c); w := public.group_look(g) -> 'people'; assert (select count(*) from jsonb_array_elements(w) x where x ->> 'seen_at' is not null) = 0, 'and they see nobody ' || w;
  raise notice 'ok: a group';
  raise exception 'all fine';
exception when others then if sqlerrm <> 'all fine' then raise; end if;
end $$;
