-- ONUS: finding collaborators (roadmap round 1: schema only).
-- Additive only. Apply after 20261221060000_onus_multitool_core.sql (does not depend on it).
--
--   collab_posts (new columns)  roles_wanted, remote_ok, city, scope, credit, tools, song_id ("looking for" posts)
--   profiles (new columns)      roles, instruments, influences, available_now, daw, ai_tools, maker_label,
--                               voice_type, voice_range, last_active_at
--   touch_last_active()         signed in, stamps profiles.last_active_at at most once an hour
--   artist_search(...)          security invoker, anon and signed in: profile cards for /find
--   blocks                      who blocked whom (owner only); used by alerts and asks
--   saved_searches              up to 10 per person; alerts on new matching collab posts (notification kind collab_match)
--   collab_broadcast(p_post)    "Ask all matches": one message each to up to 20 available matches, once per post,
--                               3 posts a day; collab_broadcast_preview(p_post) counts them first
--   collab_broadcasts           record of each ask (sender reads own)
--   collab_rooms, collab_takes  open project rooms; takes are an https link or an uploaded file under collab/
--   collab_take_add_file(...)   called by the worker route POST /collab/take with an HMAC ticket (planned)
--   collab_take_decide(...)     room owner accepts or archives a take; accepted takes get song_credits
--   song_credits                credits per song (no payouts, ever)
--   notifications.room_id       new nullable column; kinds collab_match, take_added, take_accepted

-- =====================================================================
-- Fixed lists (keep in step with src/lib/features/collabFinding.ts)
-- =====================================================================
create or replace function public.collab_roles_all() returns text[]
language sql immutable set search_path = '' as $$
  select array['vocalist','lyricist','producer','mixer','mastering','player','band_member',
               'cover_artist','video_maker','human_singer_for_ai_track']::text[]
$$;

create or replace function public.collab_tools_all() returns text[]
language sql immutable set search_path = '' as $$
  select array['suno','treblo','flow_music','eleven_music','udio','other']::text[]
$$;

-- A short list of short words: at most p_max items, each 1 to p_len characters after trimming, no blanks.
create or replace function public.collab_list_ok(p_list text[], p_max int, p_len int) returns boolean
language sql immutable set search_path = '' as $$
  select p_list is not null
     and cardinality(p_list) <= p_max
     and not exists (select 1 from unnest(p_list) x where x is null or char_length(btrim(x)) not between 1 and p_len)
$$;

-- =====================================================================
-- Blocks (none existed). Owner only. Alerts and asks never reach someone who blocked the sender.
-- =====================================================================
create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
drop policy if exists "blocks read own" on public.blocks;
create policy "blocks read own" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists "blocks add own" on public.blocks;
create policy "blocks add own" on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
drop policy if exists "blocks remove own" on public.blocks;
create policy "blocks remove own" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- Either person blocked the other.
create or replace function public.collab_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks b
                 where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a))
$$;
revoke all on function public.collab_blocked(uuid, uuid) from public, anon, authenticated;

-- =====================================================================
-- 1. "Looking for" posts: new columns on collab_posts (looking_for keeps working as before)
-- =====================================================================
alter table public.collab_posts
  add column if not exists roles_wanted text[] not null default '{}',
  add column if not exists remote_ok boolean not null default true,
  add column if not exists city text,
  add column if not exists scope text,
  add column if not exists credit text,
  add column if not exists tools text[] not null default '{}',
  add column if not exists song_id uuid references public.songs(id) on delete set null;

alter table public.collab_posts
  add constraint collab_posts_roles_wanted_ok check (cardinality(roles_wanted) <= 6 and roles_wanted <@ public.collab_roles_all()),
  add constraint collab_posts_city_ok check (city is null or char_length(btrim(city)) between 1 and 60),
  add constraint collab_posts_scope_ok check (scope is null or scope in ('one_song','ep','ongoing_band')),
  -- No cash option, ever.
  add constraint collab_posts_credit_ok check (credit is null or credit in ('credit_only','skill_swap','co_write_split')),
  add constraint collab_posts_tools_ok check (cardinality(tools) <= 6 and tools <@ public.collab_tools_all());

create index if not exists collab_posts_roles_wanted_idx on public.collab_posts using gin (roles_wanted);
create index if not exists collab_posts_genres_idx on public.collab_posts using gin (genres);
create index if not exists collab_posts_tools_idx on public.collab_posts using gin (tools);
create index if not exists collab_posts_song_idx on public.collab_posts (song_id) where song_id is not null;

-- A linked song must be one of the author's (or room owner's) own songs.
create or replace function public.collab_own_song_guard() returns trigger
language plpgsql set search_path = '' as $$
declare v_owner uuid;
begin
  if new.song_id is null then return new; end if;
  if tg_table_name = 'collab_posts' then v_owner := new.author_id; else v_owner := new.owner_id; end if;
  if not exists (select 1 from public.songs s where s.id = new.song_id and s.owner_id = v_owner) then
    raise exception 'Link one of your own ONUS songs';
  end if;
  return new;
end $$;

drop trigger if exists collab_posts_own_song on public.collab_posts;
create trigger collab_posts_own_song before insert or update of song_id on public.collab_posts
  for each row execute function public.collab_own_song_guard();

-- =====================================================================
-- 2. Richer profiles
-- =====================================================================
alter table public.profiles
  add column if not exists roles text[] not null default '{}',
  add column if not exists instruments text[] not null default '{}',
  add column if not exists influences text[] not null default '{}',
  add column if not exists available_now boolean not null default false,
  add column if not exists daw text,
  add column if not exists ai_tools text[] not null default '{}',
  add column if not exists maker_label text,
  add column if not exists voice_type text,
  add column if not exists voice_range text,
  add column if not exists last_active_at timestamptz;

alter table public.profiles
  add constraint profiles_roles_ok check (cardinality(roles) <= 6 and roles <@ public.collab_roles_all()),
  add constraint profiles_instruments_ok check (public.collab_list_ok(instruments, 10, 30)),
  add constraint profiles_influences_ok check (public.collab_list_ok(influences, 10, 40)),
  add constraint profiles_daw_ok check (daw is null or char_length(btrim(daw)) between 1 and 40),
  add constraint profiles_ai_tools_ok check (cardinality(ai_tools) <= 6 and ai_tools <@ public.collab_tools_all()),
  add constraint profiles_maker_label_ok check (maker_label is null or maker_label in ('human','ai','hybrid')),
  add constraint profiles_voice_type_ok check (voice_type is null or char_length(btrim(voice_type)) between 1 and 30),
  add constraint profiles_voice_range_ok check (voice_range is null or char_length(btrim(voice_range)) between 1 and 30);

create index if not exists profiles_roles_idx on public.profiles using gin (roles);
create index if not exists profiles_ai_tools_idx on public.profiles using gin (ai_tools);
create index if not exists profiles_genres_idx on public.profiles using gin (genres);
create index if not exists profiles_last_active_idx on public.profiles (last_active_at desc nulls last);
create index if not exists profiles_available_idx on public.profiles (last_active_at desc nulls last) where available_now;

-- The app calls this at most once an hour; the database also skips writes within the hour.
create or replace function public.touch_last_active() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_at timestamptz;
begin
  if v_uid is null then return null; end if;
  update public.profiles set last_active_at = now()
  where id = v_uid and (last_active_at is null or last_active_at < now() - interval '1 hour')
  returning last_active_at into v_at;
  if v_at is null then select last_active_at into v_at from public.profiles where id = v_uid; end if;
  return v_at;
end $$;
revoke all on function public.touch_last_active() from public, anon;
grant execute on function public.touch_last_active() to authenticated;

-- =====================================================================
-- 3. Artist search (security invoker: RLS decides what is visible)
-- =====================================================================
create or replace function public.artist_search(
  p_role text default null, p_genre text default null, p_tool text default null, p_city text default null,
  p_available boolean default null, p_has_audio boolean default null, p_sort text default 'last_active',
  p_limit int default 24, p_offset int default 0
) returns table (
  id uuid, handle text, display_name text, avatar_url text, bio text, genres text[], roles text[], ai_tools text[],
  maker_label text, available_now boolean, location text, last_active_at timestamptz, song_count int, has_audio boolean
)
language sql stable security invoker set search_path = '' as $$
  select pr.id, pr.handle::text, pr.display_name, pr.avatar_url, pr.bio, pr.genres, pr.roles, pr.ai_tools,
         pr.maker_label, pr.available_now, pr.location, pr.last_active_at,
         sc.n::int as song_count, (sc.n > 0) as has_audio
  from public.profiles pr
  cross join lateral (select count(*) as n from public.songs s where s.owner_id = pr.id) sc
  where (nullif(btrim(p_role), '') is null or pr.roles @> array[btrim(p_role)])
    and (nullif(btrim(p_genre), '') is null or pr.genres @> array[btrim(p_genre)])
    and (nullif(btrim(p_tool), '') is null or pr.ai_tools @> array[btrim(p_tool)])
    and (nullif(btrim(p_city), '') is null
         or pr.location ilike '%' || replace(replace(replace(left(btrim(p_city), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    and (p_available is not true or pr.available_now)
    and (p_has_audio is not true or sc.n > 0)
  order by
    case when p_sort = 'songs' then sc.n end desc nulls last,
    case when p_sort = 'newest' then pr.created_at end desc nulls last,
    pr.last_active_at desc nulls last,
    pr.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 50)
  offset least(greatest(coalesce(p_offset, 0), 0), 1000)
$$;
grant execute on function public.artist_search(text, text, text, text, boolean, boolean, text, int, int) to anon, authenticated;

-- =====================================================================
-- Notifications: room_id column and three new kinds (keeps every kind already allowed)
-- =====================================================================
create table if not exists public.collab_rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 90),
  brief text not null check (char_length(btrim(brief)) between 10 and 2000),
  song_id uuid references public.songs(id) on delete set null,
  collab_post_id uuid references public.collab_posts(id) on delete set null,
  forked_from uuid references public.collab_rooms(id) on delete set null,
  allow_forks boolean not null default false,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notifications add column if not exists room_id uuid references public.collab_rooms(id) on delete cascade;

do $$
declare v_def text; v_kinds text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
  where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_def is null then return; end if;
  select array_agg(distinct m.x[1]) into v_kinds from regexp_matches(v_def, '''([a-z_]+)''', 'g') as m(x);
  v_kinds := array(select distinct k from unnest(v_kinds || array['collab_match','take_added','take_accepted']) k order by 1);
  alter table public.notifications drop constraint notifications_kind_check;
  execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', v_kinds);
end $$;

-- =====================================================================
-- 4. Saved searches with alerts
-- =====================================================================
create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 2000),
  alerts boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.saved_searches enable row level security;
create index if not exists saved_searches_owner_idx on public.saved_searches (owner_id, created_at desc);
create index if not exists saved_searches_alerts_idx on public.saved_searches (owner_id) where alerts;

drop policy if exists "saved searches read own" on public.saved_searches;
create policy "saved searches read own" on public.saved_searches for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "saved searches add own" on public.saved_searches;
create policy "saved searches add own" on public.saved_searches for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "saved searches edit own" on public.saved_searches;
create policy "saved searches edit own" on public.saved_searches for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "saved searches remove own" on public.saved_searches;
create policy "saved searches remove own" on public.saved_searches for delete to authenticated using (owner_id = (select auth.uid()));

create or replace function public.saved_searches_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('saved_searches:' || new.owner_id::text, 0));
  if (select count(*) from public.saved_searches where owner_id = new.owner_id) >= 10 then
    raise exception 'You can save up to 10 searches. Remove one first';
  end if;
  return new;
end $$;
drop trigger if exists saved_searches_cap on public.saved_searches;
create trigger saved_searches_cap before insert on public.saved_searches
  for each row execute function public.saved_searches_cap();

-- Does a collab post match saved filters? Keys used: role, genre, tool, city, scope, credit (others are ignored,
-- so the same saved search can also hold artist search keys like available and has_audio).
create or replace function public.collab_post_matches(p_post public.collab_posts, p_filters jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select (nullif(p_filters->>'role', '') is null or p_post.roles_wanted @> array[p_filters->>'role'])
     and (nullif(p_filters->>'genre', '') is null or p_post.genres @> array[p_filters->>'genre'])
     and (nullif(p_filters->>'tool', '') is null or p_post.tools @> array[p_filters->>'tool'])
     and (nullif(p_filters->>'scope', '') is null or p_post.scope = p_filters->>'scope')
     and (nullif(p_filters->>'credit', '') is null or p_post.credit = p_filters->>'credit')
     and (nullif(p_filters->>'city', '') is null or p_post.remote_ok
          or strpos(lower(coalesce(p_post.city, '')), lower(p_filters->>'city')) > 0)
     -- an empty saved search alerts on nothing
     and exists (select 1 from jsonb_each_text(p_filters) e
                 where e.key in ('role','genre','tool','scope','credit','city') and nullif(e.value, '') is not null)
$$;

create or replace function public.collab_post_alerts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'open' then return null; end if;
  insert into public.notifications (user_id, actor_id, kind, collab_id)
  select distinct ss.owner_id, new.author_id, 'collab_match', new.id
  from public.saved_searches ss
  where ss.alerts
    and ss.owner_id <> new.author_id
    and public.collab_post_matches(new, ss.filters)
    and not public.collab_blocked(ss.owner_id, new.author_id)
  limit 500;
  return null;
end $$;
drop trigger if exists collab_post_alerts on public.collab_posts;
create trigger collab_post_alerts after insert on public.collab_posts
  for each row execute function public.collab_post_alerts();

-- =====================================================================
-- 5. Ask all matches (one message each, like a casting call)
-- =====================================================================
create table if not exists public.collab_broadcasts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.collab_posts(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_count int not null check (recipient_count between 0 and 20),
  recipients uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.collab_broadcasts enable row level security;
create index if not exists collab_broadcasts_sender_idx on public.collab_broadcasts (sender_id, created_at desc);
drop policy if exists "broadcasts read own" on public.collab_broadcasts;
create policy "broadcasts read own" on public.collab_broadcasts for select to authenticated using (sender_id = (select auth.uid()));

-- Who an ask on this post would reach, best first. Internal.
create or replace function public.collab_broadcast_targets(p_post public.collab_posts) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select pr.id
  from public.profiles pr
  where pr.id <> p_post.author_id
    and pr.available_now
    and pr.open_to_collabs
    and pr.roles && p_post.roles_wanted
    and (p_post.remote_ok or (p_post.city is not null and strpos(lower(coalesce(pr.location, '')), lower(p_post.city)) > 0))
    and not public.collab_blocked(pr.id, p_post.author_id)
  order by cardinality(array(select unnest(pr.genres) intersect select unnest(p_post.genres))) desc,
           pr.last_active_at desc nulls last, pr.created_at desc
  limit 20
$$;
revoke all on function public.collab_broadcast_targets(public.collab_posts) from public, anon, authenticated;

create or replace function public.collab_broadcast_preview(p_post uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_post public.collab_posts%rowtype; v_today int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_post from public.collab_posts where id = p_post;
  if v_post.id is null or v_post.author_id <> v_uid then raise exception 'Only the person who posted this can ask'; end if;
  select count(*) into v_today from public.collab_broadcasts where sender_id = v_uid and created_at > now() - interval '24 hours';
  return jsonb_build_object(
    'matches', (select count(*) from public.collab_broadcast_targets(v_post)),
    'already_sent', exists (select 1 from public.collab_broadcasts where post_id = p_post),
    'left_today', greatest(0, 3 - v_today),
    'needs_roles', cardinality(v_post.roles_wanted) = 0,
    'open', v_post.status = 'open');
end $$;
revoke all on function public.collab_broadcast_preview(uuid) from public, anon;
grant execute on function public.collab_broadcast_preview(uuid) to authenticated;

create or replace function public.collab_broadcast(p_post uuid, p_note text default null) returns public.collab_broadcasts
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_post public.collab_posts%rowtype; v_to uuid[]; v_body text; v_roles text;
  v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_row public.collab_broadcasts%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtextextended('collab_broadcast:' || v_uid::text, 0));
  select * into v_post from public.collab_posts where id = p_post;
  if v_post.id is null or v_post.author_id <> v_uid then raise exception 'Only the person who posted this can ask'; end if;
  if v_post.status <> 'open' then raise exception 'This post is closed'; end if;
  if cardinality(v_post.roles_wanted) = 0 then raise exception 'Pick the roles you need first'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'Keep the note under 300 characters'; end if;
  if exists (select 1 from public.collab_broadcasts where post_id = p_post) then
    raise exception 'You already asked your matches about this post';
  end if;
  if (select count(*) from public.collab_broadcasts where sender_id = v_uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'You can ask matches about 3 posts a day. Try again tomorrow';
  end if;

  v_to := array(select public.collab_broadcast_targets(v_post));
  select string_agg(replace(r, '_', ' '), ', ') into v_roles from unnest(v_post.roles_wanted) r;
  v_body := left(
    coalesce(v_note || E'\n\n', '') ||
    format('Hi! I''m looking for: %s, for "%s". You''re marked available and it looks like a fit. Take a look: https://onus.social/collabs/%s',
           v_roles, v_post.title, v_post.id), 2000);

  insert into public.messages (sender_id, recipient_id, body)
  select v_uid, t, v_body from unnest(v_to) t;

  insert into public.collab_broadcasts (post_id, sender_id, recipient_count, recipients)
  values (p_post, v_uid, cardinality(v_to), v_to)
  returning * into v_row;
  return v_row;
end $$;
revoke all on function public.collab_broadcast(uuid, text) from public, anon;
grant execute on function public.collab_broadcast(uuid, text) to authenticated;

-- =====================================================================
-- 6. Collab rooms, takes and song credits
-- =====================================================================
alter table public.collab_rooms enable row level security;
create index if not exists collab_rooms_owner_idx on public.collab_rooms (owner_id, created_at desc);
create index if not exists collab_rooms_status_idx on public.collab_rooms (status, updated_at desc);
create index if not exists collab_rooms_song_idx on public.collab_rooms (song_id) where song_id is not null;
create index if not exists collab_rooms_post_idx on public.collab_rooms (collab_post_id) where collab_post_id is not null;
create index if not exists collab_rooms_fork_idx on public.collab_rooms (forked_from) where forked_from is not null;

drop policy if exists "rooms readable" on public.collab_rooms;
create policy "rooms readable" on public.collab_rooms for select using (true);
drop policy if exists "rooms add own" on public.collab_rooms;
create policy "rooms add own" on public.collab_rooms for insert to authenticated with check (
  owner_id = (select auth.uid()) and status = 'open'
  and (collab_post_id is null or exists (select 1 from public.collab_posts p where p.id = collab_post_id and p.author_id = (select auth.uid())))
  and (forked_from is null or exists (select 1 from public.collab_rooms r where r.id = collab_rooms.forked_from and r.allow_forks)));
drop policy if exists "rooms edit own" on public.collab_rooms;
create policy "rooms edit own" on public.collab_rooms for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "rooms remove own" on public.collab_rooms;
create policy "rooms remove own" on public.collab_rooms for delete to authenticated using (owner_id = (select auth.uid()));

drop trigger if exists collab_rooms_own_song on public.collab_rooms;
create trigger collab_rooms_own_song before insert or update of song_id on public.collab_rooms
  for each row execute function public.collab_own_song_guard();

create or replace function public.collab_rooms_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('collab_rooms:' || new.owner_id::text, 0));
    if (select count(*) from public.collab_rooms where owner_id = new.owner_id and status = 'open') >= 20 then
      raise exception 'You can have 20 open rooms. Close one first';
    end if;
  else
    -- the owner, the link to a post and the fork parent stay as they were
    if new.owner_id <> old.owner_id or new.forked_from is distinct from old.forked_from
       or new.created_at <> old.created_at then
      raise exception 'That part of a room cannot be changed';
    end if;
    if new.collab_post_id is distinct from old.collab_post_id and new.collab_post_id is not null
       and not exists (select 1 from public.collab_posts p where p.id = new.collab_post_id and p.author_id = new.owner_id) then
      raise exception 'Link one of your own collab posts';
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists collab_rooms_guard on public.collab_rooms;
create trigger collab_rooms_guard before insert or update on public.collab_rooms
  for each row execute function public.collab_rooms_guard();

create table if not exists public.collab_takes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.collab_rooms(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  role text not null check (role = any (public.collab_roles_all())),
  note text check (note is null or char_length(note) <= 600),
  -- audio: an https link (any host) or an uploaded file (worker route POST /collab/take)
  link_url text check (link_url is null or (char_length(link_url) <= 500 and link_url ~ '^https://[^\s/?#]+\.[^\s/?#]+([/?#][^\s]*)?$')),
  r2_key text unique check (r2_key is null or r2_key ~ '^collab/[0-9a-f]{32}\.(mp3|m4a|wav)$'),
  content_type text check (content_type is null or content_type in ('audio/mpeg','audio/mp4','audio/wav')),
  byte_size int check (byte_size is null or byte_size between 1 and 67108864),
  duration_ms int check (duration_ms is null or duration_ms between 1000 and 900000),
  status text not null default 'pending' check (status in ('pending','accepted','archived')),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint collab_takes_one_audio check ((link_url is null) <> (r2_key is null)),
  constraint collab_takes_file_meta check ((r2_key is null) = (content_type is null) and (r2_key is null) = (byte_size is null)),
  constraint collab_takes_key_type check (r2_key is null
    or (content_type = 'audio/mpeg' and r2_key like '%.mp3')
    or (content_type = 'audio/mp4' and r2_key like '%.m4a')
    or (content_type = 'audio/wav' and r2_key like '%.wav'))
);
alter table public.collab_takes enable row level security;
create index if not exists collab_takes_room_idx on public.collab_takes (room_id, status, created_at desc);
create index if not exists collab_takes_author_idx on public.collab_takes (author_id, created_at desc);

drop policy if exists "takes readable" on public.collab_takes;
create policy "takes readable" on public.collab_takes for select using (
  status = 'accepted'
  or author_id = (select auth.uid())
  or exists (select 1 from public.collab_rooms r where r.id = room_id and r.owner_id = (select auth.uid())));
-- Link takes only; file takes come through collab_take_add_file (the worker). Status changes only by collab_take_decide.
drop policy if exists "takes add link" on public.collab_takes;
create policy "takes add link" on public.collab_takes for insert to authenticated with check (
  author_id = (select auth.uid()) and status = 'pending' and r2_key is null and decided_at is null
  and exists (select 1 from public.collab_rooms r where r.id = room_id and r.status = 'open'));
drop policy if exists "takes withdraw own link" on public.collab_takes;
create policy "takes withdraw own link" on public.collab_takes for delete to authenticated using (
  author_id = (select auth.uid()) and status = 'pending' and r2_key is null);

create or replace function public.collab_takes_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('collab_takes:' || new.author_id::text, 0));
  if (select count(*) from public.collab_takes where author_id = new.author_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'You can add 30 takes a day. Try again tomorrow';
  end if;
  if (select count(*) from public.collab_takes where author_id = new.author_id and room_id = new.room_id and status = 'pending') >= 5 then
    raise exception 'You have 5 takes waiting in this room. Wait for the owner to look at them';
  end if;
  return new;
end $$;
drop trigger if exists collab_takes_cap on public.collab_takes;
create trigger collab_takes_cap before insert on public.collab_takes
  for each row execute function public.collab_takes_cap();

create or replace function public.collab_take_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  select owner_id into v_owner from public.collab_rooms where id = new.room_id;
  if v_owner is not null and v_owner <> new.author_id then
    insert into public.notifications (user_id, actor_id, kind, room_id) values (v_owner, new.author_id, 'take_added', new.room_id);
  end if;
  return null;
end $$;
drop trigger if exists collab_take_notify on public.collab_takes;
create trigger collab_take_notify after insert on public.collab_takes
  for each row execute function public.collab_take_notify();

create table if not exists public.song_credits (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role = any (public.collab_roles_all())),
  from_room uuid references public.collab_rooms(id) on delete set null,
  from_take uuid references public.collab_takes(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (song_id, person_id, role)
);
alter table public.song_credits enable row level security;
create index if not exists song_credits_person_idx on public.song_credits (person_id, created_at desc);
drop policy if exists "credits readable" on public.song_credits;
create policy "credits readable" on public.song_credits for select using (true);
-- Written only by collab_take_decide and the room song backfill. A credited person may remove their own credit.
drop policy if exists "credits remove own" on public.song_credits;
create policy "credits remove own" on public.song_credits for delete to authenticated using (person_id = (select auth.uid()));

-- When a room gets (or changes) its song, accepted takes are credited on it.
create or replace function public.collab_room_credit_song() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.song_id is not null and new.song_id is distinct from old.song_id then
    insert into public.song_credits (song_id, person_id, role, from_room, from_take)
    select new.song_id, t.author_id, t.role, new.id, t.id
    from public.collab_takes t
    where t.room_id = new.id and t.status = 'accepted' and t.author_id <> new.owner_id
    on conflict (song_id, person_id, role) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists collab_room_credit_song on public.collab_rooms;
create trigger collab_room_credit_song after update of song_id on public.collab_rooms
  for each row execute function public.collab_room_credit_song();

-- Room owner only: pending -> accepted or archived; accepted -> archived (its credit is removed).
create or replace function public.collab_take_decide(p_take uuid, p_status text) returns public.collab_takes
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_take public.collab_takes%rowtype; v_room public.collab_rooms%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_status is null or p_status not in ('accepted','archived') then raise exception 'Choose accept or archive'; end if;
  select * into v_take from public.collab_takes where id = p_take for update;
  if v_take.id is null then raise exception 'That take was not found'; end if;
  select * into v_room from public.collab_rooms where id = v_take.room_id;
  if v_room.owner_id <> v_uid then raise exception 'Only the room owner can accept or archive takes'; end if;
  if v_take.status = p_status then return v_take; end if;
  if v_take.status = 'archived' then raise exception 'This take was archived'; end if;

  update public.collab_takes set status = p_status, decided_at = now() where id = p_take returning * into v_take;

  if p_status = 'accepted' then
    if v_room.song_id is not null and v_take.author_id <> v_room.owner_id then
      insert into public.song_credits (song_id, person_id, role, from_room, from_take)
      values (v_room.song_id, v_take.author_id, v_take.role, v_room.id, v_take.id)
      on conflict (song_id, person_id, role) do nothing;
    end if;
    if v_take.author_id <> v_uid then
      insert into public.notifications (user_id, actor_id, kind, room_id) values (v_take.author_id, v_uid, 'take_accepted', v_room.id);
    end if;
  else
    delete from public.song_credits where from_take = v_take.id;
  end if;
  return v_take;
end $$;
revoke all on function public.collab_take_decide(uuid, text) from public, anon;
grant execute on function public.collab_take_decide(uuid, text) to authenticated;

-- Called by the worker route POST /collab/take (planned) with the uploader's own token.
-- p_ticket is hex HMAC-SHA256, with the shared upload secret (radio_private.settings upload_secret), over
-- 'c1|uid|room|role|key|content_type|bytes|duration_ms|expires'.
create or replace function public.collab_take_add_file(
  p_room uuid, p_role text, p_note text, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer,
  p_expires bigint, p_ticket text
) returns public.collab_takes
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_expect text; v_row public.collab_takes%rowtype;
begin
  if v_uid is null then raise exception 'Sign in to add a take'; end if;
  if not exists (select 1 from public.collab_rooms r where r.id = p_room and r.status = 'open') then
    raise exception 'This room is closed or was not found';
  end if;
  if public.collab_blocked(v_uid, (select owner_id from public.collab_rooms where id = p_room)) then
    raise exception 'You cannot add takes to this room';
  end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'File takes are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  v_expect := encode(extensions.hmac(
    format('c1|%s|%s|%s|%s|%s|%s|%s|%s', v_uid, p_room, p_role, p_key, p_content_type, p_bytes, p_duration_ms, p_expires),
    v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This upload could not be checked. Try again'; end if;
  insert into public.collab_takes (room_id, author_id, role, note, r2_key, content_type, byte_size, duration_ms)
  values (p_room, v_uid, p_role, nullif(btrim(coalesce(p_note, '')), ''), p_key, p_content_type, p_bytes, p_duration_ms)
  returning * into v_row;
  return v_row;
end $$;
revoke all on function public.collab_take_add_file(uuid, text, text, text, text, integer, integer, bigint, text) from public, anon;
grant execute on function public.collab_take_add_file(uuid, text, text, text, text, integer, integer, bigint, text) to authenticated;

-- Take author removes a pending file take; returns the R2 key so the worker can delete the object.
create or replace function public.collab_take_withdraw(p_take uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_key text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  delete from public.collab_takes where id = p_take and author_id = v_uid and status = 'pending' returning r2_key into v_key;
  if not found then raise exception 'Only your own takes that are still waiting can be removed'; end if;
  return v_key;
end $$;
revoke all on function public.collab_take_withdraw(uuid) from public, anon;
grant execute on function public.collab_take_withdraw(uuid) to authenticated;

-- Link-only takes keep their table rights; the app never updates takes directly.
revoke update on public.collab_takes from anon, authenticated;
revoke insert, update on public.song_credits from anon, authenticated;
revoke insert, update, delete on public.collab_broadcasts from anon, authenticated;
