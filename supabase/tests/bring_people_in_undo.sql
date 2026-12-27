-- Takes 20261226220000_onus_bring_people_in.sql back out. Reviews, badge numbers and the artists' switches go with it.
begin;
drop trigger if exists songs_founding_artist on public.songs;
create or replace view public.profile_badges with (security_invoker = true) as
  select e.entrant_id as profile_id, 'challenge_winner'::text as kind,
         case e.winner_rank when 1 then 'Challenge winner' when 2 then 'Challenge 2nd place' else 'Challenge 3rd place' end as label,
         c.id as challenge_id, c.title as challenge_title, e.winner_rank::int as rank, e.song_id, c.closed_at as awarded_at
  from public.challenge_entries e join public.challenges c on c.id = e.challenge_id
  where e.winner_rank is not null and c.status = 'closed'
  union all
  select u.user_id, 'curator', 'Curator', null, null, null, null, u.created_at from public.curators u;
do $$ declare v text; begin
  select pg_get_functiondef('public.admin_mod_data(text)'::regprocedure) into v;
  v := replace(v, 'else coalesce(case when g.target_type = ''swap_review'' then (select left(''Works: '' || sr.works || '' Change: '' || sr.change, 1300) from public.swap_reviews sr where sr.id = g.target_id) end, initcap(replace(g.target_type, ''_'', '' ''))) end as preview', 'else initcap(replace(g.target_type, ''_'', '' '')) end as preview');
  v := replace(v, 'else case when g.target_type = ''swap_review'' then (select sr.reviewer_id from public.swap_reviews sr where sr.id = g.target_id) end end as author_id', 'else null end as author_id');
  execute v;
end $$;
do $$ declare v text; begin
  select pg_get_functiondef('public.admin_mod_resolve(text,uuid,text,text)'::regprocedure) into v;
  execute replace(v, 'and p_kind in (''profile'',''other'')
     and not (p_kind = ''other'' and p_action = ''hide'' and exists (select 1 from public.swap_reviews sr where sr.id = p_target and sr.hidden_at is not null)) then', 'and p_kind in (''profile'',''other'') then');
end $$;
drop function if exists public.swap_mine(), public.swap_add(uuid, text), public.swap_close(uuid), public.swap_next(uuid[]), public.swap_send(uuid, text, text, integer), public.swap_helpful(uuid, boolean),
  public.swap_report(uuid, text), public.swap_owed(uuid), public.swap_given(uuid), public.swap_song_json(uuid), public.embed_radio(text), public.embed_song(uuid), public.embed_track_ok(uuid),
  public.site_player_set(boolean), public.founding_left(), public.founding_on_song(), public.founding_award(uuid), public.founding_hold(uuid, integer);
drop table if exists public.swap_reviews, public.swap_songs, public.artist_permissions, public.founding_artists;
delete from public.notifications where kind in ('swap_review', 'swap_thanks');
delete from public.reports where target_type = 'swap_review';
-- notifications_kind_check and reports_target_type_check keep the extra words; they do nothing without the tables.
commit;
