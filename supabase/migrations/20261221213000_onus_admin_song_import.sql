-- ONUS admin song import (Dec 21 2026): the owner's own PC tool (tools/suno-import) matches song
-- files to his Suno profile clips, uploads them to R2 and writes a manifest; these functions add
-- those files to his ONUS accounts. Nothing here is reachable from the website: both functions run
-- for the service role only (anon and authenticated may not execute them).
--
--   admin_import_song_file(p jsonb)  one manifest entry: finds the owner's song by its Suno clip id
--                                    (or makes it as /songs/new does: tool Suno, the Suno link, the
--                                    title, no genres, no AI label), skips it when the song already has
--                                    a file, then adds the file as song_file_add does. When the owner
--                                    has an open standing rights declaration, the file records those
--                                    rights (as song_file_confirm_standing does) and plays on the radio;
--                                    otherwise the radio is off and no rights are recorded (flagged in
--                                    the result).
--   admin_import_manifest(p jsonb)   a whole manifest ({batch, entries}); each entry on its own, so one
--                                    bad entry does not stop the rest; returns counts, the per-entry
--                                    results and the R2 keys of skipped entries (to delete from R2).
--
-- Schema, additive only:
--   radio_tracks.import_batch  new nullable column: the manifest key (imports/<time>.json) a file came in
--                              by, so a batch can be found, checked and removed later.
-- Three CHECK constraints are replaced in this transaction by wider ones that every existing row meets
-- (added first, then the old one dropped, as 20261219120000_onus_song_files_wav.sql did):
--   radio_tracks_duration_ms_check     30 s to 10 min   -> radio_tracks_duration_v2: 30 s to 4 hours
--   radio_tracks_size_by_type          mp3/m4a <= 20 MB -> radio_tracks_size_by_type_v2: also up to the
--                                                          64 MB overall cap for imported files only
--   radio_tracks_car_byte_size_check   car <= 20 MB     -> radio_tracks_car_size_v2: also up to 64 MB for
--                                                          imported files only
-- The site's own upload route (src/radio/routes.ts) keeps its limits (10 minutes, 20 MB, car 12 MB)
-- and song_file_add never sets import_batch, so normal uploads are unchanged. Nobody but the service
-- role and these functions can write radio_tracks (authenticated and anon have SELECT only).
--
-- Rollback (if ever needed, after removing imported rows that break the old limits):
--   drop function public.admin_import_manifest(jsonb), public.admin_import_song_file(jsonb);
--   re-add the three old checks, drop the three _v2 checks, then drop column radio_tracks.import_batch.

alter table public.radio_tracks
  add column if not exists import_batch text
    check (import_batch is null or import_batch ~ '^imports/[0-9A-Za-z._-]{1,80}\.json$');
comment on column public.radio_tracks.import_batch is 'Set when the file came in by the owner''s import tool: the manifest key in R2 (imports/<time>.json). Imported files may be longer and larger than site uploads.';
create index if not exists radio_tracks_import_batch_idx on public.radio_tracks(import_batch) where import_batch is not null;

alter table public.radio_tracks
  add constraint radio_tracks_duration_v2 check (duration_ms between 30000 and 14400000),
  add constraint radio_tracks_size_by_type_v2 check (content_type = 'audio/wav' or byte_size <= 20971520 or import_batch is not null),
  add constraint radio_tracks_car_size_v2 check (
    car_byte_size is null
    or car_byte_size between 1 and 20971520
    or (import_batch is not null and car_byte_size between 1 and 67108864));

alter table public.radio_tracks drop constraint if exists radio_tracks_duration_ms_check;
alter table public.radio_tracks drop constraint if exists radio_tracks_size_by_type;
alter table public.radio_tracks drop constraint if exists radio_tracks_car_byte_size_check;

-- =====================================================================
-- One entry
-- =====================================================================
create or replace function public.admin_import_song_file(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_account uuid;
  v_suno text := lower(btrim(coalesce(p->>'suno_id', '')));
  v_title text := left(btrim(regexp_replace(coalesce(p->>'title', ''), '\s+', ' ', 'g')), 120);
  v_key text := p->>'key';
  v_type text := p->>'type';
  v_bytes bigint;
  v_ms bigint;
  v_car_key text := nullif(p->>'car_key', '');
  v_car_bytes bigint;
  v_batch text := p->>'batch';
  v_explicit boolean := coalesce((p->>'explicit')::boolean, false);
  v_song uuid;
  v_created boolean := false;
  v_dec public.standing_rights%rowtype;
  v_has_rights boolean;
  v_row public.radio_tracks%rowtype;
  v_orphans jsonb;
begin
  begin
    v_account := (p->>'account_id')::uuid;
    v_bytes := (p->>'bytes')::bigint;
    v_ms := (p->>'duration_ms')::bigint;
    v_car_bytes := (p->>'car_bytes')::bigint;
  exception when others then
    raise exception 'Entry has a bad account_id, bytes, duration_ms or car_bytes';
  end;
  v_orphans := (select coalesce(jsonb_agg(x), '[]'::jsonb) from unnest(array[v_key, v_car_key]) as x where x is not null);

  if v_account is null or not exists (select 1 from public.radio_admins a where a.user_id = v_account) then
    raise exception 'Imports are only for ONUS admin accounts';
  end if;
  if v_suno !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Entry has no Suno clip id';
  end if;
  if v_batch is null or v_batch !~ '^imports/[0-9A-Za-z._-]{1,80}\.json$' then
    raise exception 'Entry has no manifest key (imports/<time>.json)';
  end if;
  if v_key is null or v_key !~ '^radio/[0-9a-f]{32}\.(mp3|m4a|wav)$' then raise exception 'Entry has a bad R2 key'; end if;
  if v_type is null or v_type not in ('audio/mpeg', 'audio/mp4', 'audio/wav')
     or (v_type = 'audio/mpeg') <> (v_key like '%.mp3') or (v_type = 'audio/mp4') <> (v_key like '%.m4a') or (v_type = 'audio/wav') <> (v_key like '%.wav') then
    raise exception 'Entry type does not fit its key';
  end if;
  if v_bytes is null or v_bytes < 1 or v_bytes > 67108864 then raise exception 'Entry file size is out of range'; end if;
  if v_ms is null or v_ms < 30000 or v_ms > 14400000 then raise exception 'Song files must be 30 seconds to 4 hours long'; end if;
  if (v_car_key is null) <> (v_car_bytes is null) then raise exception 'Car copy key and size go together'; end if;
  if v_car_key is not null and (v_car_key !~ '^radio/[0-9a-f]{32}\.mp3$' or v_car_bytes < 1 or v_car_bytes > 67108864 or v_car_key = v_key) then
    raise exception 'Entry has a bad car copy';
  end if;
  if v_type = 'audio/wav' and v_car_key is null then raise exception 'A wav needs its car copy'; end if;

  -- one at a time per account (the same lock song_file_add takes)
  perform pg_advisory_xact_lock(hashtextextended('radio_tracks:' || v_account::text, 0));

  -- the same files sent twice (a manifest applied again)
  if exists (select 1 from public.radio_tracks t
             where t.r2_key in (v_key, coalesce(v_car_key, v_key)) or t.car_r2_key in (v_key, coalesce(v_car_key, v_key))) then
    return jsonb_build_object('status', 'already_imported', 'suno_id', v_suno, 'key', v_key);
  end if;

  select s.id into v_song from public.songs s where s.owner_id = v_account and s.suno_song_id = v_suno;
  if v_song is not null then
    if exists (select 1 from public.radio_tracks t where t.song_id = v_song and t.status = 'hidden') then
      return jsonb_build_object('status', 'skipped', 'reason', 'file waiting for review', 'suno_id', v_suno, 'song_id', v_song, 'orphan_keys', v_orphans);
    end if;
    if exists (select 1 from public.radio_tracks t where t.song_id = v_song and t.status = 'active') then
      return jsonb_build_object('status', 'skipped', 'reason', 'song already has a file', 'suno_id', v_suno, 'song_id', v_song, 'orphan_keys', v_orphans);
    end if;
  else
    if v_title = '' then v_title := 'Untitled'; end if;
    insert into public.songs (owner_id, made_with, suno_url, title, genres)
    values (v_account, 'suno', 'https://suno.com/song/' || v_suno, v_title, '{}')
    returning id into v_song;
    v_created := true;
  end if;

  select * into v_dec from public.standing_rights d where d.user_id = v_account and d.revoked_at is null;
  v_has_rights := found;

  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms,
    rights_confirmed_at, is_first_upload, on_radio, explicit, car_r2_key, car_byte_size, import_batch,
    suno_plan, paid_download_confirmed_at, stream_license_at, pro_group, standing_rights_id)
  values (v_song, v_account, v_key, v_type, v_bytes, v_ms, now(),
    v_has_rights and not exists (select 1 from public.radio_tracks t where t.uploader_id = v_account and t.on_radio),
    v_has_rights, v_explicit, v_car_key, v_car_bytes, v_batch,
    case when v_has_rights then v_dec.plan end,
    case when v_has_rights then now() end,
    case when v_has_rights then now() end,
    case when v_has_rights then v_dec.pro_group end,
    case when v_has_rights then v_dec.id end)
  returning * into v_row;

  return jsonb_strip_nulls(jsonb_build_object(
    'status', 'added',
    'suno_id', v_suno,
    'song_id', v_song,
    'song_created', v_created,
    'track_id', v_row.id,
    'on_radio', v_row.on_radio,
    'rights', case when v_has_rights then 'standing' else 'none' end,
    'flag', case when not v_has_rights then 'radio off: this account has no standing rights setting' end));
end $$;

comment on function public.admin_import_song_file(jsonb) is 'Owner import tool, service role only: adds one imported song file (manifest entry) to the owner''s song for its Suno clip, making the song when needed. See tools/suno-import.';

-- =====================================================================
-- A whole manifest
-- =====================================================================
create or replace function public.admin_import_manifest(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_batch text := p->>'batch';
  v_entry jsonb;
  v_res jsonb;
  v_results jsonb := '[]'::jsonb;
  v_orphans jsonb := '[]'::jsonb;
  v_added int := 0; v_created int := 0; v_on int := 0; v_off int := 0; v_skipped int := 0; v_again int := 0; v_errors int := 0;
  v_i int := 0;
begin
  if jsonb_typeof(p->'entries') is distinct from 'array' then raise exception 'The manifest has no entries list'; end if;
  if v_batch is null or v_batch !~ '^imports/[0-9A-Za-z._-]{1,80}\.json$' then
    raise exception 'The manifest has no batch key (imports/<time>.json)';
  end if;
  for v_entry in select e from jsonb_array_elements(p->'entries') as e loop
    v_i := v_i + 1;
    begin
      v_res := public.admin_import_song_file(v_entry || jsonb_build_object('batch', v_batch));
    exception when others then
      v_res := jsonb_build_object('status', 'error', 'error', sqlerrm,
        'orphan_keys', (select coalesce(jsonb_agg(x), '[]'::jsonb) from unnest(array[v_entry->>'key', nullif(v_entry->>'car_key', '')]) as x where x is not null));
    end;
    v_res := v_res || jsonb_strip_nulls(jsonb_build_object('n', v_i, 'file', v_entry->>'file', 'handle', v_entry->>'handle'));
    case v_res->>'status'
      when 'added' then
        v_added := v_added + 1;
        if (v_res->>'song_created')::boolean then v_created := v_created + 1; end if;
        if (v_res->>'on_radio')::boolean then v_on := v_on + 1; else v_off := v_off + 1; end if;
      when 'skipped' then v_skipped := v_skipped + 1;
      when 'already_imported' then v_again := v_again + 1;
      else v_errors := v_errors + 1;
    end case;
    if v_res ? 'orphan_keys' then v_orphans := v_orphans || (v_res->'orphan_keys'); end if;
    v_results := v_results || jsonb_build_array(v_res);
  end loop;
  return jsonb_build_object(
    'batch', v_batch,
    'counts', jsonb_build_object('entries', v_i, 'added', v_added, 'songs_created', v_created, 'radio_on', v_on, 'radio_off', v_off,
      'skipped', v_skipped, 'already_imported', v_again, 'errors', v_errors),
    'orphan_keys', v_orphans,
    'results', v_results);
end $$;

comment on function public.admin_import_manifest(jsonb) is 'Owner import tool, service role only: applies a manifest from R2 imports/<time>.json; returns counts, per-entry results and the R2 keys of entries that were not added.';

revoke all on function public.admin_import_song_file(jsonb) from public, anon, authenticated;
revoke all on function public.admin_import_manifest(jsonb) from public, anon, authenticated;
grant execute on function public.admin_import_song_file(jsonb) to service_role;
grant execute on function public.admin_import_manifest(jsonb) to service_role;
