-- Profile pictures and banners people upload themselves (no link to paste).
--
-- The picture is cropped, shrunk and re-made as a JPEG on the person's own device. The Pages worker (src/pictures/
-- routes.ts) checks its bytes, strips everything that is not picture (place, camera, comments), stores it in R2 as
-- pics/<32 hex>.jpg and calls profile_picture_set with a signed ticket, so only files checked there get in.
--
--   public.profile_pictures           one row per uploaded file: who, which kind, and whether it is the one in use
--   profile_picture_set(...)          puts a new picture on the caller's profile; returns old files to delete
--   profile_picture_clear(kind)       takes the caller's picture off (an uploaded one or a link)
--   admin_picture_remove(user, kind)  the same for a moderator: settles the open reports on that profile, noted in the audit log
--   profile_pictures_purged(keys)     the worker says which files are gone from storage
--   delete_my_account, account_deleted_files   also cover these files
--
-- Pictures people already link to keep working. Safe to run twice. Undo: supabase/tests/profile_pictures_undo.sql

create table if not exists public.profile_pictures (
  r2_key text primary key check (r2_key ~ '^pics/[0-9a-f]{32}\.jpg$'),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('avatar', 'banner')),
  byte_size integer not null check (byte_size between 1 and 1048576),
  in_use boolean not null default true,
  created_at timestamptz not null default now(),
  purged_at timestamptz
);
create unique index if not exists profile_pictures_one_in_use on public.profile_pictures(owner_id, kind) where in_use;
create index if not exists profile_pictures_owner_idx on public.profile_pictures(owner_id, created_at desc);
alter table public.profile_pictures enable row level security;
revoke all on public.profile_pictures from public, anon, authenticated;
comment on table public.profile_pictures is
  'Files of uploaded profile pictures and banners (R2 key pics/...). in_use false and purged_at null means the file still has to leave storage. No client role can read it.';

create or replace function public.profile_picture_url(p_key text) returns text
language sql immutable set search_path = '' as $$
  select 'https://onus.social/api/picture/' || substr(p_key, 6)
$$;
revoke all on function public.profile_picture_url(text) from public, anon, authenticated;

-- Takes one kind of picture off a profile and returns every file of that person that still has to leave storage.
create or replace function public.profile_picture_drop(p_user uuid, p_kind text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_keys text[];
begin
  if p_kind is null or p_kind not in ('avatar', 'banner') then raise exception 'Pick the profile picture or the banner'; end if;
  update public.profile_pictures set in_use = false where owner_id = p_user and kind = p_kind and in_use;
  if p_kind = 'avatar' then
    update public.profiles set avatar_url = null where id = p_user and avatar_url is not null;
  else
    update public.profiles set banner_url = null where id = p_user and banner_url is not null;
  end if;
  select coalesce(array_agg(r2_key), '{}') into v_keys
  from public.profile_pictures where owner_id = p_user and not in_use and purged_at is null;
  return v_keys;
end $$;
revoke all on function public.profile_picture_drop(uuid, text) from public, anon, authenticated;

create or replace function public.profile_picture_set(p_kind text, p_key text, p_bytes integer, p_expires bigint, p_ticket text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_keys text[]; v_url text;
begin
  if v_uid is null then raise exception 'Sign in to change your picture'; end if;
  if p_kind is null or p_kind not in ('avatar', 'banner') then raise exception 'Pick the profile picture or the banner'; end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Picture uploads are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  if p_ticket is null or p_ticket <> encode(extensions.hmac(format('pic1|%s|%s|%s|%s|%s', v_uid, p_kind, p_key, p_bytes, p_expires), v_secret, 'sha256'), 'hex') then
    raise exception 'This upload could not be checked. Try again';
  end if;
  perform 1 from public.profiles where id = v_uid for update; -- one change at a time for each person
  if not found then raise exception 'Your profile is still being set up. Try again in a moment'; end if;
  if (select count(*) from public.profile_pictures where owner_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You can change your pictures 20 times a day. Try again tomorrow';
  end if;
  delete from public.profile_pictures where owner_id = v_uid and purged_at < now() - interval '2 days' and created_at < now() - interval '2 days';
  v_keys := public.profile_picture_drop(v_uid, p_kind);
  insert into public.profile_pictures (r2_key, owner_id, kind, byte_size) values (p_key, v_uid, p_kind, p_bytes);
  v_url := public.profile_picture_url(p_key);
  if p_kind = 'avatar' then update public.profiles set avatar_url = v_url where id = v_uid;
  else update public.profiles set banner_url = v_url where id = v_uid; end if;
  return json_build_object('url', v_url, 'old', to_json(v_keys));
end $$;
revoke all on function public.profile_picture_set(text, text, integer, bigint, text) from public, anon;
grant execute on function public.profile_picture_set(text, text, integer, bigint, text) to authenticated;

create or replace function public.profile_picture_clear(p_kind text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to change your picture'; end if;
  return json_build_object('old', to_json(public.profile_picture_drop(auth.uid(), p_kind)));
end $$;
revoke all on function public.profile_picture_clear(text) from public, anon;
grant execute on function public.profile_picture_clear(text) to authenticated;

create or replace function public.admin_picture_remove(p_user uuid, p_kind text, p_note text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare v_was text; v_keys text[]; v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), '');
begin
  perform public.admin_need('moderate');
  if p_kind is null or p_kind not in ('avatar', 'banner') then raise exception 'Pick the profile picture or the banner'; end if;
  select case when p_kind = 'avatar' then avatar_url else banner_url end into v_was from public.profiles where id = p_user for update;
  if not found then raise exception 'That person was not found'; end if;
  if v_was is null then raise exception 'That picture is already gone'; end if;
  v_keys := public.profile_picture_drop(p_user, p_kind);
  update public.reports set status = 'actioned', reviewed_by = auth.uid(), reviewed_at = now(), resolution = coalesce(v_note, 'picture removed')
  where target_type = 'profile' and target_id = p_user and status = 'open';
  perform public.admin_log('picture.remove', 'user', p_user::text, jsonb_build_object('kind', p_kind, 'note', v_note, 'was_link', v_was not like 'https://onus.social/api/picture/%'));
  return json_build_object('old', to_json(v_keys));
end $$;
revoke all on function public.admin_picture_remove(uuid, text, text) from public, anon;
grant execute on function public.admin_picture_remove(uuid, text, text) to authenticated;

-- Only ever marks files that are out of use, so a wrong call can do no harm to a picture that shows.
create or replace function public.profile_pictures_purged(p_keys text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if auth.uid() is null then return 0; end if;
  update public.profile_pictures set purged_at = now()
  where r2_key = any(coalesce(p_keys, '{}')) and not in_use and purged_at is null and (owner_id = auth.uid() or public.admin_can('moderate'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.profile_pictures_purged(text[]) from public, anon;
grant execute on function public.profile_pictures_purged(text[]) to authenticated;

-- Deleting an account takes its pictures along.
do $$
declare v text;
  a text := 'where c.author_id = v_uid or c.room_id in (select r.id from public.collab_rooms r where r.owner_id = v_uid)';
  b text := '''^(radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)$''';
begin
  select pg_get_functiondef('public.delete_my_account(text)'::regprocedure) into v;
  if position('profile_pictures' in v) = 0 then
    if (length(v) - length(replace(v, a, ''))) <> length(a) or (length(v) - length(replace(v, b, ''))) <> length(b) then
      raise exception 'delete_my_account() changed shape; update this migration';
    end if;
    v := replace(v, a, a || '
    union all
    select pp.r2_key from public.profile_pictures pp where pp.owner_id = v_uid and pp.purged_at is null');
    v := replace(v, b, '''^((radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)|pics/[0-9a-f]{32}\.jpg)$''');
    execute v;
  end if;
end $$;
alter table public.account_deleted_files drop constraint if exists account_deleted_files_r2_key_check;
alter table public.account_deleted_files add constraint account_deleted_files_r2_key_check
  check (r2_key ~ '^((radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)|pics/[0-9a-f]{32}\.jpg)$');
