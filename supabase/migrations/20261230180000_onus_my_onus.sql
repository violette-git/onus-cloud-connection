-- What I use ONUS for (Dec 30 2026): each person can switch off the parts of ONUS they don't use.
--
-- my_onus keeps the keys they switched off (src/lib/myOnus.ts holds the list). Only they can read or change their row, and no
-- row means everything shows. It decides what their own menus show. It takes nothing away from anyone else, and no page or
-- post depends on it. It is not one of the owner's switches (feature_flags).
--
-- An invitation or a tip from a part they switched off is not sent to them: a collab that fits a saved search, an invite to
-- a crew (it still waits on the Crews page), and a happy accident marked on their song. Everything about something they are
-- already part of still arrives: answers, turns, claims, their own battles and parties.
-- Safe to run twice. Undo: supabase/tests/my_onus_undo.sql

create table if not exists public.my_onus (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  off text[] not null default '{}' check (cardinality(off) <= 60 and array_position(off, null) is null and length(array_to_string(off, ',')) <= 1200),
  updated_at timestamptz not null default now()
);
comment on table public.my_onus is 'The parts of ONUS a person switched off for themselves. Seen and changed by them only. No row means everything shows.';
alter table public.my_onus enable row level security;
revoke all on public.my_onus from public, anon, authenticated;
grant select, insert, update on public.my_onus to authenticated;
drop policy if exists "my onus read own" on public.my_onus;
create policy "my onus read own" on public.my_onus for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "my onus add own" on public.my_onus;
create policy "my onus add own" on public.my_onus for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "my onus change own" on public.my_onus;
create policy "my onus change own" on public.my_onus for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.notifications_skip_unused() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.my_onus m where m.user_id = new.user_id
      and case new.kind when 'collab_match' then 'collabs' when 'crew_ask' then 'crews' when 'accident_marked' then 'vault' end = any (m.off)) then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.notifications_skip_unused() from public, anon, authenticated;
create or replace trigger notifications_skip_unused before insert on public.notifications
  for each row when (new.kind in ('collab_match', 'crew_ask', 'accident_marked')) execute function public.notifications_skip_unused();
