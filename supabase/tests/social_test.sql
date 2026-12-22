-- Checks for 20261222050000_onus_social_posts.sql on a throwaway local database (scripts/social-db-test.sh).
\set owner '00000000-0000-4000-8000-000000000001'
\set member '00000000-0000-4000-8000-000000000002'
\set secret 'demo-social-tick-secret-0123456789abcdef'

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end $$;
create function pg_temp.fails(sql text, what text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'ok: % (%)', what, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % (no error)', what;
end $$;

\echo '1. seed: 24 posts, Central times, parts kept'
select pg_temp.check((select count(*) from public.social_posts) = 24, '24 posts');
select pg_temp.check((select scheduled_at from public.social_posts where id = 'bsky-launch') = '2026-12-27 17:00+00', 'Dec 27 11:00 CT is 17:00 UTC');
select pg_temp.check((select scheduled_at from public.social_posts where id = 'product-hunt') = '2027-01-20 08:01+00', 'Jan 20 2:01 CT is 08:01 UTC');
select pg_temp.check((select jsonb_array_length(parts) from public.social_posts where id = 'x-thread') = 5, 'X thread has 5 parts');
select pg_temp.check((select bool_and(status = 'planned' and not auto) from public.social_posts), 'all planned, Auto off');

\echo '2. who can see and edit'
set role anon;
select pg_temp.fails('select count(*) from public.social_posts', 'anon cannot read');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'member', false);
select pg_temp.check((select count(*) from public.social_posts) = 0, 'a member sees no rows');
update public.social_posts set body = 'hacked' where id = 'bsky-launch';
select set_config('request.jwt.claim.sub', :'owner', false);
select pg_temp.check((select body from public.social_posts where id = 'bsky-launch') <> 'hacked', 'a member cannot edit');
select pg_temp.check((select count(*) from public.social_posts) = 24, 'the owner sees all 24');
update public.social_posts set body = 'Edited by the owner. onus.social', scheduled_at = now() - interval '1 minute' where id = 'bsky-launch';
select pg_temp.check((select body from public.social_posts where id = 'bsky-launch') = 'Edited by the owner. onus.social', 'the owner can edit text and time');
select pg_temp.fails($$update public.social_posts set site = 'x' where id = 'bsky-launch'$$, 'site cannot change');
select pg_temp.fails($$update public.social_posts set claimed_at = now() where id = 'bsky-launch'$$, 'claimed_at cannot be set from the page');
select pg_temp.fails($$update public.social_posts set auto = true where id = 'x-single'$$, 'Auto only on Bluesky');
select pg_temp.fails($$insert into public.social_posts (id, site, scheduled_at) values ('new-one', 'x', now())$$, 'no inserts from the page');
select pg_temp.fails($$delete from public.social_posts where id = 'x-single'$$, 'no deletes from the page');
update public.social_posts set status = 'skipped' where id = 'x-single';
reset role;
select pg_temp.check((select count(*) from public.admin_audit where action = 'social.edit' and target_id = 'bsky-launch') = 1, 'edit is in the audit log');
select pg_temp.check((select count(*) from public.admin_audit where action = 'social.skipped' and target_id = 'x-single') = 1, 'skip is in the audit log');

\echo '3. the timer'
set role anon;
select pg_temp.fails(format('select public.social_tick_claim(%L)', :'secret'), 'timer refused before it is linked');
select pg_temp.fails($$select public.social_tick_key_sync(repeat('a', 64))$$, 'anon cannot link the timer');
select pg_temp.fails($$select public.social_tick_ok('x')$$, 'social_tick_ok is internal');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'member', false);
select pg_temp.fails($$select public.social_tick_key_sync(repeat('a', 64))$$, 'a member cannot link the timer');
select set_config('request.jwt.claim.sub', :'owner', false);
select pg_temp.check((public.social_tick_key_sync(encode(sha256(convert_to(:'secret', 'UTF8')), 'hex'))->>'linked')::boolean, 'the owner links the timer');
select pg_temp.check((public.social_tick_key_sync(encode(sha256(convert_to(:'secret', 'UTF8')), 'hex'))->>'linked')::boolean, 'linking again changes nothing');
update public.social_posts set auto = true where id = 'bsky-launch';
reset role;
select pg_temp.check((select count(*) from public.admin_audit where action = 'social.tick_linked') = 1, 'linked once in the audit log');
select pg_temp.check((select tick_key_hash from public.social_settings) ~ '^[0-9a-f]{64}$', 'only the hash is stored');
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.fails($$select public.social_tick_claim('demo-wrong-secret-0123456789abcdef')$$, 'a wrong secret is refused');
select pg_temp.check(json_array_length(public.social_tick_claim(:'secret')) = 1, 'the due Auto post is handed out');
select pg_temp.check(json_array_length(public.social_tick_claim(:'secret')) = 0, 'a second run within a minute gets nothing');
reset role;
update public.social_settings set last_tick_at = now() - interval '2 minutes';
set role anon;
select pg_temp.check(json_array_length(public.social_tick_claim(:'secret')) = 0, 'a claimed post is not handed out again');
select pg_temp.fails(format($$select public.social_post_done('bsky-launch', true, 'https://evil.example/x', null, %L)$$, :'secret'), 'posted needs a bsky.app address');
select pg_temp.check(public.social_post_done('bsky-launch', true, 'https://bsky.app/profile/onus.social/post/3demo1', null, :'secret')->>'status' = 'posted', 'the timer marks it posted');
select pg_temp.fails(format($$select public.social_post_done('bsky-launch', true, 'https://bsky.app/profile/onus.social/post/3demo1', null, %L)$$, :'secret'), 'it cannot be marked twice');
reset role;
select pg_temp.check((select status = 'posted' and post_url like 'https://bsky.app/%' and posted_at is not null and claimed_at is null from public.social_posts where id = 'bsky-launch'), 'row says posted with its address');
select pg_temp.check((select count(*) from public.admin_audit where action = 'social.posted' and detail->>'by' = 'timer') = 1, 'timer post is in the audit log');
-- A stale claim (a run that posted but could not mark it) is never retaken by the timer.
update public.social_posts set auto = true, scheduled_at = now() - interval '1 hour', claimed_at = now() - interval '1 hour' where id = 'challenge-bsky';
update public.social_settings set last_tick_at = null;
set role anon;
select pg_temp.check(json_array_length(public.social_tick_claim(:'secret')) = 0, 'the timer leaves a stuck post alone');
reset role;

\echo '4. Post now'
set role authenticated;
select set_config('request.jwt.claim.sub', :'member', false);
select pg_temp.fails($$select public.social_post_claim('challenge-bsky')$$, 'a member cannot post');
select set_config('request.jwt.claim.sub', :'owner', false);
select pg_temp.fails($$select public.social_post_claim('x-single')$$, 'Post now is Bluesky only');
select pg_temp.fails($$select public.social_post_claim('bsky-launch')$$, 'a posted post cannot go again');
select pg_temp.check(public.social_post_claim('challenge-bsky')->>'id' = 'challenge-bsky', 'the owner can retake a stuck post');
select pg_temp.fails($$select public.social_post_claim('challenge-bsky')$$, 'not twice at once');
select pg_temp.check(public.social_post_done('challenge-bsky', false, null, 'Demo: Bluesky said no')->>'status' = 'failed', 'a failure is kept');
select pg_temp.check((select last_error from public.social_posts where id = 'challenge-bsky') = 'Demo: Bluesky said no', 'with its error');
select pg_temp.check(public.social_post_claim('challenge-bsky')->>'id' = 'challenge-bsky', 'a failed post can be tried again');
select pg_temp.check(public.social_post_done('challenge-bsky', true, 'https://bsky.app/profile/onus.social/post/3demo2')->>'status' = 'posted', 'and posted');
reset role;
select pg_temp.check((select count(*) from public.admin_audit where action = 'social.posted' and target_id = 'challenge-bsky' and actor = :'owner') = 1, 'Post now is in the audit log as the owner');
