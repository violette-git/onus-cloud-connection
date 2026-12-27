-- Just enough of ONUS for scripts/new-send-songs-db-test.sh: the tables the migration touches, with their live rules.
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create extension if not exists citext;
create table public.profiles (id uuid primary key, handle citext not null unique check (handle ~ '^[a-zA-Z0-9_]{3,24}$'), display_name text not null default '', avatar_url text);
create table public.songs (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade, title text not null, hidden_at timestamptz);
create table public.posts (id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id) on delete cascade, body text not null, hidden_at timestamptz);
create table public.follows (follower_id uuid not null references public.profiles(id) on delete cascade, followee_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (follower_id, followee_id));
create table public.blocks (blocker_id uuid not null, blocked_id uuid not null, created_at timestamptz default now(), primary key (blocker_id, blocked_id));
create table public.messages (id uuid primary key default gen_random_uuid(), sender_id uuid not null references public.profiles(id) on delete cascade, recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null constraint messages_body_check check (char_length(body) >= 1 and char_length(body) <= 2000), created_at timestamptz not null default now(), read_at timestamptz, constraint messages_check check (sender_id <> recipient_id));
create table public.comments (id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id) on delete cascade, song_id uuid references public.songs(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade, parent_id uuid references public.comments(id) on delete cascade, body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(), hidden_at timestamptz, check ((song_id is null) <> (post_id is null)));
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, actor_id uuid references public.profiles(id) on delete cascade, kind text not null,
  song_id uuid references public.songs(id) on delete cascade, post_id uuid references public.posts(id) on delete cascade, read_at timestamptz, created_at timestamptz not null default now(),
  constraint notifications_kind_check check (kind = any ('{comment,follow,reply,song_like}'::text[])));
create function public.collab_blocked(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks b where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a)) $$;
create function public.messages_refuse_blocked() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.blocks b where b.blocker_id = new.sender_id and b.blocked_id = new.recipient_id) then raise exception 'You blocked this person. Unblock them to send a message.'; end if;
  if exists (select 1 from public.blocks b where b.blocker_id = new.recipient_id and b.blocked_id = new.sender_id) then raise exception 'This person isn''t taking messages from you.'; end if;
  return new;
end $$;
create trigger messages_refuse_blocked before insert on public.messages for each row execute function public.messages_refuse_blocked();
-- The alerts a comment makes today (trg_notify), for the two people who are not told twice.
create function public.trg_notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid; parent_author uuid;
begin
  if new.song_id is not null then select owner_id into target from public.songs where id = new.song_id; else select author_id into target from public.posts where id = new.post_id; end if;
  if target <> new.author_id then insert into public.notifications (user_id, actor_id, kind, song_id, post_id) values (target, new.author_id, 'comment', new.song_id, new.post_id); end if;
  select author_id into parent_author from public.comments where id = new.parent_id;
  if parent_author is not null and parent_author <> target and parent_author <> new.author_id then insert into public.notifications (user_id, actor_id, kind, song_id, post_id) values (parent_author, new.author_id, 'reply', new.song_id, new.post_id); end if;
  return null;
end $$;
create trigger notify_comment after insert on public.comments for each row execute function public.trg_notify();
do $$ declare r record; begin
  for r in select tablename t from pg_tables where schemaname = 'public' loop execute format('alter table public.%I enable row level security', r.t); end loop; end $$;
create policy "read" on public.profiles for select using (true);
create policy "read" on public.songs for select using (hidden_at is null);
create policy "read" on public.posts for select using (hidden_at is null);
create policy "read" on public.follows for select using (true);
create policy "own" on public.blocks for all to authenticated using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));
create policy "parties" on public.messages for select to authenticated using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));
create policy "send" on public.messages for insert to authenticated with check (sender_id = (select auth.uid()) and read_at is null);
create policy "read" on public.comments for select using (hidden_at is null);
create policy "add" on public.comments for insert to authenticated with check (author_id = (select auth.uid()));
create policy "drop" on public.comments for delete to authenticated using (author_id = (select auth.uid()));
create policy "own read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
grant all on all tables in schema public to anon, authenticated;
-- As on the live database: new tables and functions start open, so the migration has to close them itself.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

insert into public.profiles (id, handle, display_name)
  select ('00000000-0000-4000-8000-00000000000' || k)::uuid, h, d from (values ('a', 'ann', 'Ann Lee'), ('b', 'Bob_99', 'Bobby'), ('c', 'cat', ''), ('d', 'dan', 'Dan Annder'), ('e', 'eve', 'Eve'), ('f', 'fay', 'Fay')) x(k, h, d);
insert into public.songs (id, owner_id, title) values ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-00000000000a', 'One'), ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-00000000000c', 'Two');
insert into public.posts (id, author_id, body) values ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-00000000000c', 'A post');
-- ann and bob follow each other. ann follows cat. dan follows ann.
insert into public.follows (follower_id, followee_id) select ('00000000-0000-4000-8000-00000000000' || a)::uuid, ('00000000-0000-4000-8000-00000000000' || b)::uuid from (values ('a', 'b'), ('b', 'a'), ('a', 'c'), ('d', 'a')) x(a, b);
insert into public.messages (sender_id, recipient_id, body) values ('00000000-0000-4000-8000-00000000000e', '00000000-0000-4000-8000-00000000000a', 'hi from eve');
