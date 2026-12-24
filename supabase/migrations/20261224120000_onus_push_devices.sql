-- Push notifications: the phones that asked for them (the switch in the Android app's Settings).
--
-- token is the phone's Firebase installation id, the address supabase/functions/send-push sends to. A person can
-- see and remove their own phones and nobody else's. Phones are added only through push_device_save, which always
-- saves for the caller. The send-push function reads the table with the service role and removes phones that
-- Firebase calls unregistered.
--
-- Additive only: one new table, one new function. Safe to run twice.

create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique check (char_length(token) between 20 and 512 and token ~ '^[A-Za-z0-9_:-]+$'),
  platform text not null default 'android' check (platform in ('android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
alter table public.push_devices enable row level security;
create index if not exists push_devices_user_idx on public.push_devices (user_id, last_seen_at desc);
revoke all on public.push_devices from public, anon, authenticated;
grant select, delete on public.push_devices to authenticated;
grant select, delete on public.push_devices to service_role;
comment on table public.push_devices is
  'Phones that get push notifications. token is a Firebase installation id: private to its owner and the send-push function.';

drop policy if exists "push devices read own" on public.push_devices;
create policy "push devices read own" on public.push_devices for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "push devices remove own" on public.push_devices;
create policy "push devices remove own" on public.push_devices for delete to authenticated using (user_id = (select auth.uid()));

-- Saves the caller's phone, or marks it as seen. A phone keeps its id when someone else signs in on it, so the
-- id moves to the person using the phone now and the last person's pushes stop going there.
create or replace function public.push_device_save(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in to turn on push notifications.'; end if;
  insert into public.push_devices as d (user_id, token) values (v_uid, p_token)
  on conflict (token) do update set
    user_id = excluded.user_id,
    last_seen_at = now(),
    created_at = case when d.user_id = excluded.user_id then d.created_at else now() end;
  -- Ten phones each: the ones not seen for longest go first.
  delete from public.push_devices where id in (
    select x.id from public.push_devices x where x.user_id = v_uid order by x.last_seen_at desc, x.id offset 10);
end $$;
revoke all on function public.push_device_save(text) from public, anon;
grant execute on function public.push_device_save(text) to authenticated;
comment on function public.push_device_save(text) is
  'Saves the caller''s phone for push notifications (token = its Firebase installation id), or marks it as seen.';
