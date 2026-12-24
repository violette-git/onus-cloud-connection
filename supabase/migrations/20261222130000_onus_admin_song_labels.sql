-- Admin bulk labels: list songs with their model version and AI label, and set either one on many songs at once.
-- Cap 'songs' (owner, admin, moderator, curator). Every change goes to the audit log. Additive only.
-- The AI label is the artist's own choice (his rule, Dec 22): it is only ever set on the caller's own songs.
-- The model version is a fact about the file, so admins may set it on any song.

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
  if v_missing not in ('any','ai_level','model','either') then raise exception 'That filter is not one ONUS knows'; end if;
  with m as (
    select s.id, s.created_at from public.songs s
    left join public.profiles pr on pr.id = s.owner_id
    where (v_q is null or strpos(lower(s.title), v_q) > 0 or strpos(lower(pr.handle::text), ltrim(v_q, '@')) > 0)
      and case v_missing
        when 'ai_level' then s.ai_level is null
        when 'model' then s.model_version is null
        when 'either' then s.ai_level is null or s.model_version is null
        else true end
  ), page as (
    select m.id, m.created_at from m order by m.created_at desc limit v_limit offset v_offset
  )
  select json_build_object(
    'total', (select count(*) from m)::int,
    'rows', (select coalesce(json_agg(json_build_object(
        'id', s.id, 'title', s.title,
        'handle', (select pr.handle::text from public.profiles pr where pr.id = s.owner_id),
        'created_at', s.created_at, 'made_with', s.made_with, 'model_version', s.model_version, 'ai_level', s.ai_level)
        order by p.created_at desc), '[]'::json)
      from page p join public.songs s on s.id = p.id)
  ) into v_out;
  return v_out;
end $$;

-- p_ai_level / p_model: null leaves the field as it is, '' clears it, anything else sets it.
create or replace function public.admin_song_labels_set(p_songs uuid[], p_ai_level text default null, p_model text default null)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
  v_ai text := p_ai_level;
  v_uid uuid := (select auth.uid());
  v_own int := 0;
  v_model text := case when p_model is null then null else btrim(regexp_replace(p_model, '\s+', ' ', 'g')) end;
  v_n int;
begin
  perform public.admin_need('songs');
  if p_songs is null or cardinality(p_songs) = 0 then raise exception 'Pick at least one song'; end if;
  if cardinality(p_songs) > 200 then raise exception 'Pick 200 songs or fewer at a time'; end if;
  if v_ai is null and v_model is null then raise exception 'Pick an AI label or a model to set'; end if;
  if v_ai is not null and v_ai <> '' and v_ai not in ('ai_generated','ai_core','ai_production','no_ai') then
    raise exception 'Pick one of the four AI labels'; end if;
  if v_model is not null and v_model <> '' and not (char_length(v_model) between 1 and 40 and v_model ~ '^[A-Za-z0-9 ._+-]+$') then
    raise exception 'A model version is up to 40 letters, numbers, spaces and . _ + -'; end if;
  if v_model is not null then
    update public.songs s set model_version = nullif(v_model, '') where s.id = any(p_songs);
  end if;
  if v_ai is not null then
    update public.songs s set ai_level = nullif(v_ai, '') where s.id = any(p_songs) and s.owner_id = v_uid;
    get diagnostics v_own = row_count;
  end if;
  select count(*) into v_n from public.songs s where s.id = any(p_songs);
  perform public.admin_log('song.labels', 'song', 'bulk',
    jsonb_build_object('songs', to_jsonb(p_songs), 'count', v_n, 'own_labeled', v_own, 'ai_level', v_ai, 'model', v_model));
  return json_build_object('songs', v_n, 'labeled', v_own, 'model_set', case when v_model is null then 0 else v_n end);
end $$;

revoke all on function public.admin_song_labels(text, text, int, int) from public, anon;
revoke all on function public.admin_song_labels_set(uuid[], text, text) from public, anon;
grant execute on function public.admin_song_labels(text, text, int, int) to authenticated;
grant execute on function public.admin_song_labels_set(uuid[], text, text) to authenticated;
