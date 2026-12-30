-- On top of bring_people_in_stub.sql and its migration: the other tables the listener extras read.
drop table public.comments;
create table public.comments (id uuid primary key default gen_random_uuid(), author_id uuid not null, song_id uuid, post_id uuid, parent_id uuid, body text, created_at timestamptz not null default now(), hidden_at timestamptz);
drop table public.posts;
create table public.posts (id uuid, author_id uuid, body text, created_at timestamptz not null default now(), hidden_at timestamptz);
create table public.song_likes (song_id uuid, user_id uuid, created_at timestamptz not null default now());
create table public.heat_votes (user_id uuid, song_id uuid, given_at timestamptz not null default now());
create table public.radio_channels (id text primary key, name text not null);
insert into public.radio_channels values ('onus', 'ONUS Radio'), ('heavy', 'Heavy'), ('rush', 'Rush');
create table public.radio_plays (id uuid primary key default gen_random_uuid(), kind text, track_id uuid, channel_id text, starts_at timestamptz, ends_at timestamptz);
create function public.radio_tz() returns text language sql immutable set search_path to '' as $$ select 'America/Chicago'::text $$;
create schema game_private; create table game_private.items (player uuid, guessed_at timestamptz);
