-- Takes 20261230120000_onus_trending_moves.sql back out. Roll the website and the app back first.
begin;
create or replace trigger zz_push_call after insert on public.notifications for each row execute function public.push_call();
delete from public.notifications where kind = 'charted';
do $$
declare v_def text; v_vals text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  select array_agg(distinct w order by w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null and w <> 'charted';
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', v_vals);
  execute replace(pg_get_functiondef('trending_private.rebuild()'::regprocedure), '  perform trending_private.after_build();' || chr(10), '');
  v_def := pg_get_functiondef('public.charts(text, text, int)'::regprocedure);
  drop function public.charts(text, text, int);
  execute replace(replace(v_def, ', why text, why_n integer)', ')'), ', c.why, c.why_n', '');
end $$;
revoke all on function public.charts(text, text, int) from public;
grant execute on function public.charts(text, text, int) to anon, authenticated, service_role;
drop function trending_private.after_build(), trending_private.reasons(), trending_private.tell();
drop table trending_private.charted;
alter table trending_private.scores drop column why, drop column why_n;
alter table public.push_prefs drop column chart_notes;
drop function if exists public.hot_songs(int, int);
-- The chart, best first. p_days is no longer used (one chart for the whole site) and stays for older callers.
create function public.hot_songs(p_limit int default 20, p_days int default 14)
returns table (song_id uuid, score numeric, like_count int, dislike_count int, comment_count int, heat_count int, play_count int, finish_count int)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce((select st.again_at <= now() from trending_private.state st), true)
    and pg_try_advisory_xact_lock(hashtext('onus trending')) then
    begin
      perform trending_private.rebuild();
    exception when others then
      raise warning 'trending rebuild: %', sqlerrm; -- the last good chart stays up
    end;
  end if;
  return query
    select c.song_id, c.score, st.like_count, st.dislike_count, st.comment_count, st.heat_count, c.play_count, c.finish_count
    from trending_private.chart c
    join public.songs s on s.id = c.song_id and s.hidden_at is null
    join public.song_conversation_stats st on st.song_id = c.song_id
    order by c.rank limit greatest(1, least(coalesce(p_limit, 20), 100));
end $$;
grant execute on function public.hot_songs(int, int) to anon, authenticated, service_role;
commit;
