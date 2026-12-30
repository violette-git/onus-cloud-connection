-- Puts everything back as it was before 20261227180000_onus_public_api.sql. Every key, every count and every "no" to other
-- apps is gone after this, so ask people again if the API ever comes back.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('public_api', 'public_api_set', 'public_api_mine', 'api_lookup', 'api_radio_now', 'api_find_songs', 'api_find_artists', 'api_find_playlists', 'api_songs_json', 'api_artists_json',
      'api_playlists_json', 'api_closed_people', 'api_fold', 'api_time', 'api_micros', 'api_person_name', 'api_person_json', 'api_error', 'api_label', 'api_key_create', 'api_keys_mine', 'api_key_revoke',
      'admin_api_overview', 'admin_api_settings_set', 'admin_api_key_off', 'admin_api_key_on', 'admin_api_key_cap') loop
    execute format('drop function %s', r.sig);
  end loop;
end $$;
drop table if exists public.api_usage, public.api_keys, public.api_settings;
alter table public.artist_permissions drop column if exists public_api, drop column if exists public_api_at;
