-- Admin bulk genres: the Labels page list also carries each song's genres, style and whether it has a song file,
-- and admins can set genres and the style text on many songs at once.
-- Cap 'songs' (owner, admin, moderator, curator). Every change goes to the audit log. Additive only.
-- Genres steer what the radio channels play, so any admin with the cap may set them on any song.
-- The AI label function (admin_song_labels_set) is not touched here.

-- Tidies a genre list: control characters and runs of spaces become one space, empty entries go, a genre on the
-- site's own list gets the site's spelling, and repeats (upper or lower case) keep the first one, in order.
-- The list below is GENRE_PRESETS in src/lib/constants.ts (scripts/genres-test.mjs checks that they match).
create or replace function public.admin_genres_clean(p_list text[]) returns text[]
language sql immutable set search_path = ''
as $$
  with presets as (
    select g from unnest(array[
      'Pop', 'Hip hop', 'R&B', 'Rock', 'Indie', 'Country', 'Electronic', 'House', 'Lo-fi', 'Experimental', 'Jazz',
      'Soul', 'Gospel', 'Folk', 'Metal', 'Punk', 'Latin', 'Afrobeats', 'K-pop', 'Reggae', 'Ambient', 'Cinematic',
      'Musical theatre', 'Children''s', 'Comedy'
    ]) g
  ), tidy as (
    select btrim(regexp_replace(e, '[[:space:][:cntrl:]]+', ' ', 'g')) as t, o
    from unnest(coalesce(p_list, '{}'::text[])) with ordinality x(e, o)
  ), spelled as (
    select coalesce(p.g, tidy.t) as g, tidy.o
    from tidy left join presets p on lower(p.g) = lower(tidy.t)
    where tidy.t <> ''
  ), firsts as (
    select distinct on (lower(g)) g, o from spelled order by lower(g), o
  )
  select coalesce(array_agg(g order by o), '{}'::text[]) from firsts;
$$;

create or replace function public.admin_song_labels(
  p_query text default null, p_missing text default 'any', p_limit int default 100, p_offset int default 0)
returns json
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_q text := nullif(lower(btrim(coalesce(p_query, ''))), '');
  v_missing text := coalesce(p_missing, 'any');
  v_limit int := least(greatest(coalesce(p_limit, 100), 1), 200);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_out json;
begin
  perform public.admin_need('songs');
  if v_missing not in ('any','ai_level','model','either','genres') then raise exception 'That filter is not one ONUS knows'; end if;
  with m as (
    select s.id, s.created_at from public.songs s
    left join public.profiles pr on pr.id = s.owner_id
    where (v_q is null or strpos(lower(s.title), v_q) > 0 or strpos(lower(pr.handle::text), ltrim(v_q, '@')) > 0)
      and case v_missing
        when 'ai_level' then s.ai_level is null
        when 'model' then s.model_version is null
        when 'either' then s.ai_level is null or s.model_version is null
        when 'genres' then coalesce(cardinality(s.genres), 0) = 0
        else true end
  ), page as (
    select m.id, m.created_at from m order by m.created_at desc, m.id limit v_limit offset v_offset
  )
  select json_build_object(
    'total', (select count(*) from m)::int,
    'rows', (select coalesce(json_agg(json_build_object(
        'id', s.id, 'title', s.title,
        'handle', (select pr.handle::text from public.profiles pr where pr.id = s.owner_id),
        'created_at', s.created_at, 'made_with', s.made_with, 'model_version', s.model_version, 'ai_level', s.ai_level,
        'genres', to_json(coalesce(s.genres, '{}'::text[])), 'style', s.style,
        'has_file', exists (select 1 from public.radio_tracks t where t.song_id = s.id and t.status = 'active'))
        order by p.created_at desc, p.id), '[]'::json)
      from page p join public.songs s on s.id = p.id)
  ) into v_out;
  return v_out;
end $$;

-- p_add / p_remove: genres to put on or take off each song. p_replace: set exactly this list ('{}' clears it).
-- p_style: null leaves the style as it is, '' clears it, anything else sets it.
-- A song holds 6 genres (songs_genres_check). When adding goes past that, the song keeps its first 6 and counts
-- in 'capped'. 'previous' lists each changed song as it was before, for Undo; the audit log keeps the same.
create or replace function public.admin_song_genres_set(
  p_songs uuid[], p_add text[] default null, p_remove text[] default null, p_replace text[] default null, p_style text default null)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
  c_max constant int := 6;
  c_len constant int := 30;
  v_add text[] := public.admin_genres_clean(p_add);
  v_remove text[] := public.admin_genres_clean(p_remove);
  v_replace text[] := case when p_replace is null then null else public.admin_genres_clean(p_replace) end;
  v_style text := case when p_style is null then null else btrim(p_style, E' \t\r\n') end;
  v_genres boolean;
  v_songs int;
  v_changed int;
  v_capped int;
  v_previous jsonb;
begin
  perform public.admin_need('songs');
  if p_songs is null or cardinality(p_songs) = 0 then raise exception 'Pick at least one song'; end if;
  if cardinality(p_songs) > 200 then raise exception 'Pick 200 songs or fewer at a time'; end if;
  v_genres := v_replace is not null or cardinality(v_add) > 0 or cardinality(v_remove) > 0;
  if not v_genres and v_style is null then raise exception 'Pick a genre or type a style to set'; end if;
  if v_replace is not null and (cardinality(v_add) > 0 or cardinality(v_remove) > 0) then
    raise exception 'Replace the genres, or add and remove some, but not both at once'; end if;
  if greatest(cardinality(v_add), coalesce(cardinality(v_replace), 0)) > c_max then
    raise exception 'A song can have up to % genres. Pick fewer', c_max; end if;
  if exists (select 1 from unnest(v_add || coalesce(v_replace, '{}'::text[])) g where char_length(g) > c_len) then
    raise exception 'Keep each genre to % characters or fewer', c_len; end if;
  if char_length(v_style) > 1000 then raise exception 'Keep the style to 1000 characters or fewer'; end if;

  with cur as (
    select s.id, coalesce(s.genres, '{}'::text[]) as genres, s.style
    from public.songs s where s.id = any(p_songs)
    order by s.id for update
  ), want as (
    select cur.*,
      case
        when not v_genres then cur.genres
        when v_replace is not null then v_replace
        else public.admin_genres_clean(
          array(select g from unnest(cur.genres) with ordinality x(g, o)
                where lower(btrim(g)) <> all (array(select lower(r) from unnest(v_remove) r)) order by o) || v_add)
      end as full_list,
      case when v_style is null then cur.style else nullif(v_style, '') end as new_style
    from cur
  ), diff as (
    select want.*, full_list[1:c_max] as new_genres,
      (full_list[1:c_max] is distinct from genres or new_style is distinct from style) as is_changed
    from want
  ), upd as (
    update public.songs s set genres = d.new_genres, style = d.new_style
    from diff d where s.id = d.id and d.is_changed
    returning s.id
  )
  select count(*)::int, (select count(*) from upd)::int, (count(*) filter (where cardinality(full_list) > c_max))::int,
    coalesce(jsonb_agg(
      case when v_style is null then jsonb_build_object('id', id, 'genres', to_jsonb(genres))
           else jsonb_build_object('id', id, 'genres', to_jsonb(genres), 'style', style) end
      order by id) filter (where is_changed), '[]'::jsonb)
  into v_songs, v_changed, v_capped, v_previous
  from diff;

  perform public.admin_log('song.genres', 'song', 'bulk', jsonb_build_object(
    'count', v_songs, 'changed', v_changed, 'capped', v_capped,
    'add', case when cardinality(v_add) > 0 then to_jsonb(v_add) end,
    'remove', case when cardinality(v_remove) > 0 then to_jsonb(v_remove) end,
    'replace', to_jsonb(v_replace), 'style', v_style, 'previous', v_previous));
  return json_build_object('songs', v_songs, 'changed', v_changed, 'capped', v_capped, 'previous', v_previous);
end $$;

revoke all on function public.admin_genres_clean(text[]) from public, anon, authenticated;
revoke all on function public.admin_song_labels(text, text, int, int) from public, anon;
revoke all on function public.admin_song_genres_set(uuid[], text[], text[], text[], text) from public, anon;
grant execute on function public.admin_song_labels(text, text, int, int) to authenticated;
grant execute on function public.admin_song_genres_set(uuid[], text[], text[], text[], text) to authenticated;
