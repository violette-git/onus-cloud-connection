-- Takes 20261228010000_onus_phone_alerts.sql out again. Phones that turned alerts on have to turn them on again later.
drop trigger if exists zz_push_call on public.notifications;
drop trigger if exists zz_push_call on public.messages;
do $$ begin if to_regclass('public.group_messages') is not null then drop trigger if exists zz_push_call on public.group_messages; end if; end $$;
drop function if exists public.push_call();
drop function if exists public.push_job(text, text, uuid);
drop schema if exists push_private cascade;
drop table if exists public.push_prefs;
drop function if exists public.push_device_save(text);
drop table if exists public.push_devices;
delete from public.feature_flags where key = 'phone_alerts';
