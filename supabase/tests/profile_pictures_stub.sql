-- Just enough of ONUS for scripts/new-profile-pictures-db-test.sh, shaped like the live tables.
create role anon; create role authenticated;
create schema auth; create schema extensions; create extension pgcrypto with schema extensions; create extension citext;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table auth.users (id uuid primary key);
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, handle citext unique not null,
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'), banner_url text check (banner_url is null or banner_url ~ '^https://'));
create table public.songs (id uuid primary key default gen_random_uuid(), owner_id uuid references public.profiles(id) on delete cascade);
create table public.radio_tracks (song_id uuid references public.songs(id) on delete cascade, uploader_id uuid, r2_key text, car_r2_key text);
create table public.collab_rooms (id uuid primary key default gen_random_uuid(), owner_id uuid references public.profiles(id) on delete cascade);
create table public.collab_takes (room_id uuid references public.collab_rooms(id) on delete cascade, author_id uuid, r2_key text);
create table public.radio_admins (user_id uuid);
create table public.admin_roles (user_id uuid, role text);
create table public.reports (target_type text, target_id uuid, reason text, status text not null default 'open', reviewed_by uuid, reviewed_at timestamptz, resolution text);
create table public.audit (action text, target text, detail jsonb);
create function public.admin_can(p text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admin_roles where user_id = auth.uid()) $$;
create function public.admin_need(p text) returns void language plpgsql as $$ begin if not public.admin_can(p) then raise exception 'Not for you'; end if; end $$;
create function public.admin_log(a text, b text, c text, d jsonb) returns void language sql security definer as $$ insert into public.audit values (a, c, d) $$;
create schema radio_private; create table radio_private.settings (key text primary key, value text);
insert into radio_private.settings values ('upload_secret', repeat('s', 40));
alter table public.profiles enable row level security;
create policy r on public.profiles for select using (true);
create policy u on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
grant select on all tables in schema public to anon, authenticated; grant update on public.profiles to authenticated;
insert into auth.users select ('00000000-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 4) n;
insert into public.profiles (id, handle) select id, 'artist' || right(id::text, 1) from auth.users;
insert into public.admin_roles values ('00000000-0000-4000-8000-000000000004', 'moderator');
