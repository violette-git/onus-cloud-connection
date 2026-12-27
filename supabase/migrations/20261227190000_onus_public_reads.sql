-- What anyone can read straight from the database address, without any key (Dec 27 2026).
--
-- The site is a page in the browser, so the database address and its publishable key are in its code, and the tables
-- the site shows can be read there by anyone. This closes the parts that no screen on the site or in the app asks for:
--
--   1. radio_tracks: how often a song file was reported, its import batch, the id of its rights record, when the rights
--      were confirmed, when its status changed and whether it was a first upload. For signed-in people too.
--   2. Who liked, disliked, gave heat to, reacted to or voted on something: signed-out visitors keep the counts and lose
--      the person. An open song page gets new counts from its check every five seconds instead of at once.
--   3. genre_follows: only your own.
--   4. feature_flags: signed-out visitors get the switch and its name, not its notes or who changed it.
--
-- car_songs() (the song lists in the app and the car) reads whole radio_tracks rows as the caller, so it now reads them
-- itself, with the same rules written out: active files, and hidden songs only for their owner.
--
-- BEFORE YOU APPLY THIS: a page that asks radio_tracks for every column ("*") stops getting an answer. The website and the
-- app name their columns (SONG_FILE_SELECT in src/lib/features/songFile.ts); check that the version that is live does too.
--
-- Only permissions, one read rule and that one function change; no data does. Safe to run twice.
-- Undo: supabase/tests/public_reads_undo.sql

-- ================================================================ 1. song files
create or replace function public.car_songs(p_scope text, p_arg text default null, p_limit integer default 100)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
      join public.songs s on s.id = l.song_id and (s.hidden_at is null or s.owner_id = v_uid)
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
      join public.songs s on s.id = ps.song_id and (s.hidden_at is null or s.owner_id = v_uid)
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
      join public.songs s on s.owner_id = pr.id and (s.hidden_at is null or s.owner_id = v_uid)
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
      join public.songs s on s.id = t.song_id and (s.hidden_at is null or s.owner_id = v_uid)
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
      join public.songs s on s.id = t.song_id and (s.hidden_at is null or s.owner_id = v_uid)
      left join public.profiles pr on pr.id = s.owner_id
      where t.status = 'active' and public.radio_track_cleared(t)
      order by t.created_at desc
      limit v_limit) x;

  else
    raise exception 'Unknown list: use liked, playlist, creator, search or new';
  end if;
  return v_out;
end $$;
revoke all on function public.car_songs(text, text, integer) from public;
grant execute on function public.car_songs(text, text, integer) to anon, authenticated;

revoke select on public.radio_tracks from anon, authenticated;
grant select (id, song_id, uploader_id, r2_key, car_r2_key, content_type, byte_size, car_byte_size, duration_ms, status, on_radio, explicit, created_at, suno_plan, pro_group,
  paid_download_confirmed_at, radio_grace_until, stream_license_at, stream_license_grace_until) on public.radio_tracks to anon, authenticated;
-- Why a song file is waiting (20261227160000_onus_one_box.sql), when that is in: the audio file card shows it.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'radio_tracks' and column_name = 'held_reason') then
    grant select (held_reason) on public.radio_tracks to anon, authenticated;
  end if;
end $$;

-- ================================================================ 2. who liked what, for signed-out visitors
-- The views that count these run as the visitor, and need only the columns left here.
revoke select on public.song_likes, public.song_dislikes, public.heat_votes, public.post_likes, public.comment_votes, public.reactions, public.accident_votes from anon;
grant select (song_id, created_at) on public.song_likes to anon;
grant select (song_id) on public.song_dislikes, public.heat_votes to anon;
grant select (post_id) on public.post_likes to anon;
grant select (comment_id, value) on public.comment_votes to anon;
grant select (target_type, target_id, emoji) on public.reactions to anon;
grant select (accident_id) on public.accident_votes to anon;

-- ================================================================ 3. genres someone follows
drop policy if exists "genre_follows read" on public.genre_follows;
drop policy if exists "genre_follows read own" on public.genre_follows;
create policy "genre_follows read own" on public.genre_follows for select to authenticated using (user_id = (select auth.uid()));
revoke select on public.genre_follows from anon;

-- ================================================================ 4. switches
revoke select on public.feature_flags from anon;
grant select (key, enabled) on public.feature_flags to anon;
