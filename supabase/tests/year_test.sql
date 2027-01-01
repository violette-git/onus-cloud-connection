-- Checks for 20261227100000_onus_year.sql, run by scripts/new-year-db-test.sh on a throwaway database.
set client_min_messages = notice;
create function public.t_ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function public.t_as(p uuid) returns text language sql as $$ select set_config('request.uid', coalesce(p::text, ''), false) $$;
create function public.t_no(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_like || '%' then raise exception 'FAILED: % said "%"', p_sql, sqlerrm; end if;
    raise notice 'ok: refused: %', sqlerrm; return;
  end;
  raise exception 'FAILED: went through: %', p_sql;
end $$;
\set a '''00000000-0000-4000-8000-000000000091'''
\set b '''00000000-0000-4000-8000-000000000092'''
insert into public.profiles (id, handle, display_name) values (:a, 'year_a', 'Year A'), (:b, 'year_b', '') on conflict (id) do nothing;
insert into public.songs (id, owner_id, title, created_at) values ('00000000-0000-4000-9000-000000000011', :b, 'Heard most', '2026-02-01'), ('00000000-0000-4000-9000-000000000012', :b, 'Heard less', '2026-02-01'), ('00000000-0000-4000-9000-000000000013', :a, 'My own', '2026-02-01');
insert into public.radio_channels (id, name) values ('demo', 'Demo Channel') on conflict do nothing;
select public.t_as(null);
select public.t_no('select public.year_mine()', 'Sign in');
select public.t_as(:a);
select public.t_ok(public.year_mine(2026)->'heard' = 'null'::jsonb and public.year_mine(2026)->'on_since' = 'null'::jsonb and public.year_mine(2026)->'made'->>'songs' = '1', 'no history: only what was made');
insert into public.listening_days values (:a, '2026-03-01', '00000000-0000-4000-9000-000000000011', 'demo', 4, 1200), (:a, '2026-07-04', '00000000-0000-4000-9000-000000000012', '', 1, 300), (:a, '2025-12-31', '00000000-0000-4000-9000-000000000012', '', 9, 9000), (:b, '2026-07-04', '00000000-0000-4000-9000-000000000012', '', 1, 6000);
insert into public.song_likes (song_id, user_id, created_at) values ('00000000-0000-4000-9000-000000000013', :b, '2026-05-01'), ('00000000-0000-4000-9000-000000000013', :a, '2026-05-01');
insert into public.follows values (:b, :a, '2026-05-01');
select public.t_ok(h->>'minutes' = '25' and h->>'songs' = '2' and h->>'artists' = '1' and h->>'days' = '2' and h->'top_songs'->0->>'title' = 'Heard most' and jsonb_array_length(h->'top_artists') = 1 and h->'best_day'->>'day' = '2026-03-01' and h->>'channel' = 'Demo Channel' and h->'months'->>2 = '20' and h->'months'->>6 = '5' and jsonb_array_length(h->'months') = 12, 'only this person''s own year is added up') from (select public.year_mine(2026)->'heard' h) q;
select public.t_ok(m->>'likes' = '1' and m->>'followers' = '1' and m->'top'->>'title' = 'My own', 'their own likes are not counted') from (select public.year_mine(2026)->'made' m) q;
select public.t_no('select public.year_mine(1999)', 'no numbers');
