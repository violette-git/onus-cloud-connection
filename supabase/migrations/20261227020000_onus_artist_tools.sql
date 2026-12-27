-- Tools for artists (Dec 27 2026): albums, a press kit, two versions side by side, and an artist's own numbers.
-- 1. playlists.kind 'album': an ordered set of the artist's own songs, with a release day and one song's cover.
-- 2. press_kits: a page an artist turns on, for people who write about or book them.
-- 3. version_tests / version_votes: two songs of one artist, heard without names, and which one people pick.
-- 4. my_stats(): an artist's own songs in numbers. Listening counts from 1 to 4 come back as "few", never as the number.
-- Additive, safe to run twice. Undo: supabase/tests/artist_tools_undo.sql

-- ================================================================ 1. albums
alter table public.playlists add column if not exists kind text not null default 'playlist';
alter table public.playlists add column if not exists released_on date;
alter table public.playlists add column if not exists cover_song_id uuid references public.songs(id) on delete set null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.playlists'::regclass and conname = 'playlists_kind_check') then
    alter table public.playlists add constraint playlists_kind_check check (kind in ('playlist', 'album'));
  end if;
end $$;
create index if not exists playlists_albums on public.playlists (owner_id, released_on desc) where kind = 'album';

create or replace function public.album_songs_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.playlists p join public.songs s on s.id = new.song_id
             where p.id = new.playlist_id and p.kind = 'album' and s.owner_id <> p.owner_id) then
    raise exception 'An album holds your own songs. Put this one in a playlist';
  end if;
  return new;
end $$;
revoke all on function public.album_songs_guard() from public, anon, authenticated;
create or replace trigger playlist_songs_album before insert or update of song_id, playlist_id on public.playlist_songs
  for each row execute function public.album_songs_guard();

create or replace function public.album_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'album' then
    if exists (select 1 from public.playlist_songs x join public.songs s on s.id = x.song_id where x.playlist_id = new.id and s.owner_id <> new.owner_id) then
      raise exception 'An album holds your own songs. Take the others out first';
    end if;
    if new.cover_song_id is not null and not exists (select 1 from public.songs s where s.id = new.cover_song_id and s.owner_id = new.owner_id) then
      raise exception 'Pick the cover from one of your own songs';
    end if;
  else
    new.released_on := null;
    new.cover_song_id := null;
  end if;
  return new;
end $$;
revoke all on function public.album_guard() from public, anon, authenticated;
create or replace trigger playlists_album before insert or update on public.playlists for each row execute function public.album_guard();

-- ================================================================ 2. press kit
create table if not exists public.press_kits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  live boolean not null default false,
  one_line text check (one_line is null or char_length(one_line) between 1 and 140),
  about text check (about is null or char_length(about) between 1 and 2000),
  contact text check (contact is null or char_length(contact) between 3 and 200),
  song_ids uuid[] not null default '{}' check (cardinality(song_ids) <= 5),
  updated_at timestamptz not null default now()
);
comment on table public.press_kits is 'An artist''s page for press and bookings. Read through press_kit(), written through press_kit_save(). Off until the artist turns it on.';
alter table public.press_kits enable row level security;
revoke all on public.press_kits from public, anon, authenticated;
-- No policies on purpose: a kit that is off is nobody's business but its artist's.

create or replace function public.press_kit(p_handle text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_p public.profiles%rowtype; v_k public.press_kits%rowtype; v_mine boolean; v_aired int;
begin
  select * into v_p from public.profiles p where p.handle::text = lower(p_handle) or p.handle::text = p_handle limit 1;
  if v_p.id is null then return null; end if;
  v_mine := v_p.id = auth.uid();
  select * into v_k from public.press_kits k where k.user_id = v_p.id;
  if not coalesce(v_k.live, false) and not coalesce(v_mine, false) then return null; end if;
  if auth.uid() is not null and not coalesce(v_mine, false) and public.collab_blocked(auth.uid(), v_p.id) then return null; end if;
  select count(*)::int into v_aired from public.radio_plays r join public.radio_tracks t on t.id = r.track_id join public.songs s on s.id = t.song_id
    where s.owner_id = v_p.id and r.starts_at <= now();
  return jsonb_build_object(
    'mine', coalesce(v_mine, false), 'live', coalesce(v_k.live, false),
    'one_line', v_k.one_line, 'about', v_k.about, 'contact', v_k.contact, 'updated_at', v_k.updated_at,
    'profile', jsonb_build_object('id', v_p.id, 'handle', v_p.handle::text, 'display_name', v_p.display_name, 'bio', v_p.bio, 'avatar_url', v_p.avatar_url,
      'banner_url', v_p.banner_url, 'genres', to_jsonb(v_p.genres), 'links', to_jsonb(v_p.links), 'location', v_p.location, 'created_at', v_p.created_at),
    'songs_total', (select count(*)::int from public.songs s where s.owner_id = v_p.id and s.hidden_at is null),
    -- Small numbers say nothing on a press page, so they stay out.
    'aired', case when v_aired >= 10 then v_aired end,
    'founding', (select f.number from public.founding_artists f where f.profile_id = v_p.id),
    'awards', coalesce((select jsonb_agg(jsonb_build_object('label', b.label, 'title', b.challenge_title) order by b.awarded_at desc)
      from public.profile_badges b where b.profile_id = v_p.id and b.kind = 'challenge_winner'), '[]'::jsonb),
    -- The songs the artist picked, in that order; else the newest five.
    'songs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'cover_url', s.cover_url, 'genres', to_jsonb(s.genres), 'made_with', s.made_with,
          'model_version', s.model_version, 'ai_level', s.ai_level, 'suno_url', s.suno_url, 'suno_song_id', s.suno_song_id, 'source_url', s.source_url, 'owner_id', s.owner_id) order by s.n)
      from (select x.*, coalesce(array_position(v_k.song_ids, x.id)::bigint, row_number() over (order by x.created_at desc)) n from public.songs x
            where x.owner_id = v_p.id and x.hidden_at is null and (coalesce(cardinality(v_k.song_ids), 0) = 0 or x.id = any (v_k.song_ids)) order by n limit 5) s), '[]'::jsonb),
    'picked', to_jsonb(coalesce(v_k.song_ids, '{}'::uuid[])));
end $$;
revoke all on function public.press_kit(text) from public;
grant execute on function public.press_kit(text) to anon, authenticated;

create or replace function public.press_kit_save(p_live boolean, p_one_line text, p_about text, p_contact text, p_songs uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_songs uuid[];
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if cardinality(coalesce(p_songs, '{}')) > 5 then raise exception 'Pick up to five songs'; end if;
  select coalesce(array_agg(u.id order by u.n), '{}') into v_songs from unnest(coalesce(p_songs, '{}')) with ordinality as u(id, n)
    join public.songs s on s.id = u.id and s.owner_id = v_uid;
  insert into public.press_kits (user_id, live, one_line, about, contact, song_ids, updated_at)
  values (v_uid, coalesce(p_live, false), nullif(btrim(p_one_line), ''), nullif(btrim(p_about), ''), nullif(btrim(p_contact), ''), v_songs, now())
  on conflict (user_id) do update set live = excluded.live, one_line = excluded.one_line, about = excluded.about, contact = excluded.contact,
    song_ids = excluded.song_ids, updated_at = now();
end $$;
revoke all on function public.press_kit_save(boolean, text, text, text, uuid[]) from public, anon;
grant execute on function public.press_kit_save(boolean, text, text, text, uuid[]) to authenticated;

-- ================================================================ 3. two versions
create table if not exists public.version_tests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  song_a uuid not null references public.songs(id) on delete cascade,
  song_b uuid not null references public.songs(id) on delete cascade,
  created_at timestamptz not null default now(),
  closes_at timestamptz not null default now() + interval '14 days',
  closed_at timestamptz,
  constraint version_tests_two check (song_a <> song_b)
);
create index if not exists version_tests_owner on public.version_tests (owner_id, created_at desc);
create index if not exists version_tests_open on public.version_tests (closes_at) where closed_at is null;
create table if not exists public.version_votes (
  test_id uuid not null references public.version_tests(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  pick text not null check (pick in ('a', 'b')),
  why text[] not null default '{}' check (why <@ array['voice', 'beat', 'melody', 'words', 'energy', 'mix', 'ending'] and cardinality(why) <= 3),
  created_at timestamptz not null default now(),
  primary key (test_id, voter_id)
);
create index if not exists version_votes_voter on public.version_votes (voter_id, created_at desc);
alter table public.version_tests enable row level security;
alter table public.version_votes enable row level security;
revoke all on public.version_tests, public.version_votes from public, anon, authenticated;
-- No policies on purpose: which song is which stays hidden until someone has picked. Everything goes through the functions below.

-- The file of a song that may play here, newest first.
create or replace function public.version_file(p_song uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('key', coalesce(t.car_r2_key, t.r2_key), 'duration_ms', t.duration_ms) from public.radio_tracks t join public.songs s on s.id = t.song_id
  where t.song_id = p_song and t.status = 'active' and public.radio_track_cleared(t) and s.hidden_at is null order by t.created_at desc limit 1;
$$;
revoke all on function public.version_file(uuid) from public, anon, authenticated;

-- Each listener has their own first side, always the same one, so the order never leans the result.
create or replace function public.version_flip(p_test uuid, p_user uuid) returns boolean
language sql immutable set search_path = '' as $$ select ascii(substr(md5(p_test::text || coalesce(p_user::text, 'guest')), 1, 1)) % 2 = 0 $$;
revoke all on function public.version_flip(uuid, uuid) from public, anon, authenticated;

create or replace function public.version_open(p_test public.version_tests) returns boolean
language sql stable set search_path = '' as $$ select p_test.closed_at is null and p_test.closes_at > now() $$;
revoke all on function public.version_open(public.version_tests) from public, anon, authenticated;

create or replace function public.version_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); t public.version_tests%rowtype; v_fa jsonb; v_fb jsonb; v_mine boolean; v_pick text; v_flip boolean; v_seen boolean; v_a int; v_b int;
begin
  select * into t from public.version_tests x where x.id = p_id;
  if t.id is null then return null; end if;
  v_mine := coalesce(t.owner_id = v_uid, false);
  if v_uid is not null and not v_mine and public.collab_blocked(v_uid, t.owner_id) then return null; end if;
  v_fa := public.version_file(t.song_a); v_fb := public.version_file(t.song_b);
  if (v_fa is null or v_fb is null) and not v_mine then return null; end if;
  select v.pick into v_pick from public.version_votes v where v.test_id = t.id and v.voter_id = v_uid;
  v_flip := not v_mine and public.version_flip(t.id, v_uid);
  v_seen := v_mine or v_pick is not null or not public.version_open(t);
  select count(*) filter (where v.pick = 'a'), count(*) filter (where v.pick = 'b') into v_a, v_b from public.version_votes v where v.test_id = t.id;
  return jsonb_build_object(
    'id', t.id, 'mine', v_mine, 'open', public.version_open(t), 'closes_at', t.closes_at,
    'artist', (select jsonb_build_object('handle', p.handle::text, 'display_name', p.display_name) from public.profiles p where p.id = t.owner_id),
    -- Sides in the order this person hears them. Until they pick, a side is a file and nothing else.
    'sides', jsonb_build_array(
      jsonb_build_object('side', case when v_flip then 'b' else 'a' end, 'file', case when v_flip then v_fb else v_fa end, 'song', case when v_seen then public.swap_song_json(case when v_flip then t.song_b else t.song_a end) end),
      jsonb_build_object('side', case when v_flip then 'a' else 'b' end, 'file', case when v_flip then v_fa else v_fb end, 'song', case when v_seen then public.swap_song_json(case when v_flip then t.song_a else t.song_b end) end)),
    'pick', v_pick,
    'votes', case when v_mine then v_a + v_b end,
    -- Listeners see a share once five people have picked. The artist sees every pick.
    'result', case when v_mine or (v_seen and v_a + v_b >= 5) then jsonb_build_object('a', v_a, 'b', v_b) end,
    'why', case when v_mine then coalesce((select jsonb_object_agg(q.k, q.n) from (select v.pick || ':' || w as k, count(*)::int n from public.version_votes v, unnest(v.why) w where v.test_id = t.id group by 1) q), '{}'::jsonb) end);
end $$;

create or replace function public.version_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  return jsonb_build_object(
    'open', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'handle', t.handle, 'display_name', t.display_name, 'closes_at', t.closes_at, 'picked', t.picked) order by t.picked, t.created_at desc) from (
        select x.id, x.closes_at, x.created_at, p.handle::text handle, p.display_name,
          exists (select 1 from public.version_votes v where v.test_id = x.id and v.voter_id = v_uid) picked
        from public.version_tests x join public.profiles p on p.id = x.owner_id
        where public.version_open(x) and x.owner_id is distinct from v_uid and (v_uid is null or not public.collab_blocked(v_uid, x.owner_id))
          and public.version_file(x.song_a) is not null and public.version_file(x.song_b) is not null
        order by x.created_at desc limit 40) t), '[]'::jsonb),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'open', public.version_open(x), 'closes_at', x.closes_at, 'a', a.title, 'b', b.title,
        'votes', (select count(*)::int from public.version_votes v where v.test_id = x.id)) order by x.created_at desc)
        from public.version_tests x join public.songs a on a.id = x.song_a join public.songs b on b.id = x.song_b where x.owner_id = v_uid), '[]'::jsonb),
    -- Songs of yours with a file that may play.
    'can', case when v_uid is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title) order by s.created_at desc)
        from public.songs s where s.owner_id = v_uid and s.hidden_at is null and public.version_file(s.id) is not null), '[]'::jsonb) end);
end $$;

create or replace function public.version_start(p_a uuid, p_b uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_a is null or p_b is null or p_a = p_b then raise exception 'Pick two different songs'; end if;
  if (select count(*) from public.songs s where s.id in (p_a, p_b) and s.owner_id = v_uid and s.hidden_at is null) <> 2 then raise exception 'Both versions have to be your own songs'; end if;
  if public.version_file(p_a) is null or public.version_file(p_b) is null then raise exception 'Both versions need an audio file on ONUS that may be streamed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:version_start:' || v_uid::text, 0));
  if (select count(*) from public.version_tests x where x.owner_id = v_uid and public.version_open(x)) >= 3 then raise exception 'You have three running. Close one first'; end if;
  insert into public.version_tests (owner_id, song_a, song_b) values (v_uid, p_a, p_b) returning id into v_id;
  return v_id;
end $$;

create or replace function public.version_vote(p_id uuid, p_pick text, p_why text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); t public.version_tests%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into t from public.version_tests x where x.id = p_id;
  if t.id is null or public.collab_blocked(v_uid, t.owner_id) then raise exception 'This test is gone'; end if;
  if t.owner_id = v_uid then raise exception 'This one is yours'; end if;
  if not public.version_open(t) then raise exception 'This test is over'; end if;
  if p_pick is null or p_pick not in ('a', 'b') then raise exception 'Pick a version'; end if;
  -- One pick each, for good: nobody changes it after seeing the names.
  insert into public.version_votes (test_id, voter_id, pick, why) values (p_id, v_uid, p_pick, coalesce(p_why, '{}')) on conflict do nothing;
  return public.version_get(p_id);
end $$;

create or replace function public.version_close(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.version_tests set closed_at = now() where id = p_id and owner_id = auth.uid() and closed_at is null;
  if not found then raise exception 'This test is not running'; end if;
  return public.version_get(p_id);
end $$;
do $$
declare f text;
begin
  foreach f in array array['version_start(uuid, uuid)', 'version_vote(uuid, text, text[])', 'version_close(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke all on function public.version_get(uuid) from public;
revoke all on function public.version_list() from public;
grant execute on function public.version_get(uuid), public.version_list() to anon, authenticated;

-- ================================================================ 4. an artist's own numbers
-- 1 to 4 listens could point at one person, so they are only ever "few" (-1).
create or replace function public.few(p bigint) returns int
language sql immutable set search_path = '' as $$ select case when coalesce(p, 0) between 1 and 4 then -1 else coalesce(p, 0)::int end $$;
revoke all on function public.few(bigint) from public, anon, authenticated;

create or replace function public.my_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_days int := case when p_days in (7, 30, 90) then p_days else 30 end; v_from timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  v_from := date_trunc('day', now()) - make_interval(days => v_days - 1);
  return (
    with mine as (select s.id, s.title, s.cover_url, s.created_at from public.songs s where s.owner_id = v_uid and s.hidden_at is null),
    ev as (select e.song_id, e.kind, e.at, coalesce(e.props->>'player', '') player from public.analytics_events e join mine m on m.id = e.song_id
           where e.at >= v_from and e.kind in ('song_play', 'radio_listen')),
    air as (select t.song_id, r.starts_at from public.radio_plays r join public.radio_tracks t on t.id = r.track_id join mine m on m.id = t.song_id where r.starts_at >= v_from and r.starts_at <= now()),
    likes as (select l.song_id from public.song_likes l join mine m on m.id = l.song_id where l.created_at >= v_from),
    talk as (select c.song_id from public.comments c join mine m on m.id = c.song_id where c.created_at >= v_from and c.author_id <> v_uid and c.hidden_at is null),
    kept as (select x.song_id from public.playlist_songs x join mine m on m.id = x.song_id join public.playlists p on p.id = x.playlist_id and p.owner_id <> v_uid where x.added_at >= v_from)
    select jsonb_build_object(
      'days', v_days, 'from', v_from,
      'plays', public.few((select count(*) from ev where kind = 'song_play')),
      'radio', public.few((select count(*) from ev where kind = 'radio_listen')),
      'aired', (select count(*)::int from air),
      'likes', (select count(*)::int from likes), 'comments', (select count(*)::int from talk), 'kept', (select count(*)::int from kept),
      'followers', (select count(*)::int from public.follows f where f.followee_id = v_uid and f.created_at >= v_from),
      'where', (select jsonb_build_object('onus', public.few(count(*) filter (where player not in ('embed', 'suno'))), 'sites', public.few(count(*) filter (where player = 'embed')), 'other', public.few(count(*) filter (where player = 'suno'))) from ev where kind = 'song_play'),
      'by_day', (select jsonb_agg(jsonb_build_object('d', d::date, 'n', public.few((select count(*) from ev where ev.at >= d and ev.at < d + interval '1 day'))) order by d) from generate_series(v_from, now(), interval '1 day') d),
      'songs', coalesce((select jsonb_agg(to_jsonb(q) - 'n' order by q.n desc, q.title) from (
          select m.id, m.title, m.cover_url, (select count(*) from ev where ev.song_id = m.id) n,
            public.few((select count(*) from ev where ev.song_id = m.id and ev.kind = 'song_play')) plays, public.few((select count(*) from ev where ev.song_id = m.id and ev.kind = 'radio_listen')) radio,
            (select count(*)::int from air where air.song_id = m.id) aired, (select count(*)::int from likes where likes.song_id = m.id) likes,
            (select count(*)::int from talk where talk.song_id = m.id) comments, (select count(*)::int from kept where kept.song_id = m.id) kept
          from mine m) q where q.n > 0 or q.aired > 0 or q.likes > 0 or q.comments > 0 or q.kept > 0), '[]'::jsonb),
      'songs_total', (select count(*)::int from mine)));
end $$;
revoke all on function public.my_stats(int) from public, anon;
grant execute on function public.my_stats(int) to authenticated;
