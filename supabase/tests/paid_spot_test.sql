-- Checks 20261230200000_onus_paid_spot.sql on a scratch database: bash scripts/new-paid-spot-db-test.sh
\set ON_ERROR_STOP on
begin;
create function pg_temp.want(p_what text, p_ok boolean) returns void language plpgsql as $$ begin if p_ok is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function pg_temp.spot(p_from int, p_to int, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('kind', 'ad', 'name', 'Cedar Row', 'line', 'Setups and fret work.', 'link_text', 'See prices', 'url', 'https://example.com/prices',
    'starts_on', (now() at time zone 'America/Chicago')::date + p_from, 'ends_on', (now() at time zone 'America/Chicago')::date + p_to) || p_more $$;
create function pg_temp.fails(p_what text, p jsonb) returns void language plpgsql as $$ begin
  begin perform public.admin_paid_spot_save(p); exception when others then raise notice 'ok: % (%)', p_what, sqlerrm; return; end; raise exception 'FAILED: %', p_what; end $$;
select pg_temp.want('the switch goes in off', (select not enabled from public.feature_flags where key = 'paid_spot'));
set local role authenticated;
select pg_temp.fails('a member can''t book the spot', pg_temp.spot(0, 9));
do $$ begin perform 1 from public.paid_spots; raise exception 'FAILED: a member read the table'; exception when insufficient_privilege then raise notice 'ok: members can''t read the table'; end $$;
select set_config('test.owner', 'yes', true);
select public.admin_paid_spot_save(pg_temp.spot(0, 9)) is not null as saved;
select pg_temp.want('booked, but the switch is off: nobody gets a card', public.paid_spot_now() is null);
select pg_temp.fails('two at once are refused', pg_temp.spot(9, 20));
select pg_temp.fails('a plain http link is refused', pg_temp.spot(30, 31, '{"url":"http://example.com"}'));
select pg_temp.fails('a script link is refused', pg_temp.spot(30, 31, '{"url":"javascript:alert(1)"}'));
select pg_temp.fails('a picture from another website is refused', pg_temp.spot(30, 31, '{"picture":"https://example.com/a.jpg"}'));
select pg_temp.fails('a long line is refused', pg_temp.spot(30, 31) || jsonb_build_object('line', repeat('a', 91)));
select public.admin_paid_spot_save(pg_temp.spot(10, 20, '{"name":"Next one"}')) is not null as next_saved;
reset role;
update public.feature_flags set enabled = true where key = 'paid_spot';
set local role anon;
select pg_temp.want('switched on: everyone gets today''s card', public.paid_spot_now()->>'name' = 'Cedar Row');
select pg_temp.want('the card holds no days and no dates', not public.paid_spot_now() ?| array['starts_on', 'ends_on', 'created_at']);
set local role authenticated;
select public.admin_paid_spot_delete((s->>'id')::uuid) from jsonb_array_elements(public.admin_paid_spots()->'spots') s where s->>'name' = 'Cedar Row';
select pg_temp.want('taken off: the next one doesn''t start early', public.paid_spot_now() is null);
reset role;
select pg_temp.want('every change is in the audit log', (select count(*) from public.logged) = 3);
rollback;
