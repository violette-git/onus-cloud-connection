-- Self-serve account deletion (Settings, "Delete my account").
--
-- delete_my_account(p_handle) deletes the caller's row from auth.users. Every public table that points at
-- auth.users or public.profiles cascades (checked Dec 22 2026: all "on delete cascade" or "on delete set null",
-- none restrict), so profiles, songs, posts, comments, likes, follows, messages, playlists, song files, collab
-- rooms and takes, chat messages and the rest go with it. Reactions on the deleted songs and comments go through
-- the existing reactions_cleanup triggers. analytics_events.user_id is set to null (anonymous counts stay).
-- Moderation records written by other people (reports about this account) stay, so mods keep their history.
--
-- Song and take audio lives in Cloudflare R2, which SQL cannot reach. The function returns the R2 keys of
-- every file that belonged to the account (its song files and car copies, its collab takes, and takes in collab
-- rooms it owned, which go with the room) and also records them in public.account_deleted_files. The Pages
-- worker route POST /api/account/delete deletes those objects from R2 and then calls
-- account_files_purged(p_keys) with the same (still signed) access token to clear them from the list.
-- Anything left in the list (an account deleted straight through the RPC, or an R2 error) is waiting for the
-- owner to purge it from the onus-radio R2 bucket.
--
-- Owner accounts (admin_roles 'owner', or radio_admins) are refused with a friendly message, so the people who
-- run ONUS can't delete themselves by accident.
--
-- Additive only: one new table, two new functions. Safe to run twice.

create table if not exists public.account_deleted_files (
  r2_key text primary key check (r2_key ~ '^(radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)$'),
  account_id uuid not null,
  queued_at timestamptz not null default now()
);
alter table public.account_deleted_files enable row level security;
revoke all on public.account_deleted_files from public, anon, authenticated;
comment on table public.account_deleted_files is
  'R2 files of deleted ONUS accounts still to remove from the bucket. account_id is the old auth user id (the account no longer exists). No client role can read it.';
create index if not exists account_deleted_files_account_idx on public.account_deleted_files(account_id);

create or replace function public.delete_my_account(p_handle text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_handle text;
  v_typed text := lower(btrim(coalesce(p_handle, '')));
  v_keys text[];
begin
  if v_uid is null then
    raise exception 'Sign in to delete your account.';
  end if;
  select p.handle into v_handle from public.profiles p where p.id = v_uid;
  if v_typed like '@%' then v_typed := substr(v_typed, 2); end if;
  if v_handle is null or v_typed <> lower(v_handle) then
    raise exception 'Type your handle exactly as it shows to confirm.';
  end if;
  if exists (select 1 from public.admin_roles r where r.user_id = v_uid and r.role = 'owner')
     or exists (select 1 from public.radio_admins a where a.user_id = v_uid) then
    raise exception 'This is an ONUS owner account, so it can''t be deleted here. Hand the owner role to someone else in the admin console first.';
  end if;

  select coalesce(array_agg(distinct k) filter (where k is not null), '{}') into v_keys
  from (
    select t.r2_key as k from public.radio_tracks t
      where t.uploader_id = v_uid or t.song_id in (select s.id from public.songs s where s.owner_id = v_uid)
    union all
    select t.car_r2_key from public.radio_tracks t
      where t.uploader_id = v_uid or t.song_id in (select s.id from public.songs s where s.owner_id = v_uid)
    union all
    select c.r2_key from public.collab_takes c
      where c.author_id = v_uid or c.room_id in (select r.id from public.collab_rooms r where r.owner_id = v_uid)
  ) keys
  where k ~ '^(radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)$';

  insert into public.account_deleted_files (r2_key, account_id)
  select k, v_uid from unnest(v_keys) k
  on conflict (r2_key) do nothing;

  delete from auth.users u where u.id = v_uid;
  return v_keys;
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
comment on function public.delete_my_account(text) is
  'Deletes the caller''s ONUS account (auth.users row; everything else cascades). p_handle must match their handle. Refused for owners. Returns the R2 keys to delete.';

-- Called by the worker right after it deleted the files from R2, with the deleted account's access token
-- (still signed until it expires). Only clears that former account's own entries, and only once the
-- account is really gone.
create or replace function public.account_files_purged(p_keys text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n integer;
begin
  if v_uid is null then return 0; end if;
  if exists (select 1 from auth.users u where u.id = v_uid) then return 0; end if;
  delete from public.account_deleted_files f where f.account_id = v_uid and f.r2_key = any(coalesce(p_keys, '{}'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.account_files_purged(text[]) from public, anon;
grant execute on function public.account_files_purged(text[]) to authenticated;
