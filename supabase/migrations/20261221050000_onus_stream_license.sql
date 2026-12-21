-- Direct streaming permission for every song file (Dec 21 2026).
--
-- The artist confirms they own the recording and the song, and gives ONUS a free, non-exclusive
-- permission to stream it on ONUS Radio channels, onus.social and the ONUS apps. They take it back by
-- removing the song file. Artists who belong to a performing rights group (BMI, ASCAP, SESAC or GMR,
-- the groups that collect songwriting royalties) say which one.
--
-- A file plays on the radio and in the car app only with this permission. Files added before today
-- keep playing until Jan 4 2027 (stream_license_grace_until) so their owners can give it in Settings.
--
-- Rollback: drop the license part of radio_track_cleared (see /mnt/project-files/onus-terms-fixes/ROLLBACK.sql).

alter table public.radio_tracks add column if not exists stream_license_at timestamptz;
alter table public.radio_tracks add column if not exists pro_group text;
alter table public.radio_tracks add column if not exists stream_license_grace_until timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'radio_tracks_pro_group_check') then
    alter table public.radio_tracks add constraint radio_tracks_pro_group_check
      check (pro_group is null or pro_group in ('none','bmi','ascap','sesac','gmr','other'));
  end if;
end $$;
comment on column public.radio_tracks.stream_license_at is 'When the owner confirmed they own the recording and the song and gave ONUS a free, non-exclusive permission to stream it on ONUS Radio, onus.social and the ONUS apps (taken back by removing the file).';
comment on column public.radio_tracks.pro_group is 'The performing rights group the songwriter belongs to: none, bmi, ascap, sesac, gmr or other.';
comment on column public.radio_tracks.stream_license_grace_until is 'Files added before Dec 21 2026 keep playing until this time so the owner can give the streaming permission.';

update public.radio_tracks set stream_license_grace_until = '2027-01-04 06:00:00+00'
where stream_license_at is null and stream_license_grace_until is null and status <> 'removed';

create or replace function public.radio_track_cleared(p_track public.radio_tracks) returns boolean
language sql stable set search_path = '' as $$
  select (p_track.paid_download_confirmed_at is not null
          or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now()))
     and (p_track.stream_license_at is not null
          or (p_track.stream_license_grace_until is not null and p_track.stream_license_grace_until > now()));
$$;

-- Upload confirmation now also takes the streaming permission and the rights group (old 2-argument
-- calls from app builds already out still work and leave the permission for Settings).
drop function if exists public.song_file_confirm(uuid, text);
create or replace function public.song_file_confirm(p_track uuid, p_plan text, p_license boolean default false, p_pro text default null)
returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_plan is null or p_plan not in ('pro','premier','platinum') then
    raise exception 'Pick the paid Suno plan you downloaded this file on: Pro, Premier or Platinum';
  end if;
  if p_pro is not null and p_pro not in ('none','bmi','ascap','sesac','gmr','other') then
    raise exception 'Pick your performing rights group, or None';
  end if;
  select * into v_row from public.radio_tracks where id = p_track for update;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can confirm it'; end if;
  if v_row.status = 'removed' then raise exception 'This song file was removed'; end if;
  update public.radio_tracks
  set suno_plan = p_plan, paid_download_confirmed_at = now(), radio_grace_until = null,
      stream_license_at = case when p_license is true then now() else stream_license_at end,
      stream_license_grace_until = case when p_license is true then null else stream_license_grace_until end,
      pro_group = coalesce(p_pro, pro_group)
  where id = p_track returning * into v_row;
  return v_row;
end $$;

-- The owner gives the streaming permission for one file, or for every file of theirs that lacks it.
create or replace function public.song_file_license(p_track uuid, p_pro text)
returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_pro is null or p_pro not in ('none','bmi','ascap','sesac','gmr','other') then
    raise exception 'Pick your performing rights group, or None';
  end if;
  select * into v_row from public.radio_tracks where id = p_track for update;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can give this permission'; end if;
  if v_row.status = 'removed' then raise exception 'This song file was removed'; end if;
  update public.radio_tracks set stream_license_at = now(), stream_license_grace_until = null, pro_group = p_pro
  where id = p_track returning * into v_row;
  return v_row;
end $$;

create or replace function public.song_file_license_all(p_pro text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_pro is null or p_pro not in ('none','bmi','ascap','sesac','gmr','other') then
    raise exception 'Pick your performing rights group, or None';
  end if;
  update public.radio_tracks set stream_license_at = now(), stream_license_grace_until = null, pro_group = p_pro
  where uploader_id = v_uid and status <> 'removed' and stream_license_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.song_file_confirm(uuid, text, boolean, text) from public, anon;
revoke all on function public.song_file_license(uuid, text) from public, anon;
revoke all on function public.song_file_license_all(text) from public, anon;
grant execute on function public.song_file_confirm(uuid, text, boolean, text) to authenticated;
grant execute on function public.song_file_license(uuid, text) to authenticated;
grant execute on function public.song_file_license_all(text) to authenticated;
