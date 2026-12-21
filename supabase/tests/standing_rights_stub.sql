-- Extra stand-ins for 20261221110000_onus_standing_rights.sql (local test only), on top of radio_stub.sql,
-- song_files_stub.sql and the radio and song file migrations: the admin list and the columns later
-- migrations added (radio_admins, songs.made_with, the paid plan and streaming permission columns).
create table if not exists public.radio_admins (user_id uuid primary key references public.profiles(id) on delete cascade);
create or replace function public.radio_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.radio_admins where user_id = (select auth.uid()));
$$;
grant execute on function public.radio_is_admin() to anon, authenticated;
alter table public.songs add column if not exists made_with text not null default 'suno';
alter table public.radio_tracks
  add column if not exists suno_plan text,
  add column if not exists paid_download_confirmed_at timestamptz,
  add column if not exists radio_grace_until timestamptz,
  add column if not exists stream_license_at timestamptz,
  add column if not exists pro_group text,
  add column if not exists stream_license_grace_until timestamptz;
