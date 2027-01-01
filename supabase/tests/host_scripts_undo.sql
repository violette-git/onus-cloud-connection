-- Takes 20270101100000_onus_host_scripts.sql back out. Quick way, nothing removed: update public.radio_host_settings set scripts = false where id = 1;
drop trigger if exists radio_plays_a_script on public.radio_plays;
drop function if exists public.radio_plays_a_script();
drop function if exists public.radio_host_script(text, text, text, uuid, timestamptz, text);
create or replace function public.radio_remarks(p_song uuid default null)
returns jsonb language sql stable security definer set search_path to '' as $function$
  select coalesce(jsonb_agg(jsonb_build_object('song_id', x.id, 'line', to_jsonb(x.l), 'tag', to_jsonb(x.t))), '[]'::jsonb)
  from (select s.id, public.radio_remarks_for(s.id, 'line') l, public.radio_remarks_for(s.id, 'tag') t
        from (select distinct t.song_id from public.radio_tracks t where t.status = 'active' and t.on_radio and (p_song is null or t.song_id = p_song)) a
        join public.songs s on s.id = a.song_id where s.hidden_at is null) x
  where cardinality(x.l) + cardinality(x.t) > 0;
$function$;
drop index if exists public.radio_plays_script;
alter table public.radio_plays drop column if exists script_id;
alter table public.radio_host_settings drop column if exists scripts;
drop table if exists public.radio_host_scripts;
