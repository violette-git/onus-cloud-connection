-- Checks 20261230180000_onus_my_onus.sql on a scratch database: bash scripts/new-my-onus-db-test.sh
\set ON_ERROR_STOP on
begin;
create function pg_temp.want(p_what text, p_ok boolean) returns void language plpgsql as $$ begin if p_ok is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create temp table two as select id, row_number() over (order by id) as n from public.profiles order by id limit 2;
grant select on two to authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select id from two where n = 1), 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.my_onus (off) values ('{collabs,vault}') on conflict (user_id) do update set off = excluded.off;
select pg_temp.want('a person sees their own choices', (select off from public.my_onus) = '{collabs,vault}');
do $$ begin insert into public.my_onus (user_id, off) select id, '{chat}' from two where n = 2; raise exception 'FAILED: wrote another person''s row'; exception when insufficient_privilege then raise notice 'ok: nobody writes another person''s choices'; end $$;
select set_config('request.jwt.claims', json_build_object('sub', (select id from two where n = 2), 'role', 'authenticated')::text, true);
select pg_temp.want('nobody reads another person''s choices', not exists (select 1 from public.my_onus));
reset role;
delete from public.notifications;
insert into public.notifications (user_id, kind) select t.id, k from two t, unnest(array['collab_match', 'accident_marked', 'crew_ask', 'charted']) k;
select pg_temp.want('tips from a part that is off do not arrive, the rest do', (select array_agg(n.kind::text order by n.kind) from public.notifications n where n.user_id = (select id from two where n = 1)) = '{charted,crew_ask}');
select pg_temp.want('someone who switched nothing off gets them all', (select count(*) from public.notifications n where n.user_id = (select id from two where n = 2)) = 4);
rollback;
