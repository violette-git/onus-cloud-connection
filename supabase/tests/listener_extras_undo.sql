-- Takes 20261226230000_onus_listener_extras.sql back out. The moments on comments and every listening history go with it.
begin;
drop function if exists public.history_mine(integer), public.history_clear(), public.history_add(jsonb), public.history_set(boolean), public.my_days(), public.radio_missed(text, timestamptz, integer);
drop table if exists public.listening_days, public.listening_prefs;
alter table public.comments drop constraint if exists comments_at_ms_check, drop column if exists at_ms;
commit;
