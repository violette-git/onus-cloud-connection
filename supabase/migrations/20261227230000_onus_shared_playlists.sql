-- Playlists friends build together (Dec 27 2026).
--
-- The owner asks people who follow each other with them. They say yes or no (playlist_people). People who are in add songs
-- and take their own out again; the owner orders the list, takes any song out and can take a person off it. Anyone can
-- leave. Someone who said no or left can't be asked again for 30 days. A block takes the other person off at once.
-- playlist_songs.added_by says who added a song. Albums stay one artist's.
-- Additive, safe to run twice. Needs 20261227220000. Undo: supabase/tests/shared_playlists_undo.sql

alter table public.social_prefs add column if not exists together_from text not null default 'friends' check (together_from in ('friends', 'off'));

create table if not exists public.playlist_people (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'in', 'no')),
  since timestamptz not null default now(),
  primary key (playlist_id, user_id)
);
create index if not exists playlist_people_user on public.playlist_people (user_id, state);
comment on table public.playlist_people is 'Who builds a playlist with its owner. no = said no or left. Written only by the playlist_ functions.';
alter table public.playlist_people enable row level security;
revoke all on public.playlist_people from public, anon, authenticated;
grant select on public.playlist_people to anon, authenticated;
drop policy if exists "playlist people read" on public.playlist_people;
create policy "playlist people read" on public.playlist_people for select to anon, authenticated
  using (state = 'in' or user_id = (select auth.uid()) or exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = (select auth.uid())));
drop policy if exists "blocked hidden" on public.playlist_people;
create policy "blocked hidden" on public.playlist_people as restrictive for select to authenticated using (user_id <> all ((select public.my_blocks())::uuid[]));

-- ================================================================ songs from the people in
alter table public.playlist_songs add column if not exists added_by uuid references public.profiles(id) on delete set null;
create index if not exists playlist_songs_added_by on public.playlist_songs (added_by) where added_by is not null;

create or replace function public.playlist_songs_who() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.added_by is not null then new.added_by := old.added_by; end if;
    return new;
  end if;
  if auth.uid() is not null then new.added_by := auth.uid(); end if;
  if (select count(*) from public.playlist_songs x where x.playlist_id = new.playlist_id) >= 500 then raise exception 'A playlist has room for 500 songs'; end if;
  return new;
end $$;
revoke all on function public.playlist_songs_who() from public, anon, authenticated;
create or replace trigger playlist_songs_who before insert or update on public.playlist_songs
  for each row execute function public.playlist_songs_who();

create or replace function public.playlist_mine_too(p_playlist uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.playlist_people x where x.playlist_id = p_playlist and x.user_id = auth.uid() and x.state = 'in');
$$;
revoke all on function public.playlist_mine_too(uuid) from public, anon;
grant execute on function public.playlist_mine_too(uuid) to authenticated;
drop policy if exists "playlist_songs add with friends" on public.playlist_songs;
create policy "playlist_songs add with friends" on public.playlist_songs for insert to authenticated with check (public.playlist_mine_too(playlist_id));
drop policy if exists "playlist_songs take own out" on public.playlist_songs;
create policy "playlist_songs take own out" on public.playlist_songs for delete to authenticated using (added_by = (select auth.uid()) and public.playlist_mine_too(playlist_id));

-- ================================================================ alerts
alter table public.notifications add column if not exists playlist_id uuid references public.playlists(id) on delete cascade;
create index if not exists notifications_playlist_idx on public.notifications (playlist_id) where playlist_id is not null;
select public.notification_kinds_add('{playlist_ask,playlist_in,playlist_song}');

create or replace function public.playlist_tell(p_to uuid, p_from uuid, p_kind text, p_playlist uuid, p_song uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, actor_id, kind, playlist_id, song_id)
  select p_to, p_from, p_kind, p_playlist, p_song where p_to is distinct from p_from
    and not exists (select 1 from public.notifications n where n.user_id = p_to and n.actor_id = p_from and n.kind = p_kind and n.playlist_id = p_playlist
                    and (n.read_at is null or n.created_at > now() - interval '10 minutes'));
$$;
revoke all on function public.playlist_tell(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.playlist_songs_tell() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.added_by is not null then
    perform public.playlist_tell(p.owner_id, new.added_by, 'playlist_song', p.id, new.song_id) from public.playlists p where p.id = new.playlist_id and p.owner_id <> new.added_by;
  end if;
  return null;
end $$;
revoke all on function public.playlist_songs_tell() from public, anon, authenticated;
create or replace trigger playlist_songs_tell after insert on public.playlist_songs
  for each row execute function public.playlist_songs_tell();

-- ================================================================ asking, answering, leaving
create or replace function public.friends_both(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.follows a join public.follows b on b.follower_id = a.followee_id and b.followee_id = a.follower_id where a.follower_id = p_a and a.followee_id = p_b);
$$;
revoke all on function public.friends_both(uuid, uuid) from public, anon, authenticated;

create or replace function public.playlist_ask(p_playlist uuid, p_who uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_one uuid; v_why text; v_asked jsonb := '[]'; v_no jsonb := '[]'; v_kind text;
begin
  select p.kind into v_kind from public.playlists p where p.id = p_playlist and p.owner_id = v_uid for update;
  if not found then raise exception 'Only the person who made the playlist can ask people in'; end if;
  if v_kind = 'album' then raise exception 'An album holds your own songs. Ask people into a playlist'; end if;
  if coalesce(cardinality(p_who), 0) = 0 then raise exception 'Pick who to ask'; end if;
  if cardinality(p_who) > 20 then raise exception 'Pick 20 people at most'; end if;
  for v_one in select distinct x from unnest(p_who) x where x is not null and x <> v_uid loop
    v_why := case
      when public.collab_blocked(v_uid, v_one) or not exists (select 1 from public.profiles p where p.id = v_one) then 'This person can''t be asked.'
      when not public.friends_both(v_uid, v_one) then 'You can ask people who follow you back.'
      when exists (select 1 from public.social_prefs s where s.user_id = v_one and s.together_from = 'off') then 'This person isn''t joining playlists right now.'
      when exists (select 1 from public.playlist_people x where x.playlist_id = p_playlist and x.user_id = v_one and x.state <> 'no') then 'They have your invite already.'
      when exists (select 1 from public.playlist_people x where x.playlist_id = p_playlist and x.user_id = v_one and x.since > now() - interval '30 days') then 'They said no to this one. You can ask again in a month.'
      when (select count(*) from public.playlist_people x where x.playlist_id = p_playlist and x.state <> 'no') >= 20 then 'A playlist has room for 20 more people.' end;
    if v_why is not null then v_no := v_no || jsonb_build_object('id', v_one, 'why', v_why); continue; end if;
    insert into public.playlist_people (playlist_id, user_id) values (p_playlist, v_one)
      on conflict (playlist_id, user_id) do update set state = 'asked', since = now();
    perform public.playlist_tell(v_one, v_uid, 'playlist_ask', p_playlist);
    v_asked := v_asked || to_jsonb(v_one);
  end loop;
  return jsonb_build_object('asked', v_asked, 'refused', v_no);
end $$;
revoke all on function public.playlist_ask(uuid, uuid[]) from public, anon;
grant execute on function public.playlist_ask(uuid, uuid[]) to authenticated;

create or replace function public.playlist_answer(p_playlist uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_owner uuid;
begin
  update public.playlist_people x set state = case when p_yes then 'in' else 'no' end, since = now()
    where x.playlist_id = p_playlist and x.user_id = v_uid and x.state = 'asked';
  if not found then raise exception 'That invite is gone'; end if;
  update public.notifications n set read_at = now() where n.user_id = v_uid and n.kind = 'playlist_ask' and n.playlist_id = p_playlist and n.read_at is null;
  if not p_yes then return; end if;
  select p.owner_id into v_owner from public.playlists p where p.id = p_playlist;
  perform public.playlist_tell(v_owner, v_uid, 'playlist_in', p_playlist);
end $$;
revoke all on function public.playlist_answer(uuid, boolean) from public, anon;
grant execute on function public.playlist_answer(uuid, boolean) to authenticated;

-- Without p_who the caller leaves. With it, the owner takes that person off, or takes the invite back. Songs stay.
create or replace function public.playlist_leave(p_playlist uuid, p_who uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  if p_who is null or p_who = v_uid then
    update public.playlist_people x set state = 'no', since = now() where x.playlist_id = p_playlist and x.user_id = v_uid and x.state <> 'no';
    return;
  end if;
  if not exists (select 1 from public.playlists p where p.id = p_playlist and p.owner_id = v_uid) then raise exception 'Only the person who made the playlist can do that'; end if;
  delete from public.playlist_people x where x.playlist_id = p_playlist and x.user_id = p_who and x.state <> 'no';
  delete from public.notifications n where n.user_id = p_who and n.kind = 'playlist_ask' and n.playlist_id = p_playlist and n.read_at is null;
end $$;
revoke all on function public.playlist_leave(uuid, uuid) from public, anon;
grant execute on function public.playlist_leave(uuid, uuid) to authenticated;

create or replace function public.playlist_people_blocked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.playlist_people x using public.playlists p where p.id = x.playlist_id
    and ((p.owner_id = new.blocker_id and x.user_id = new.blocked_id) or (p.owner_id = new.blocked_id and x.user_id = new.blocker_id));
  return null;
end $$;
revoke all on function public.playlist_people_blocked() from public, anon, authenticated;
create or replace trigger playlist_people_blocked after insert on public.blocks
  for each row execute function public.playlist_people_blocked();

-- ================================================================ lists for the pages
-- The caller's own playlists and the ones they build with someone: state is mine, in or asked.
create or replace function public.my_playlists()
returns table (id uuid, owner_id uuid, title text, description text, created_at timestamptz, kind text, released_on date, cover_song_id uuid, state text, people integer, owner_handle text, owner_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.owner_id, p.title, p.description, p.created_at, p.kind, p.released_on, p.cover_song_id,
    case when p.owner_id = auth.uid() then 'mine' else x.state end,
    (select count(*)::int from public.playlist_people y where y.playlist_id = p.id and y.state = 'in'), o.handle::text, o.display_name
  from public.playlists p join public.profiles o on o.id = p.owner_id
  left join public.playlist_people x on x.playlist_id = p.id and x.user_id = auth.uid() and x.state <> 'no'
  where p.owner_id = auth.uid() or x.user_id is not null
  order by p.created_at desc limit 400;
$$;
revoke all on function public.my_playlists() from public, anon;
grant execute on function public.my_playlists() to authenticated;

-- People who follow each other with the caller, for asking them into a playlist: where each stands with it.
create or replace function public.playlist_friends(p_playlist uuid)
returns table (id uuid, handle text, display_name text, avatar_url text, state text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle::text, p.display_name, p.avatar_url, (select x.state from public.playlist_people x where x.playlist_id = p_playlist and x.user_id = p.id and (x.state <> 'no' or x.since > now() - interval '30 days'))
  from public.follows a join public.follows b on b.follower_id = a.followee_id and b.followee_id = a.follower_id join public.profiles p on p.id = a.followee_id
  where a.follower_id = auth.uid() and exists (select 1 from public.playlists l where l.id = p_playlist and l.owner_id = auth.uid())
    and not public.collab_blocked(auth.uid(), p.id) and not exists (select 1 from public.social_prefs s where s.user_id = p.id and s.together_from = 'off')
  order by lower(coalesce(nullif(p.display_name, ''), p.handle::text)), p.id limit 300;
$$;
revoke all on function public.playlist_friends(uuid) from public, anon;
grant execute on function public.playlist_friends(uuid) to authenticated;

-- ================================================================ the car: shared playlists work there too, with the app people have
create or replace function public.car_playlists() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'playable_count', (
      select count(distinct ps.song_id) from public.playlist_songs ps
      join public.radio_tracks t on t.song_id = ps.song_id and t.status = 'active'
      where ps.playlist_id = p.id)) order by p.created_at desc), '[]'::jsonb)
  from public.playlists p
  where p.owner_id = (select auth.uid()) or public.playlist_mine_too(p.id);
$$;
create or replace function public.car_playlist_add(p_playlist uuid, p_song uuid) returns boolean
language plpgsql set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_pos int;
begin
  if v_uid is null then raise exception 'Sign in to add songs to a playlist'; end if;
  if p_playlist is null or not (exists (select 1 from public.playlists where id = p_playlist and owner_id = v_uid) or public.playlist_mine_too(p_playlist)) then
    raise exception 'That playlist is not yours';
  end if;
  if p_song is null or not exists (select 1 from public.songs where id = p_song) then
    raise exception 'That song is not on ONUS';
  end if;
  if exists (select 1 from public.playlist_songs where playlist_id = p_playlist and song_id = p_song) then
    return false;
  end if;
  select coalesce(max(position), -1) + 1 into v_pos from public.playlist_songs where playlist_id = p_playlist;
  insert into public.playlist_songs (playlist_id, song_id, position)
  values (p_playlist, p_song, v_pos)
  on conflict do nothing;
  return true;
end $$;

-- ================================================================ reports
create or replace function public.report_kinds_add(p_kinds text[]) returns void
language plpgsql set search_path = '' as $$
declare v_def text; v_vals text[];
begin
  select pg_catalog.pg_get_constraintdef(c.oid) into v_def from pg_catalog.pg_constraint c where c.conrelid = 'public.reports'::regclass and c.conname = 'reports_target_type_check';
  v_vals := string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',');
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read reports_target_type_check'; end if;
  if v_vals @> p_kinds then return; end if;
  alter table public.reports drop constraint reports_target_type_check;
  execute format('alter table public.reports add constraint reports_target_type_check check (target_type = any (%L::text[]))', (select array_agg(distinct w order by w) from unnest(v_vals || p_kinds) w));
end $$;
revoke all on function public.report_kinds_add(text[]) from public, anon, authenticated;
select public.report_kinds_add('{playlist}');
