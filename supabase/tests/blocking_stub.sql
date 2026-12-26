-- Just enough of ONUS for scripts/blocking-db-test.sh: the tables the migration touches, with their live read rules.
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table public.blocks (blocker_id uuid not null, blocked_id uuid not null, created_at timestamptz default now(), primary key (blocker_id, blocked_id));
create table public.messages (id bigserial primary key, sender_id uuid not null, recipient_id uuid not null, body text, read_at timestamptz);
create table public.notifications (id bigserial primary key, user_id uuid not null, actor_id uuid, kind text);
do $$ declare r record; begin
  for r in select * from (values ('posts','author_id'),('comments','author_id'),('forum_topics','author_id'),('forum_replies','author_id'),
    ('collab_posts','author_id'),('collab_replies','author_id'),('song_requests','requester_id'),('request_pitches','creator_id')) t(tbl, who) loop
    execute format('create table public.%I (id bigserial primary key, %I uuid not null, body text)', r.tbl, r.who);
    execute format('create policy "read all" on public.%I for select using (true)', r.tbl);
    execute format('create policy "own insert" on public.%I for insert to authenticated with check (%I = (select auth.uid()))', r.tbl, r.who);
  end loop;
  for r in select tablename t from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.t);
  end loop;
end $$;
create policy "own" on public.blocks for all to authenticated using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));
create policy "parties" on public.messages for select to authenticated using ((select auth.uid()) in (sender_id, recipient_id));
create policy "send" on public.messages for insert to authenticated with check (sender_id = (select auth.uid()));
create policy "own read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "any insert" on public.notifications for insert to authenticated with check (true);
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
