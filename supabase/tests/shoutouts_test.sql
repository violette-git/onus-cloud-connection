-- Checks for 20261227060000_onus_shoutouts.sql, run by scripts/new-shoutouts-db-test.sh on a throwaway database.
set client_min_messages = notice;
create function public.t_ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function public.t_as(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false), set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p)::text end, false) $$;
create function public.t_no(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_like || '%' then raise exception 'FAILED: % said "%"', p_sql, sqlerrm; end if;
    raise notice 'ok: refused: %', sqlerrm; return;
  end;
  raise exception 'FAILED: went through: %', p_sql;
end $$;
\set a '''00000000-0000-4000-8000-000000000001'''
\set b '''00000000-0000-4000-8000-000000000002'''
insert into public.radio_admins (user_id) values (:a);
delete from public.radio_plays;
select id as song from public.songs where title = 'Metal 2' \gset
select id as song2 from public.songs where title = 'Beat 3' \gset
select public.t_as(null);
select public.t_no(format('select public.radio_dedicate(%L, ''Sam'', null)', :'song'), 'Sign in');
select public.t_as(:b);
select public.t_no(format('select public.radio_dedicate(%L, '' '', '' '')', :'song'), 'who it is for');
select public.radio_dedicate(:'song', 'Sam', 'Happy birthday from all of us') as d \gset
select public.t_ok((select count(*) from public.notifications where kind = 'shout_new' and user_id = :a) = 1, 'the people who run the radio hear about it');
select public.t_no(format('select public.radio_shout_decide(%L, true)', :'d'), 'run the radio');
select public.radio_extend_channel('onus', now());
select public.t_ok(not exists (select 1 from public.radio_plays where shout_id is not null), 'nothing airs before a yes');
-- A voice message needs a ticket from the upload route.
select public.t_no(format('select public.radio_call_add(%L, null, null, %L, 300000, 9000, %s, ''x'')', :'song2', 'calls/' || md5('one') || '.wav', extract(epoch from now())::bigint + 300), 'could not be checked');
select extract(epoch from now())::bigint + 300 as exp \gset
select public.radio_call_add(:'song2', 'Mom', null, 'calls/' || md5('one') || '.wav', 300000, 9000, :exp,
  encode(extensions.hmac(format('v1|%s|%s|%s|audio/wav|300000|9000|%s', :b, :'song2', 'calls/' || md5('one') || '.wav', :exp), repeat('s3cr3t', 8), 'sha256'), 'hex')) as c \gset
select public.t_no(format('select public.radio_dedicate(%L, ''Sam'', null)', :'song'), 'two waiting');
select public.t_ok(public.radio_call_heard_by('calls/' || md5('one') || '.wav'), 'its sender can hear it');
insert into public.profiles (id, handle) values ('00000000-0000-4000-8000-000000000003', 'demo_c');
select public.t_as('00000000-0000-4000-8000-000000000003');
select public.t_ok(not public.radio_call_heard_by('calls/' || md5('one') || '.wav') and public.radio_shouts_mine() = '[]'::jsonb, 'nobody else can');
select public.t_no(format('select public.radio_shout_drop(%L)', :'c'), 'gone');
select public.t_no('select public.radio_shouts_waiting()', 'run the radio');
-- The owner says yes to both.
select public.t_as(:a);
select public.t_ok(jsonb_array_length(public.radio_shouts_waiting()) = 2, 'both wait for a yes');
select public.radio_shout_decide(:'d', true); select public.radio_shout_decide(:'c', true);
delete from public.radio_plays;
select public.radio_channel_now('onus') is not null as x \gset
select public.radio_extend_channel('onus', now() + interval '15 minutes');
select public.t_ok((select count(distinct shout_id) from public.radio_plays where shout_id is not null) = 2, 'both are planned');
select public.t_ok((select min(gap) >= 3 from (select n - lag(n) over (order by n) gap from (select shout_id, row_number() over (order by starts_at) n from public.radio_plays where kind = 'song') q where shout_id is not null) z where gap is not null), 'with two other songs in between');
select public.t_ok((select round(extract(epoch from ends_at - starts_at)::numeric, 1) = 9.7 and host_line = 'A message from @demo_b.' from public.radio_plays where shout_id = :'c' and kind = 'host'), 'the break is as long as the voice message');
select public.t_ok(not exists (select 1 from (select ends_at, lead(starts_at) over (order by starts_at) nx from public.radio_plays where channel_id = 'onus') q where nx is not null and abs(extract(epoch from (nx - ends_at))) > 0.01), 'no hole and nothing on top of something');
select public.t_ok((select count(*) from public.notifications where kind = 'shout_on' and user_id = :b) = 2, 'the sender is told when it is close');
select public.t_ok((select count(*) = 2 from jsonb_array_elements(public.radio_channel_now('onus')->'items') i where i->'shout'->>'to' = 'Sam' and i->'shout'->>'from' = 'demo_b'), 'listeners see who it is for, on the line and on the song');
select public.t_as('00000000-0000-4000-8000-000000000003');
select public.radio_shout_report(:'d');
select public.t_ok(not exists (select 1 from jsonb_array_elements(public.radio_channel_now('onus')->'items') i where i->'shout'->>'to' = 'Sam'), 'a report takes the words off at once');
select public.t_as(:b);
select public.t_ok(public.radio_shout_drop(:'c') = 'calls/' || md5('one') || '.wav', 'the sender can take it back and the file goes');
select public.t_ok(jsonb_array_length(public.radio_shouts_mine()) = 1, 'and it is gone from the list');
set role authenticated;
select public.t_no('select * from public.radio_shouts', 'permission denied');
reset role;
select public.t_as(null);
drop function public.t_no(text, text); drop function public.t_as(uuid); drop function public.t_ok(boolean, text);
delete from public.radio_plays; delete from public.radio_admins where user_id = :a;
