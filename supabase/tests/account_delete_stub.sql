-- Minimal stand-ins for the Supabase pieces the account deletion migration touches (local test only).
-- Mirrors the live foreign keys: everything that points at auth.users or profiles cascades or sets null.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (
  id uuid primary key,
  instance_id uuid,
  aud text,
  role text,
  email text,
  raw_user_meta_data jsonb,
  created_at timestamptz,
  updated_at timestamptz
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text
);
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, handle, display_name) values (new.id, new.raw_user_meta_data->>'handle', new.raw_user_meta_data->>'handle');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  made_with text not null default 'suno',
  suno_url text
);
create table public.radio_tracks (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  r2_key text not null unique,
  car_r2_key text,
  car_byte_size integer,
  content_type text not null,
  byte_size integer not null,
  duration_ms integer not null,
  rights_confirmed_at timestamptz not null
);
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  primary key (follower_id, followee_id)
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null
);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid references public.songs(id) on delete cascade,
  body text not null
);
create table public.song_likes (
  song_id uuid not null references public.songs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (song_id, user_id)
);
create table public.reactions (
  target_type text not null,
  target_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  primary key (target_type, target_id, user_id, emoji)
);
create function public.reactions_cleanup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reactions where target_type = tg_argv[0] and target_id = old.id;
  return old;
end $$;
create trigger reactions_cleanup_song after delete on public.songs for each row execute function public.reactions_cleanup('song');
create trigger reactions_cleanup_comment after delete on public.comments for each row execute function public.reactions_cleanup('comment');
create table public.collab_rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  brief text not null
);
create table public.collab_takes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.collab_rooms(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  role text not null,
  r2_key text unique,
  content_type text,
  byte_size integer,
  duration_ms integer
);
create table public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','moderator','curator')),
  added_by uuid references auth.users(id) on delete set null
);
create table public.radio_admins (user_id uuid primary key references public.profiles(id) on delete cascade);
create table public.analytics_events (id bigserial primary key, user_id uuid references auth.users(id) on delete set null);
