-- Just enough of ONUS for the sign-in tests: profiles as on the live database, the live handle_new_user(),
-- one songs table, and a short delete_my_account() with the live checks on the handle.
create extension if not exists citext with schema public;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle citext not null unique check (handle ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '', avatar_url text, suno_handle text,
  genres text[] not null default '{}', skills text[] not null default '{}',
  open_to_requests boolean not null default true, open_to_collabs boolean not null default true,
  created_at timestamptz not null default now(), banner_url text, location text, links text[] not null default '{}',
  accent text not null default 'violet', pinned_song_id uuid, accent_custom text, suno_import_kept_at timestamptz,
  roles text[] not null default '{}', instruments text[] not null default '{}', influences text[] not null default '{}',
  available_now boolean not null default false, daw text, ai_tools text[] not null default '{}', maker_label text,
  voice_type text, voice_range text, last_active_at timestamptz
);
alter table public.profiles enable row level security;
create policy "profiles readable" on public.profiles for select using (true);
create policy "own profile update" on public.profiles for update using (id = (select auth.uid())) with check (id = (select auth.uid()));

create table public.songs (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles (id) on delete cascade, title text not null);
alter table public.songs enable row level security;
create policy "songs readable" on public.songs for select using (true);

create table public.signup_sources (user_id uuid primary key references auth.users (id) on delete cascade, found_via text not null, found_via_other text, created_at timestamptz not null default now());
alter table public.signup_sources enable row level security;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path to '' as $function$
declare h text; v_src text; v_other text;
begin
  h := coalesce(nullif(regexp_replace(new.raw_user_meta_data->>'handle','[^a-zA-Z0-9_]','','g'),''),
                'user_' || substr(replace(new.id::text,'-',''),1,8));
  if char_length(h) < 3 then h := h || '_' || substr(replace(new.id::text,'-',''),1,4); end if;
  h := substr(h,1,24);
  if exists (select 1 from public.profiles where lower(handle::text) = lower(h)) then
    h := substr(h,1,19) || '_' || substr(replace(new.id::text,'-',''),1,4);
  end if;
  insert into public.profiles (id, handle, display_name)
  values (new.id, h, coalesce(left(new.raw_user_meta_data->>'display_name',60), h));
  begin
    v_src := lower(btrim(coalesce(new.raw_user_meta_data->>'found_via', '')));
    if v_src in ('tiktok','instagram','x','reddit','discord','youtube','facebook','suno','friend','other') then
      if v_src = 'other' then
        v_other := nullif(left(btrim(regexp_replace(coalesce(new.raw_user_meta_data->>'found_via_other', ''), '\s+', ' ', 'g')), 60), '');
      end if;
      insert into public.signup_sources (user_id, found_via, found_via_other) values (new.id, v_src, v_other) on conflict (user_id) do nothing;
    end if;
  exception when others then null;
  end;
  return new;
end $function$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.delete_my_account(p_handle text) returns text[] language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid := auth.uid(); v_handle text; v_typed text := lower(btrim(coalesce(p_handle, '')));
begin
  if v_uid is null then raise exception 'Sign in to delete your account.'; end if;
  select p.handle into v_handle from public.profiles p where p.id = v_uid;
  if v_typed like '@%' then v_typed := substr(v_typed, 2); end if;
  if v_handle is null or v_typed <> lower(v_handle) then raise exception 'Type your handle exactly as it shows to confirm.'; end if;
  delete from auth.users u where u.id = v_uid;
  return '{}'::text[];
end $function$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
grant select on public.profiles, public.songs to anon, authenticated;
grant update on public.profiles to authenticated;
grant all on public.profiles, public.songs to service_role;
