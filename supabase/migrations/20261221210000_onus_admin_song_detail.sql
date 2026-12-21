-- ONUS admin console: one song's admin page (/admin/songs/:id). Additive and read only.
-- admin_song_detail(p_song) returns the song's facts, its newest song file, what keeps it off the
-- radio (the same blockers as admin_provenance_queue), report counts, plays per day for 14 days and
-- the last 20 audit rows about the song. Counts only: no listener ids, no per-person history.
-- Needs 20261221200000_onus_admin_console.sql (admin_need, admin_provenance_data, analytics_events,
-- report status columns, songs.hidden_at).

create or replace function public.admin_song_detail(p_song uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_out json;
begin
  perform public.admin_need('songs');
  if p_song is null or not exists (select 1 from public.songs where id = p_song) then
    return null;
  end if;
  select json_build_object(
    'song', json_build_object(
      'id', s.id,
      'title', s.title,
      'handle', (select pr.handle::text from public.profiles pr where pr.id = s.owner_id),
      'owner_id', s.owner_id,
      'created_at', s.created_at,
      'made_with', s.made_with,
      'made_plan', s.made_plan,
      'model_version', s.model_version,
      'ai_level', s.ai_level,
      'radio_ok', s.radio_ok,
      'on_radio_now', public.song_radio_ready(s.id),
      'provenance_status', s.provenance_status,
      'provenance_source', s.provenance_source,
      'provenance_checked_at', s.provenance_checked_at,
      'suno_url', s.suno_url,
      'source_url', s.source_url,
      'hidden_at', s.hidden_at,
      'hidden_reason', s.hidden_reason,
      'has_file', f.id is not null and f.status::text <> 'removed',
      'file_status', f.status::text,
      'plays_30d', (select count(*) from public.analytics_events a
                    where a.kind = 'song_play' and a.song_id = s.id and a.at > now() - interval '30 days')::int,
      'likes', (select count(*) from public.song_likes l where l.song_id = s.id)::int,
      'comments', (select count(*) from public.comments c where c.song_id = s.id)::int),
    'file', case when f.id is null then null else json_build_object(
      'id', f.id,
      'status', f.status::text,
      'on_radio', f.on_radio,
      'rights_confirmed_at', f.rights_confirmed_at,
      'stream_license_at', f.stream_license_at,
      'has_car', f.car_r2_key is not null,
      'duration_ms', f.duration_ms,
      'report_count', f.report_count,
      'created_at', f.created_at) end,
    'blockers', coalesce(
      (select e -> 'blockers' from json_array_elements(public.admin_provenance_data()) e
       where e ->> 'song_id' = s.id::text limit 1),
      '[]'::json),
    'reports', (
      with r as (
        select x.status, coalesce(x.reason, '') as reason
        from public.reports x where x.target_type = 'song' and x.target_id = s.id
        union all
        select rr.status, coalesce(rr.reason, '')
        from public.radio_reports rr join public.radio_tracks t on t.id = rr.track_id
        where t.song_id = s.id)
      select json_build_object(
        'open', (count(*) filter (where r.status = 'open'))::int,
        'total', count(*)::int,
        'reasons', coalesce(to_json(array_agg(distinct r.reason) filter (where r.reason <> '')), '[]'::json))
      from r),
    'plays_daily', (
      select json_agg(json_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'plays', coalesce(e.n, 0)) order by d.day)
      from (select generate_series((v_today - 13)::timestamp, v_today::timestamp, interval '1 day')::date as day) d
      left join (
        select (a.at at time zone 'utc')::date as day, count(*)::int as n
        from public.analytics_events a
        where a.kind = 'song_play' and a.song_id = s.id
          and a.at >= (v_today - 13)::timestamp at time zone 'utc'
        group by 1) e on e.day = d.day),
    'audit', (
      select coalesce(json_agg(json_build_object(
        'id', a.id, 'at', a.at, 'actor_handle', a.actor_handle, 'action', a.action,
        'target_type', a.target_type, 'target_id', a.target_id, 'detail', a.detail) order by a.id desc), '[]'::json)
      from (select * from public.admin_audit
            where target_type = 'song' and target_id = s.id::text
            order by id desc limit 20) a)
  ) into v_out
  from public.songs s
  left join lateral (
    select t.id, t.status, t.on_radio, t.rights_confirmed_at, t.stream_license_at, t.car_r2_key,
           t.duration_ms, t.report_count, t.created_at
    from public.radio_tracks t where t.song_id = s.id
    order by (t.status = 'removed'), t.created_at desc limit 1) f on true
  where s.id = p_song;
  return v_out;
end $$;

comment on function public.admin_song_detail(uuid) is
  'Admin console: one song''s facts, file, radio blockers, report counts, 14 days of plays and audit rows. Cap songs. Read only.';

revoke all on function public.admin_song_detail(uuid) from public, anon;
grant execute on function public.admin_song_detail(uuid) to authenticated;
