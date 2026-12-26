-- A = ...a blocks B = ...b. C = ...c is a bystander.
\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.seen() returns int language plpgsql as $$
declare t text; n int; total int := 0; begin
  foreach t in array array['posts','comments','forum_topics','forum_replies','collab_posts','collab_replies','song_requests','request_pitches'] loop
    execute format('select count(*) from public.%I', t) into n; total := total + n;
  end loop; return total; end $$;
create function pg_temp.send(f uuid, t uuid) returns text language plpgsql as $$
begin insert into public.messages(sender_id, recipient_id, body) values (f, t, 'hi'); return 'sent'; exception when others then return sqlerrm; end $$;
grant execute on all functions in schema pg_temp to public;

-- one row from B and one from C everywhere
do $$ declare r record; begin
  for r in select * from (values ('posts','author_id'),('comments','author_id'),('forum_topics','author_id'),('forum_replies','author_id'),
    ('collab_posts','author_id'),('collab_replies','author_id'),('song_requests','requester_id'),('request_pitches','creator_id')) t(tbl, who) loop
    execute format('insert into public.%I (%I) values (%L), (%L)', r.tbl, r.who, '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c');
  end loop; end $$;
insert into public.notifications(user_id, actor_id, kind) values (:'a', :'b', 'like'), (:'a', :'c', 'like'), (:'a', null, 'news');

set role authenticated;
select set_config('request.uid', :'a', false);
select pg_temp.want(pg_temp.seen() = 16, 'before: A sees all 16 rows');
select pg_temp.want(pg_temp.send(:'a', :'b') = 'sent', 'before: A can message B');
insert into public.blocks(blocker_id, blocked_id) values (:'a', :'b');
select pg_temp.want(pg_temp.seen() = 8, 'A no longer sees any of the 8 rows from B');
select pg_temp.want((select count(*) from public.notifications) = 2, 'A keeps notifications from C and from ONUS, not from B');
select pg_temp.want(pg_temp.send(:'a', :'b') like 'You blocked this person%', 'A is told to unblock B first');
select pg_temp.want((select count(*) from public.messages) = 1, 'the old message is still there for A');
insert into public.posts(author_id) values (:'a') returning id is not null as own_post \gset
select pg_temp.want(:'own_post', 'A can still post');

select set_config('request.uid', :'b', false);
select pg_temp.want(pg_temp.seen() = 17, 'B still sees everything');
select pg_temp.want(pg_temp.send(:'b', :'a') = 'This person isn''t taking messages from you.', 'B cannot message A');
select pg_temp.want(pg_temp.send(:'b', :'c') = 'sent', 'B can message C');
insert into public.notifications(user_id, actor_id, kind) values (:'a', :'b', 'comment'), (:'c', :'b', 'comment');
select pg_temp.want(cardinality(public.my_blocks()) = 0, 'B learns nothing about being blocked');
select set_config('request.uid', :'c', false);
select pg_temp.want(pg_temp.seen() = 17, 'C still sees everything');
select pg_temp.want((select count(*) from public.notifications) = 1, 'C still gets a notification from B');
reset role;
select pg_temp.want((select count(*) from public.notifications where user_id = :'a' and actor_id = :'b') = 1, 'no new notification for A was stored');
set role anon;
select set_config('request.uid', '', false);
select pg_temp.want(pg_temp.seen() = 17, 'signed out: nothing is hidden');
reset role;
set role authenticated;
select set_config('request.uid', :'a', false);
delete from public.blocks;
select pg_temp.want(pg_temp.seen() = 17, 'after unblocking A sees everything again');
select pg_temp.want(pg_temp.send(:'b', :'a') is not null, 'done');
