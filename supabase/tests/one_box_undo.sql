-- Takes 20261227160000_onus_one_box.sql back out.
-- A file that waits stays off (status 'hidden', as after reports): its artist can remove it and add it again.
-- Uploaded covers leave the songs, and the Suno cover that was there before comes back; their files stay listed in
-- account_deleted_files, to delete from the onus-radio R2 bucket. Confirmed names and past decisions are deleted.
begin;
drop trigger if exists songs_cover_file on public.songs;
drop trigger if exists songs_cover_file_gone on public.songs;
drop trigger if exists songs_cover_guard on public.songs;
update public.songs s set cover_url = (select c.before_url from public.song_covers c where c.song_id = s.id and c.in_use) where s.cover_url like 'https://onus.social/%';
insert into public.account_deleted_files (r2_key, account_id)
  select r2_key, owner_id from public.song_covers where purged_at is null on conflict (r2_key) do nothing;
alter table public.songs drop constraint if exists songs_cover_url_suno_image;
alter table public.songs add constraint songs_cover_url_suno_image check (
  cover_url is null or (
    char_length(cover_url) <= 400
    and cover_url ~ '^https://cdn[0-9]?\.suno\.ai/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$'
    and cover_url !~ '\.\.'
  )
);
comment on column public.songs.cover_url is 'Cover image from the song''s public Suno page (og:image), Suno image host only. Null: use the generated plate.';
do $$ declare v text; begin
  select pg_get_functiondef('public.delete_my_account(text)'::regprocedure) into v;
  execute replace(v, '
    union all
    select sc.r2_key from public.song_covers sc where sc.owner_id = v_uid and sc.purged_at is null', '');
end $$;

delete from public.notifications where kind in ('file_cleared', 'file_kept_off');
do $$ declare v_vals text[]; begin
  select array_remove(array_remove(string_to_array((regexp_match(pg_get_constraintdef(c.oid), '''\{([a-z_,]+)\}'''))[1], ','), 'file_cleared'), 'file_kept_off') into v_vals
  from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read notifications_kind_check'; end if;
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', v_vals);
end $$;

create or replace function public.radio_track_cleared(p_track public.radio_tracks) returns boolean
language sql stable set search_path to '' as $function$
  select (p_track.paid_download_confirmed_at is not null
          or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now()))
     and (p_track.stream_license_at is not null
          or (p_track.stream_license_grace_until is not null and p_track.stream_license_grace_until > now()));
$function$;
drop trigger if exists radio_tracks_hold_guard on public.radio_tracks;
drop function if exists public.song_file_add_checked(uuid, text, text, integer, integer, text, integer, boolean, boolean, boolean, text, text, bigint, text),
  public.admin_song_check_decide(uuid, text, boolean, text), public.admin_song_checks(), public.song_checks_open(), public.song_file_doubt(uuid, uuid, text, text),
  public.radio_tracks_hold_guard(), public.songs_cover_guard(), public.songs_cover_file(), public.song_cover_upload(uuid, text, integer, boolean, bigint, text),
  public.song_cover_clear(uuid), public.admin_cover_remove(uuid, text), public.song_covers_purged(text[]), public.song_covers_old(uuid),
  public.confirm_suno_name(text), public.my_suno_names(), public.suno_name_loose(text), public.suno_name_key(text), public.suno_name_clean(text);
alter table public.radio_tracks drop column if exists held_reason;
drop index if exists public.songs_suno_song_id_idx;
drop table if exists public.song_file_checks, public.song_covers, public.suno_names;
commit;
