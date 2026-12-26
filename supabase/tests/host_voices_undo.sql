-- Takes 20261226040000_onus_host_voices.sql back out. With it gone the site keeps the hosts quiet.
drop function if exists public.admin_host_voice_set(boolean, boolean, text, text);
drop function if exists public.radio_host_voice();
drop table if exists public.radio_host_settings;
update public.radio_host_lines set line = 'From {prev_handle} to {handle}. That was {prev_title}, and this is {title}.' where id = 'outro_08';
update public.feature_flags set description = 'Off skips host breaks on the radio even when the keys are set.' where key = 'hosts';
