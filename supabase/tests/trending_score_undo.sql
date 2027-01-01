-- Takes 20261226220000_onus_trending_score.sql back out: hot_songs as it was, and the listening notes, their
-- secret and the saved charts gone. Likes, comments, reactions, heat, playlists and usage counts are not touched.
begin;
drop function if exists public.hot_songs(int, int);
create or replace function public.hot_songs(p_limit int default 20, p_days int default 14)
returns table (song_id uuid, score numeric, like_count int, dislike_count int, comment_count int, heat_count int)
language sql stable security invoker set search_path = '' as $$
  with params as (select now() as t0, greatest(1, least(coalesce(p_days, 14), 60)) as days),
  sig as (
    select l.song_id, 1.0 as w, l.created_at as at, l.user_id from public.song_likes l
    union all select d.song_id, -1.0, d.created_at, d.user_id from public.song_dislikes d
    union all select c.song_id, 2.0, min(c.created_at), c.author_id from public.comments c where c.song_id is not null group by c.song_id, c.author_id
    union all select r.target_id, 0.5, r.created_at, r.user_id from public.reactions r where r.target_type = 'song'
    union all select h.song_id, 25.0, h.given_at, h.user_id from public.heat_votes h
  ),
  scored as (
    select sig.song_id,
      sum(sig.w
        * power(0.5, extract(epoch from ((select t0 from params) - sig.at)) / 259200.0)
        * case when p.created_at > sig.at - interval '1 day' then 0.5 else 1 end) as score
    from sig
    join public.profiles p on p.id = sig.user_id
    join public.songs s on s.id = sig.song_id and s.owner_id <> sig.user_id
    where sig.at > (select t0 from params) - make_interval(days => (select days from params))
    group by sig.song_id
  )
  select sc.song_id, round(sc.score::numeric, 3),
    st.like_count, st.dislike_count, st.comment_count, st.heat_count
  from scored sc join public.song_conversation_stats st on st.song_id = sc.song_id
  where sc.score > 0
  order by sc.score desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
grant execute on function public.hot_songs(int, int) to anon, authenticated;
grant execute on function public.hot_songs(int, int) to service_role;
drop function if exists public.note_signal(text, uuid, boolean);
drop function if exists public.chart_next(int);
drop function if exists public.admin_trending_guard();
drop schema if exists trending_private cascade;
commit;
