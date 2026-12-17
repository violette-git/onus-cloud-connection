-- Minimal stand-ins for the live tables the profile extras migration touches (local test only).
-- Columns, RLS policies and the pinned song guard copy the live ONUS project (read Dec 17).
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;

create type public.request_status as enum ('open','in_progress','delivered','completed','cancelled');
create type public.relay_status as enum ('gathering','finished','revealed');
create type public.song_link_status as enum ('pending','confirmed','declined');
create type public.song_link_kind as enum ('remix','cover','prompt_fork','inspired_by','answered_request','from_collab');

create table public.profiles (
  id uuid primary key, handle text not null unique, display_name text not null default '', bio text not null default '',
  avatar_url text, genres text[] not null default '{}', open_to_requests boolean not null default false,
  open_to_collabs boolean not null default false, accent text not null default 'violet', pinned_song_id uuid,
  created_at timestamptz not null default now());
create table public.songs (id uuid primary key, owner_id uuid not null references public.profiles(id) on delete cascade,
  suno_url text not null default 'https://suno.com/song/x', suno_song_id text not null default 'x', title text not null,
  description text, genres text[] not null default '{}',
  created_at timestamptz not null default now());
alter table public.profiles add constraint profiles_pinned_song_id_fkey foreign key (pinned_song_id) references public.songs(id) on delete set null;
create table public.videos (id uuid primary key, owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null, youtube_id text not null default 'aqz-KE-bpKQ', created_at timestamptz not null default now());
create table public.song_requests (id uuid primary key, requester_id uuid not null references public.profiles(id),
  creator_id uuid references public.profiles(id), status public.request_status not null default 'open',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.relays (id uuid primary key, creator_id uuid not null references public.profiles(id),
  status public.relay_status not null default 'gathering', finisher_id uuid references public.profiles(id),
  created_at timestamptz not null default now(), finished_at timestamptz, revealed_at timestamptz);
create table public.relay_pieces (relay_id uuid not null references public.relays(id), position int not null,
  user_id uuid references public.profiles(id), primary key (relay_id, position));
create index relay_pieces_user_idx on public.relay_pieces(user_id);
create table public.song_links (id uuid primary key, child_song_id uuid not null references public.songs(id),
  parent_song_id uuid references public.songs(id), kind public.song_link_kind not null default 'remix',
  status public.song_link_status not null default 'pending', created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(), decided_at timestamptz);

create function public.profiles_pin_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.pinned_song_id is not null and not exists (select 1 from public.songs where id = new.pinned_song_id and owner_id = new.id) then
    raise exception 'The pinned song must be one of your own songs';
  end if;
  return new;
end $$;
create trigger profiles_pin_guard before insert or update of pinned_song_id on public.profiles for each row execute function public.profiles_pin_guard();

alter table public.profiles enable row level security;
alter table public.songs enable row level security;
alter table public.videos enable row level security;
alter table public.song_requests enable row level security;
alter table public.relays enable row level security;
alter table public.relay_pieces enable row level security;
alter table public.song_links enable row level security;
create policy "profiles readable" on public.profiles for select using (true);
create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "songs read" on public.songs for select using (true);
create policy "videos read" on public.videos for select using (true);
create policy "requests readable" on public.song_requests for select using (true);
create policy "relays read" on public.relays for select using (true);
create policy "relay_pieces read" on public.relay_pieces for select using (
  user_id = (select auth.uid()) or exists (select 1 from public.relays r where r.id = relay_id
    and (r.status = 'revealed' or (r.status = 'finished' and r.finisher_id = (select auth.uid())))));
create policy "song_links read" on public.song_links for select using (
  status = 'confirmed' or created_by = (select auth.uid())
  or exists (select 1 from public.songs s where s.id = parent_song_id and s.owner_id = (select auth.uid())));
