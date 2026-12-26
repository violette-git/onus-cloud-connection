-- ONUS Radio host voices: the owner's choice of voice for Vesper (host A) and Rook (host B).
-- The site reads radio_host_voice(); only an admin with the 'radio' capability changes it.
-- Voice ids are listed in src/radio/voices.ts. Additive: safe to run twice.
-- Undo: supabase/tests/host_voices_undo.sql

create table if not exists public.radio_host_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  second_host boolean not null default true,
  voice_a text not null default 'kokoro-bella' check (voice_a ~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$'),
  voice_b text not null default 'kokoro-michael' check (voice_b ~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$'),
  -- The voices before the last change: they stay on air until the new ones are recorded.
  prev_a text check (prev_a ~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$'),
  prev_b text check (prev_b ~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
comment on table public.radio_host_settings is 'One row: are the AI radio hosts on, and which voices they use (ids from src/radio/voices.ts).';
alter table public.radio_host_settings enable row level security;
revoke all on public.radio_host_settings from public, anon, authenticated;
insert into public.radio_host_settings (id) values (1) on conflict (id) do nothing;

create or replace function public.radio_host_voice() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('enabled', s.enabled, 'second_host', s.second_host, 'voice_a', s.voice_a, 'voice_b', s.voice_b,
                           'prev_a', s.prev_a, 'prev_b', s.prev_b, 'updated_at', s.updated_at)
  from public.radio_host_settings s where s.id = 1;
$$;
revoke all on function public.radio_host_voice() from public;
grant execute on function public.radio_host_voice() to anon, authenticated;

create or replace function public.admin_host_voice_set(p_enabled boolean, p_second_host boolean, p_voice_a text, p_voice_b text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_old public.radio_host_settings;
begin
  perform public.admin_need('radio');
  if p_enabled is null or p_second_host is null then raise exception 'Pick on or off'; end if;
  if p_voice_a is null or p_voice_b is null or p_voice_a !~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$' or p_voice_b !~ '^[a-z0-9]{2,20}-[a-z0-9]{1,30}$' then
    raise exception 'Pick a voice for each host';
  end if;
  select * into v_old from public.radio_host_settings where id = 1 for update;
  if not found then raise exception 'The host settings are missing'; end if;
  update public.radio_host_settings set
    enabled = p_enabled, second_host = p_second_host, voice_a = p_voice_a, voice_b = p_voice_b,
    prev_a = case when p_voice_a <> v_old.voice_a then v_old.voice_a else v_old.prev_a end,
    prev_b = case when p_voice_b <> v_old.voice_b then v_old.voice_b else v_old.prev_b end,
    updated_at = now(), updated_by = (select auth.uid())
  where id = 1;
  perform public.admin_log('hosts.set', 'radio', 'hosts', jsonb_build_object(
    'enabled', p_enabled, 'second_host', p_second_host, 'voice_a', p_voice_a, 'voice_b', p_voice_b,
    'was_a', v_old.voice_a, 'was_b', v_old.voice_b));
  return public.radio_host_voice();
end $$;
revoke all on function public.admin_host_voice_set(boolean, boolean, text, text) from public, anon;
grant execute on function public.admin_host_voice_set(boolean, boolean, text, text) to authenticated;

-- Lines are recorded one sentence at a time, so no sentence may name two songs: every pair would need its own recording.
update public.radio_host_lines set line = 'From {prev_handle} to {handle}. That was {prev_title}. And this is {title}.'
where id = 'outro_08' and line = 'From {prev_handle} to {handle}. That was {prev_title}, and this is {title}.';

update public.feature_flags set description = 'Off keeps the AI hosts quiet on the radio. Their voices are picked on the Radio page.' where key = 'hosts';
