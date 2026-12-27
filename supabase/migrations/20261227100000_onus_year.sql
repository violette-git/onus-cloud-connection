-- Your year in ONUS (Dec 27 2026): one person's year in short. What they heard comes from the listening history, which
-- is off until they turn it on; what they made comes from what is on their pages anyway. Only they can ask for it.
-- Additive, reads only. Undo: drop function public.year_mine(int);
create or replace function public.year_mine(p_year int default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_tz text := public.radio_tz(); v_year int := coalesce(p_year, extract(year from now() at time zone public.radio_tz())::int);
  v_from date := make_date(v_year, 1, 1); v_to date := make_date(v_year, 12, 31); v_a timestamptz; v_b timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if v_year not between 2025 and 2100 then raise exception 'That year has no numbers'; end if;
  v_a := v_from::timestamp at time zone v_tz;
  v_b := (v_to + 1)::timestamp at time zone v_tz;
  return jsonb_build_object('year', v_year,
    'on_since', (select p.on_since from public.listening_prefs p where p.user_id = v_uid),
    'heard', (select case when count(*) = 0 then null else jsonb_build_object(
        'minutes', sum(d.seconds) / 60, 'songs', count(distinct d.song_id), 'artists', count(distinct s.owner_id), 'days', count(distinct d.day), 'since', min(d.day),
        'months', (select jsonb_agg(coalesce(m.n, 0) order by g) from generate_series(1, 12) g left join (select extract(month from x.day)::int mon, sum(x.seconds) / 60 n from public.listening_days x where x.user_id = v_uid and x.day between v_from and v_to group by 1) m on m.mon = g),
        'best_day', (select jsonb_build_object('day', x.day, 'minutes', sum(x.seconds) / 60) from public.listening_days x where x.user_id = v_uid and x.day between v_from and v_to group by x.day order by sum(x.seconds) desc, x.day limit 1),
        'channel', (select c.name from public.listening_days x join public.radio_channels c on c.id = x.channel_id where x.user_id = v_uid and x.day between v_from and v_to group by c.id, c.name order by sum(x.seconds) desc limit 1),
        'top_songs', (select jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'handle', q.handle, 'cover_url', q.cover_url, 'made_with', q.made_with, 'model_version', q.model_version, 'ai_level', q.ai_level, 'plays', q.plays, 'minutes', q.secs / 60) order by q.secs desc, q.id)
          from (select z.id, z.title, z.cover_url, z.made_with, z.model_version, z.ai_level, p.handle::text handle, sum(x.plays)::int plays, sum(x.seconds) secs from public.listening_days x join public.songs z on z.id = x.song_id and z.hidden_at is null join public.profiles p on p.id = z.owner_id
            where x.user_id = v_uid and x.day between v_from and v_to group by z.id, p.handle order by sum(x.seconds) desc, z.id limit 5) q),
        'top_artists', (select jsonb_agg(jsonb_build_object('handle', q.handle, 'name', q.name, 'avatar_url', q.avatar_url, 'minutes', q.secs / 60) order by q.secs desc, q.handle)
          from (select p.handle::text handle, coalesce(nullif(p.display_name, ''), p.handle::text) as name, p.avatar_url, sum(x.seconds) secs from public.listening_days x join public.songs z on z.id = x.song_id and z.hidden_at is null join public.profiles p on p.id = z.owner_id
            where x.user_id = v_uid and x.day between v_from and v_to and z.owner_id <> v_uid group by p.id order by sum(x.seconds) desc, p.id limit 5) q)) end
      from public.listening_days d join public.songs s on s.id = d.song_id where d.user_id = v_uid and d.day between v_from and v_to),
    'made', jsonb_build_object(
      'songs', (select count(*) from public.songs s where s.owner_id = v_uid and s.hidden_at is null and s.created_at >= v_a and s.created_at < v_b),
      'likes', (select count(*) from public.song_likes l join public.songs s on s.id = l.song_id where s.owner_id = v_uid and s.hidden_at is null and l.user_id <> v_uid and l.created_at >= v_a and l.created_at < v_b),
      'followers', (select count(*) from public.follows f where f.followee_id = v_uid and f.created_at >= v_a and f.created_at < v_b),
      'comments', (select count(*) from public.comments c where c.author_id = v_uid and c.hidden_at is null and c.created_at >= v_a and c.created_at < v_b),
      'top', (select jsonb_build_object('id', s.id, 'title', s.title, 'likes', count(l.user_id)) from public.songs s join public.song_likes l on l.song_id = s.id and l.user_id <> v_uid and l.created_at >= v_a and l.created_at < v_b
        where s.owner_id = v_uid and s.hidden_at is null group by s.id order by count(l.user_id) desc, s.id limit 1)));
end $$;
revoke all on function public.year_mine(int) from public, anon;
grant execute on function public.year_mine(int) to authenticated;
