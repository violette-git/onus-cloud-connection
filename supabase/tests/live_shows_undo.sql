-- Takes the live shows migration back out. Booked shows are lost.
drop function if exists public.live_air_set(text), public.live_song_list(text), public.live_pass(text, text), public.live_show_agree(text, text, text), public.live_show_get(text), public.live_show_list(), public.live_show_cancel(text), public.live_show_save(jsonb), public.live_show_json(public.live_shows), public.live_need_owner();
drop table if exists public.live_shows;
alter table public.radio_settings drop column if exists air_source;
