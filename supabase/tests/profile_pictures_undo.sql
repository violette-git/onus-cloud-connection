-- Takes 20261227021500_onus_profile_pictures.sql back out. Uploaded pictures leave the profiles (initials and accent
-- colors show again); their files stay listed in account_deleted_files, to delete from the onus-radio R2 bucket.
begin;
update public.profiles set avatar_url = null where avatar_url like 'https://onus.social/api/picture/%';
update public.profiles set banner_url = null where banner_url like 'https://onus.social/api/picture/%';
insert into public.account_deleted_files (r2_key, account_id)
  select r2_key, owner_id from public.profile_pictures where purged_at is null on conflict (r2_key) do nothing;
do $$ declare v text; begin
  select pg_get_functiondef('public.delete_my_account(text)'::regprocedure) into v;
  v := replace(v, '
    union all
    select pp.r2_key from public.profile_pictures pp where pp.owner_id = v_uid and pp.purged_at is null', '');
  execute replace(v, '''^((radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)|pics/[0-9a-f]{32}\.jpg)$''', '''^(radio|collab)/[0-9a-f]{32}\.(mp3|m4a|wav)$''');
end $$;
drop function if exists public.profile_pictures_purged(text[]), public.admin_picture_remove(uuid, text, text), public.profile_picture_clear(text),
  public.profile_picture_set(text, text, integer, bigint, text), public.profile_picture_drop(uuid, text), public.profile_picture_url(text);
drop table if exists public.profile_pictures;
commit;
-- account_deleted_files keeps the wider check; it does nothing without the rest.
