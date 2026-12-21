-- Standing rights declaration and no daily file limit for ONUS admins (Dec 21 2026).
--
-- 1. public.standing_rights: an artist can say once, for every song file they add from now on, that
--    the songs are their own and paid plan downloads (made_and_paid), which paid Suno plan (plan), that
--    they give ONUS the free, non-exclusive streaming permission (stream_license), and which songwriters'
--    rights group they belong to (pro_group). Opt-in per account, off until the artist ticks the boxes
--    themselves. History is kept: turning it on again or stopping it never overwrites a row, it closes
--    the open one (revoked_at) and, when turning on, adds a new one.
--      set_standing_rights(plan, pro, made_and_paid, license)  both booleans must be true
--      revoke_standing_rights()                                 stops it; returns how many rows closed
--      song_file_confirm_standing(track)                        confirms one new file from the caller's
--                                                               active declaration (checked here, not
--                                                               trusted from the client) and records it
--                                                               on the file (radio_tracks.standing_rights_id)
-- 2. Daily song file limit: unchanged (20 in any 24 hours, and 5 on the old radio route) for everyone,
--    except ONUS admins (public.radio_is_admin()), who have none. The allowance functions return
--    1000000 for admins, which the site shows as "No daily limit".
--
-- Additive only: a new table, a new nullable column, new functions, and four function bodies replaced
-- with the same behaviour for everyone who is not an admin. Nothing dropped or renamed.
--
-- Rollback (if ever needed): re-create song_file_allowance, song_file_add, radio_upload_allowance and
-- radio_add_track from 20261218120000_onus_song_files.sql and 20261217210000_onus_radio.sql (security
-- invoker for song_file_allowance, per 20261218121000), then drop the three new functions,
-- radio_tracks.standing_rights_id and public.standing_rights.

-- =====================================================================
-- 1. The declaration
-- =====================================================================
create table if not exists public.standing_rights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null check (plan in ('pro','premier','platinum')),
  pro_group text not null check (pro_group in ('none','bmi','ascap','sesac','gmr','other')),
  made_and_paid boolean not null check (made_and_paid),
  stream_license boolean not null check (stream_license),
  declared_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (revoked_at is null or revoked_at >= declared_at)
);
comment on table public.standing_rights is 'An artist''s standing rights declaration for every song file they add while it is on: their own songs, paid Suno plan downloads on plan, and ONUS''s free, non-exclusive streaming permission, with their rights group. One open row (revoked_at null) at most per artist; older rows are kept as history.';
create unique index if not exists standing_rights_one_open on public.standing_rights(user_id) where revoked_at is null;
create index if not exists standing_rights_user_idx on public.standing_rights(user_id, declared_at desc);

alter table public.standing_rights enable row level security;
drop policy if exists "standing_rights read own" on public.standing_rights;
create policy "standing_rights read own" on public.standing_rights
  for select to authenticated using (user_id = (select auth.uid()));
-- no write policies: changes go through the functions below
revoke all on table public.standing_rights from anon;
revoke insert, update, delete, truncate, references, trigger on table public.standing_rights from authenticated;
grant select on table public.standing_rights to authenticated;

alter table public.radio_tracks
  add column if not exists standing_rights_id uuid references public.standing_rights(id) on delete set null;
comment on column public.radio_tracks.standing_rights_id is 'Set when the file''s paid plan confirmation and streaming permission came from the owner''s standing rights declaration, not from boxes ticked for this file.';
create index if not exists radio_tracks_standing_rights_idx on public.radio_tracks(standing_rights_id) where standing_rights_id is not null;

create or replace function public.set_standing_rights(p_plan text, p_pro text, p_made_and_paid boolean, p_license boolean)
returns public.standing_rights
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.standing_rights%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_made_and_paid is not true then
    raise exception 'Tick the box to confirm every song you add is your own and a paid plan download';
  end if;
  if p_license is not true then
    raise exception 'Tick the box to give ONUS permission to stream the songs you add';
  end if;
  if p_plan is null or p_plan not in ('pro','premier','platinum') then
    raise exception 'Pick the paid Suno plan you download your songs on: Pro, Premier or Platinum';
  end if;
  if p_pro is null or p_pro not in ('none','bmi','ascap','sesac','gmr','other') then
    raise exception 'Pick your performing rights group, or None';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('standing_rights:' || v_uid::text, 0));
  update public.standing_rights set revoked_at = now() where user_id = v_uid and revoked_at is null;
  insert into public.standing_rights (user_id, plan, pro_group, made_and_paid, stream_license)
  values (v_uid, p_plan, p_pro, true, true)
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.revoke_standing_rights()
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  update public.standing_rights set revoked_at = now() where user_id = v_uid and revoked_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Confirms one of the caller's files from their open declaration. Only files added after the
-- declaration was made, and only Suno songs (the declaration names a Suno plan).
create or replace function public.song_file_confirm_standing(p_track uuid)
returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype; v_dec public.standing_rights%rowtype; v_tool text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_dec from public.standing_rights where user_id = v_uid and revoked_at is null;
  if not found then raise exception 'Your rights setting for all songs is off. Confirm this file on the song''s page'; end if;
  select * into v_row from public.radio_tracks where id = p_track for update;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can confirm it'; end if;
  if v_row.status = 'removed' then raise exception 'This song file was removed'; end if;
  if v_row.created_at < v_dec.declared_at then
    raise exception 'Your rights setting covers files added after you turned it on. Confirm this file on the song''s page';
  end if;
  select made_with into v_tool from public.songs where id = v_row.song_id;
  if coalesce(v_tool, 'suno') <> 'suno' then
    raise exception 'Your rights setting covers Suno songs. Confirm this file on the song''s page';
  end if;
  update public.radio_tracks
  set suno_plan = v_dec.plan,
      paid_download_confirmed_at = now(), radio_grace_until = null,
      stream_license_at = now(), stream_license_grace_until = null,
      pro_group = v_dec.pro_group,
      standing_rights_id = v_dec.id
  where id = p_track returning * into v_row;
  return v_row;
end $$;

revoke all on function public.set_standing_rights(text, text, boolean, boolean) from public, anon;
revoke all on function public.revoke_standing_rights() from public, anon;
revoke all on function public.song_file_confirm_standing(uuid) from public, anon;
grant execute on function public.set_standing_rights(text, text, boolean, boolean) to authenticated;
grant execute on function public.revoke_standing_rights() to authenticated;
grant execute on function public.song_file_confirm_standing(uuid) to authenticated;

-- =====================================================================
-- 2. Daily limits: unchanged, except no limit for ONUS admins
-- =====================================================================
create or replace function public.song_file_allowance() returns integer
language plpgsql stable security invoker set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_used int;
begin
  if v_uid is null then raise exception 'Sign in to add a song file'; end if;
  if public.radio_is_admin() then return 1000000; end if;
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  return greatest(0, 20 - v_used);
end $$;

create or replace function public.radio_upload_allowance() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_used int;
begin
  if v_uid is null then raise exception 'Sign in to send a song to the radio'; end if;
  if public.radio_is_admin() then return 1000000; end if;
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  return greatest(0, 5 - v_used);
end $$;

create or replace function public.song_file_add(
  p_song uuid, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer,
  p_car_key text, p_car_bytes integer, p_explicit boolean, p_on_radio boolean,
  p_rights boolean, p_expires bigint, p_ticket text
) returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_expect text; v_used int; v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in to add a song file'; end if;
  if p_rights is not true then raise exception 'Confirm the song is yours to share before adding the file'; end if;
  if p_explicit is null or p_on_radio is null then raise exception 'Say whether the song has explicit lyrics and whether it plays on the radio'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'You can only add files to your own ONUS songs';
  end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Song files are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  v_expect := encode(extensions.hmac(
    format('v2|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, p_content_type, p_bytes, p_duration_ms,
      coalesce(p_car_key, ''), coalesce(p_car_bytes::text, ''),
      case when p_explicit then '1' else '0' end, case when p_on_radio then '1' else '0' end, p_expires),
    v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This upload could not be checked. Try again'; end if;

  perform pg_advisory_xact_lock(hashtextextended('radio_tracks:' || v_uid::text, 0));
  if not public.radio_is_admin() then
    select count(*) into v_used from public.radio_tracks
    where uploader_id = v_uid and created_at > now() - interval '24 hours';
    if v_used >= 20 then raise exception 'You can add 20 song files a day. Try again tomorrow'; end if;
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'hidden') then
    raise exception 'This song''s file is waiting for review after reports';
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'active') then
    raise exception 'This song already has a file. Remove it first to add a new one';
  end if;

  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms,
    rights_confirmed_at, is_first_upload, on_radio, explicit, car_r2_key, car_byte_size)
  values (p_song, v_uid, p_key, p_content_type, p_bytes, p_duration_ms, now(),
    p_on_radio and not exists (select 1 from public.radio_tracks where uploader_id = v_uid and on_radio),
    p_on_radio, p_explicit, p_car_key, p_car_bytes)
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.radio_add_track(
  p_song uuid, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer,
  p_rights boolean, p_expires bigint, p_ticket text
) returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_expect text; v_used int; v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in to send a song to the radio'; end if;
  if p_rights is not true then raise exception 'Confirm the song is yours to share before sending it'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'You can only send your own ONUS songs to the radio';
  end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Radio uploads are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  v_expect := encode(extensions.hmac(
    format('v1|%s|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, p_content_type, p_bytes, p_duration_ms, p_expires),
    v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This upload could not be checked. Try again'; end if;

  -- one at a time per uploader, so two uploads at once cannot pass the daily limit together
  perform pg_advisory_xact_lock(hashtextextended('radio_tracks:' || v_uid::text, 0));
  if not public.radio_is_admin() then
    select count(*) into v_used from public.radio_tracks
    where uploader_id = v_uid and created_at > now() - interval '24 hours';
    if v_used >= 5 then raise exception 'You can send 5 songs a day to the radio. Try again tomorrow'; end if;
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'hidden') then
    raise exception 'This song is waiting for review after reports';
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'active') then
    raise exception 'This song is already on the radio';
  end if;

  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms,
    rights_confirmed_at, is_first_upload)
  values (p_song, v_uid, p_key, p_content_type, p_bytes, p_duration_ms, now(),
    not exists (select 1 from public.radio_tracks where uploader_id = v_uid))
  returning * into v_row;
  return v_row;
end $$;
