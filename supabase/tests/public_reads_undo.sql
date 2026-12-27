-- Puts the read permissions back as they were before 20261227190000_onus_public_reads.sql.
revoke select on public.radio_tracks from anon, authenticated;
grant select on public.radio_tracks to anon, authenticated;
revoke select on public.song_likes, public.song_dislikes, public.heat_votes, public.post_likes, public.comment_votes, public.reactions, public.accident_votes, public.feature_flags from anon;
grant select on public.song_likes, public.song_dislikes, public.heat_votes, public.post_likes, public.comment_votes, public.reactions, public.accident_votes, public.genre_follows, public.feature_flags to anon;
drop policy if exists "genre_follows read own" on public.genre_follows;
drop policy if exists "genre_follows read" on public.genre_follows;
create policy "genre_follows read" on public.genre_follows for select using (true);

create or replace function public.car_songs(p_scope text, p_arg text default null, p_limit integer default 100)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_limit int := least(200, greatest(1, coalesce(p_limit, 100)));
  v_arg text := nullif(btrim(left(coalesce(p_arg, ''), 200)), '');
  v_words text[];
  v_out jsonb;
begin
  if p_scope = 'liked' then
    if v_uid is null then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name, true) as item, l.created_at as ord
      from public.song_likes l
      join public.songs s on s.id = l.song_id
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active' and public.radio_track_cleared(t)
      left join public.profiles pr on pr.id = s.owner_id
      where l.user_id = v_uid
      order by l.created_at desc
      limit v_limit) x;

  elsif p_scope = 'playlist' then
    if v_arg is null or v_arg !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return '[]'::jsonb; end if;
    if not exists (select 1 from public.playlists p where p.id = v_arg::uuid) then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.pos, x.added), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             ps.position as pos, ps.added_at as added
      from public.playlist_songs ps
      join public.songs s on s.id = ps.song_id
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active' and public.radio_track_cleared(t)
      left join public.profiles pr on pr.id = s.owner_id
      where ps.playlist_id = v_arg::uuid
      order by ps.position, ps.added_at
      limit v_limit) x;

  elsif p_scope = 'creator' then
    if v_arg is null then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             s.created_at as ord
      from public.profiles pr
      join public.songs s on s.owner_id = pr.id
      join public.radio_tracks t on t.song_id = s.id and t.status = 'active' and public.radio_track_cleared(t)
      where lower(pr.handle::text) = lower(ltrim(v_arg, '@'))
      order by s.created_at desc
      limit v_limit) x;

  elsif p_scope = 'search' then
    if v_arg is null then return '[]'::jsonb; end if;
    -- every word must appear in the title, the handle or the display name (up to 6 words)
    select coalesce(array_agg(replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_')), '{}')
    into v_words
    from (select w from unnest(regexp_split_to_array(lower(ltrim(v_arg, '@')), '\s+')) w where w <> '' limit 6) z;
    if cardinality(v_words) = 0 then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             t.created_at as ord
      from public.radio_tracks t
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = s.owner_id
      where t.status = 'active' and public.radio_track_cleared(t)
        and not exists (
          select 1 from unnest(v_words) w
          where not (lower(s.title) like '%' || w || '%'
                  or lower(coalesce(pr.handle::text, '')) like '%' || w || '%'
                  or lower(coalesce(pr.display_name, '')) like '%' || w || '%'))
      order by t.created_at desc
      limit v_limit) x;

  elsif p_scope = 'new' then
    select coalesce(jsonb_agg(x.item order by x.ord desc), '[]'::jsonb) into v_out from (
      select public.car_song_item(t, s.title, pr.handle::text, pr.display_name,
               exists (select 1 from public.song_likes l where l.song_id = s.id and l.user_id = v_uid)) as item,
             t.created_at as ord
      from public.radio_tracks t
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = s.owner_id
      where t.status = 'active' and public.radio_track_cleared(t)
      order by t.created_at desc
      limit v_limit) x;

  else
    raise exception 'Unknown list: use liked, playlist, creator, search or new';
  end if;
  return v_out;
end $$;
