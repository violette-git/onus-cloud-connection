-- Bringing people in (Dec 26 2026): the founding badge, the player for other websites, and review swaps.
-- 1. founding_artists: the first 100 artists with a song on ONUS, numbered once and for good.
-- 2. artist_permissions: an artist's own switch that lets their songs play in the ONUS player on other websites.
--    Off until the artist turns it on. embed_song() and embed_radio() are the only things that player reads.
-- 3. swap_*: get a song reviewed by three artists, and review three back.
-- Additive: new tables and functions, one more branch in the profile_badges view, and three words each allowed in
-- notifications.kind and reports.target_type. Safe to run twice. Undo: supabase/tests/bring_people_in_undo.sql

-- ================================================================ 1. founding artists
create table if not exists public.founding_artists (
  number smallint primary key check (number between 1 and 100),
  profile_id uuid unique references public.profiles(id) on delete set null,
  awarded_at timestamptz not null default now()
);
comment on table public.founding_artists is 'The first 100 artists with a song on ONUS. A number is given once: a deleted account leaves its number empty.';
alter table public.founding_artists enable row level security;
drop policy if exists "founding read" on public.founding_artists;
create policy "founding read" on public.founding_artists for select using (true);
revoke insert, update, delete, truncate on public.founding_artists from public, anon, authenticated;
grant select on public.founding_artists to anon, authenticated;

create or replace function public.founding_award(p_profile uuid) returns smallint
language plpgsql security definer set search_path = '' as $$
declare v_no smallint;
begin
  if p_profile is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:founding', 0));
  select f.number into v_no from public.founding_artists f where f.profile_id = p_profile;
  if found then return v_no; end if;
  -- The lowest number nobody has: one given by hand (founding_hold) is passed over.
  select min(n) into v_no from generate_series(1, 100) n where not exists (select 1 from public.founding_artists f where f.number = n);
  if v_no is null then return null; end if;
  insert into public.founding_artists (number, profile_id) values (v_no, p_profile);
  return v_no;
end $$;
revoke all on function public.founding_award(uuid) from public, anon, authenticated;

-- A number given by hand, with or without a song. Moves the person if they had another number; never takes someone else's.
create or replace function public.founding_hold(p_profile uuid, p_number int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:founding', 0));
  if exists (select 1 from public.founding_artists f where f.number = p_number and f.profile_id is distinct from p_profile) then
    raise exception 'Number % is taken', p_number;
  end if;
  delete from public.founding_artists where profile_id = p_profile and number <> p_number;
  insert into public.founding_artists (number, profile_id) values (p_number, p_profile) on conflict (number) do nothing;
end $$;
revoke all on function public.founding_hold(uuid, int) from public, anon, authenticated;

-- Given by the owner. Nothing happens where this account does not exist.
do $$ begin
  if exists (select 1 from public.profiles where id = '6bb0149c-247a-4926-9e4b-d985e4013ca0') then
    perform public.founding_hold('6bb0149c-247a-4926-9e4b-d985e4013ca0', 2);
  end if;
end $$;

-- Artists already here, in the order of their first song.
do $$
declare r record;
begin
  for r in select s.owner_id from public.songs s where s.hidden_at is null group by s.owner_id order by min(s.created_at) loop
    perform public.founding_award(r.owner_id);
  end loop;
end $$;

create or replace function public.founding_on_song() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Once all 100 are given there is nothing to look up or lock.
  if (select count(*) from public.founding_artists) < 100 then perform public.founding_award(new.owner_id); end if;
  return new;
exception when others then
  return new; -- a badge never stops a song
end $$;
revoke all on function public.founding_on_song() from public, anon, authenticated;
create or replace trigger songs_founding_artist after insert on public.songs for each row execute function public.founding_on_song();

create or replace function public.founding_left() returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, 100 - count(*))::int from public.founding_artists;
$$;
revoke all on function public.founding_left() from public;
grant execute on function public.founding_left() to anon, authenticated;

create or replace view public.profile_badges with (security_invoker = true) as
  select e.entrant_id as profile_id, 'challenge_winner'::text as kind,
         case e.winner_rank when 1 then 'Challenge winner' when 2 then 'Challenge 2nd place' else 'Challenge 3rd place' end as label,
         c.id as challenge_id, c.title as challenge_title, e.winner_rank::int as rank, e.song_id, c.closed_at as awarded_at
  from public.challenge_entries e join public.challenges c on c.id = e.challenge_id
  where e.winner_rank is not null and c.status = 'closed'
  union all
  select u.user_id, 'curator', 'Curator', null, null, null, null, u.created_at from public.curators u
  union all
  select f.profile_id, 'founding_artist', 'Founding artist', null, null, f.number::int, null, f.awarded_at
  from public.founding_artists f where f.profile_id is not null;

-- ================================================================ 2. the player for other websites
create table if not exists public.artist_permissions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  site_player boolean not null default false,
  site_player_at timestamptz
);
comment on table public.artist_permissions is 'What an artist allows beyond ONUS itself. site_player: their songs may play in the ONUS player on other websites. Written only by site_player_set().';
alter table public.artist_permissions enable row level security;
drop policy if exists "artist_permissions read own" on public.artist_permissions;
create policy "artist_permissions read own" on public.artist_permissions for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.artist_permissions from public, anon, authenticated;

create or replace function public.site_player_set(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  insert into public.artist_permissions (user_id, site_player, site_player_at)
  values (v_uid, coalesce(p_on, false), case when p_on then now() end)
  on conflict (user_id) do update set site_player = excluded.site_player,
    site_player_at = case when excluded.site_player then coalesce(case when artist_permissions.site_player then artist_permissions.site_player_at end, now()) end;
  return coalesce(p_on, false);
end $$;
revoke all on function public.site_player_set(boolean) from public, anon;
grant execute on function public.site_player_set(boolean) to authenticated;

-- May this file play on someone else's page: live, cleared for streaming, not hidden, and its artist said yes.
create or replace function public.embed_track_ok(p_track uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.radio_tracks t
    join public.songs s on s.id = t.song_id
    join public.artist_permissions a on a.user_id = s.owner_id and a.site_player
    where t.id = p_track and t.status = 'active' and public.radio_track_cleared(t) and s.hidden_at is null);
$$;
revoke all on function public.embed_track_ok(uuid) from public, anon, authenticated;

-- Everything the player needs for one song. Without a yes there is no file in the answer, only the song's name.
create or replace function public.embed_song(p_song uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'title', s.title, 'handle', p.handle::text, 'artist', coalesce(nullif(btrim(p.display_name), ''), p.handle::text),
    'made_with', s.made_with, 'model_version', s.model_version, 'ai_level', s.ai_level,
    'explicit', coalesce(t.explicit, false),
    'plays', t.id is not null,
    'key', coalesce(t.car_r2_key, t.r2_key), 'duration_ms', t.duration_ms)
  from public.songs s
  join public.profiles p on p.id = s.owner_id
  left join lateral (
    select x.* from public.radio_tracks x where x.song_id = s.id and x.status = 'active' and public.embed_track_ok(x.id)
    order by x.created_at desc limit 1) t on true
  where s.id = p_song and s.hidden_at is null;
$$;
revoke all on function public.embed_song(uuid) from public;
grant execute on function public.embed_song(uuid) to anon, authenticated;

-- One station's clock for the player. Songs without a yes keep their place and name, and lose their file.
create or replace function public.embed_radio(p_channel text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := public.radio_channel_now(p_channel); v_items jsonb;
begin
  select coalesce(jsonb_agg(
      case when not (i.item->'track' ? 'id') then i.item
           when public.embed_track_ok((i.item->'track'->>'id')::uuid) then jsonb_set(i.item, '{plays}', 'true'::jsonb)
           else jsonb_set(i.item, '{track}', (i.item->'track') - 'audio_key' - 'car_audio_key') || '{"plays": false}'::jsonb end
      order by i.n), '[]'::jsonb)
  into v_items from jsonb_array_elements(coalesce(v->'items', '[]'::jsonb)) with ordinality as i(item, n);
  return jsonb_set(v, '{items}', v_items);
end $$;
revoke all on function public.embed_radio(text) from public;
grant execute on function public.embed_radio(text) to anon, authenticated;

-- ================================================================ 3. review swaps
create table if not exists public.swap_songs (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  ask text check (ask is null or char_length(ask) between 1 and 200),
  wanted smallint not null default 3 check (wanted between 1 and 3),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
comment on table public.swap_songs is 'Songs waiting for three reviews. The first is on trust; each one after needs three reviews given. RPCs only.';
create unique index if not exists swap_songs_open_once on public.swap_songs (song_id) where closed_at is null;
create index if not exists swap_songs_line on public.swap_songs (created_at) where closed_at is null;
create index if not exists swap_songs_owner on public.swap_songs (owner_id, created_at desc);

create table if not exists public.swap_reviews (
  id uuid primary key default gen_random_uuid(),
  swap_id uuid not null references public.swap_songs(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  works text check (works is null or char_length(works) between 40 and 600),
  change text check (change is null or char_length(change) between 40 and 600),
  at_ms integer check (at_ms is null or at_ms between 0 and 3600000),
  helpful_at timestamptz,
  hidden_at timestamptz,
  constraint swap_reviews_one_each unique (swap_id, reviewer_id),
  constraint swap_reviews_whole check (sent_at is null or (works is not null and change is not null))
);
create index if not exists swap_reviews_reviewer on public.swap_reviews (reviewer_id, sent_at desc);

alter table public.swap_songs enable row level security;
alter table public.swap_reviews enable row level security;
revoke all on public.swap_songs, public.swap_reviews from public, anon, authenticated;
-- No policies on purpose: a review is between two people, and every read and write goes through the functions below.

create or replace function public.swap_given(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  -- A reported review still counts for its writer until a moderator agrees with the report.
  select count(*)::int from public.swap_reviews r where r.reviewer_id = p_user and r.sent_at is not null
    and not exists (select 1 from public.reports x where x.target_type = 'swap_review' and x.target_id = r.id and x.status = 'actioned');
$$;
revoke all on function public.swap_given(uuid) from public, anon, authenticated;

-- Reviews still owed before the next song can go in line: none for the first, then three for each one before.
create or replace function public.swap_owed(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, 3 * (select count(*)::int from public.swap_songs w where w.owner_id = p_user) - public.swap_given(p_user));
$$;
revoke all on function public.swap_owed(uuid) from public, anon, authenticated;

create or replace function public.swap_song_json(p_song uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'cover_url', s.cover_url, 'made_with', s.made_with, 'model_version', s.model_version,
    'ai_level', s.ai_level, 'suno_url', s.suno_url, 'suno_song_id', s.suno_song_id, 'source_url', s.source_url, 'genres', to_jsonb(s.genres), 'owner_id', s.owner_id)
  from public.songs s where s.id = p_song;
$$;
revoke all on function public.swap_song_json(uuid) from public, anon, authenticated;

-- Where the signed-in artist stands: their songs in line with the reviews that came in, and what they still owe.
create or replace function public.swap_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  return jsonb_build_object(
    'given', public.swap_given(v_uid),
    'owed', public.swap_owed(v_uid),
    'waiting', (select count(*)::int from public.swap_songs w join public.songs s on s.id = w.song_id and s.hidden_at is null
                where w.closed_at is null and w.owner_id <> v_uid and not public.collab_blocked(v_uid, w.owner_id)
                  and not exists (select 1 from public.swap_reviews r where r.swap_id = w.id and r.reviewer_id = v_uid and r.sent_at is not null)),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', w.id, 'song', public.swap_song_json(w.song_id), 'ask', w.ask, 'wanted', w.wanted, 'created_at', w.created_at, 'closed_at', w.closed_at,
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'works', r.works, 'change', r.change, 'at_ms', r.at_ms, 'sent_at', r.sent_at,
              'helpful', r.helpful_at is not null, 'handle', p.handle::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url) order by r.sent_at)
            from public.swap_reviews r join public.profiles p on p.id = r.reviewer_id
            where r.swap_id = w.id and r.sent_at is not null and r.hidden_at is null and not public.collab_blocked(v_uid, r.reviewer_id)), '[]'::jsonb)
      ) order by w.created_at desc) from public.swap_songs w where w.owner_id = v_uid), '[]'::jsonb),
    'can_add', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title) order by s.created_at desc)
      from public.songs s where s.owner_id = v_uid and s.hidden_at is null
        and not exists (select 1 from public.swap_songs w where w.song_id = s.id and w.closed_at is null)), '[]'::jsonb));
end $$;

create or replace function public.swap_add(p_song uuid, p_ask text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_owed int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid and s.hidden_at is null) then
    raise exception 'You can only send your own songs';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:swap_add:' || v_uid::text, 0));
  if exists (select 1 from public.swap_songs w where w.song_id = p_song and w.closed_at is null) then
    raise exception 'This song is already in line';
  end if;
  v_owed := public.swap_owed(v_uid);
  if v_owed > 0 then
    raise exception 'Give % more % first, then your next song goes in line', v_owed, case when v_owed = 1 then 'review' else 'reviews' end;
  end if;
  insert into public.swap_songs (song_id, owner_id, ask) values (p_song, v_uid, nullif(left(btrim(p_ask), 200), ''));
  return public.swap_mine();
end $$;

-- Take a song out of line. Reviews already written stay with the artist, and it still counts as a song sent.
create or replace function public.swap_close(p_swap uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.swap_songs set closed_at = now() where id = p_swap and owner_id = auth.uid() and closed_at is null;
  if not found then raise exception 'This song is not in line'; end if;
  return public.swap_mine();
end $$;

-- The next song to review. ONUS picks it, so nobody chooses whose song they judge: the song held already, then artists
-- who gave the most reviews for what they asked, then the longest wait. A hold lasts 30 minutes.
create or replace function public.swap_next(p_skip uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_out jsonb;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if (select count(*) from public.swap_reviews r where r.reviewer_id = v_uid and r.sent_at > now() - interval '24 hours') >= 12 then
    return jsonb_build_object('rest', true);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:swap_next', 0));
  delete from public.swap_reviews r where r.sent_at is null
    and (r.claimed_at < now() - interval '30 minutes' or (r.reviewer_id = v_uid and r.swap_id = any(coalesce(p_skip, '{}'))));
  select w.id into v_id
  from public.swap_songs w join public.songs s on s.id = w.song_id and s.hidden_at is null
  where w.closed_at is null and w.owner_id <> v_uid and w.id <> all (coalesce(p_skip, '{}'))
    and not public.collab_blocked(v_uid, w.owner_id)
    and not exists (select 1 from public.swap_reviews r where r.swap_id = w.id and r.reviewer_id = v_uid and r.sent_at is not null)
    and (exists (select 1 from public.swap_reviews r where r.swap_id = w.id and r.reviewer_id = v_uid)
         or (select count(*) from public.swap_reviews r where r.swap_id = w.id and r.hidden_at is null) < w.wanted)
  order by exists (select 1 from public.swap_reviews r where r.swap_id = w.id and r.reviewer_id = v_uid) desc,
           public.swap_given(w.owner_id) - 3 * (select count(*) from public.swap_songs x where x.owner_id = w.owner_id) desc,
           w.created_at
  limit 1;
  if v_id is null then return null; end if;
  insert into public.swap_reviews (swap_id, reviewer_id) values (v_id, v_uid) on conflict (swap_id, reviewer_id) do nothing;
  select jsonb_build_object('id', w.id, 'ask', w.ask, 'song', public.swap_song_json(w.song_id),
      'claimed_at', (select r.claimed_at from public.swap_reviews r where r.swap_id = w.id and r.reviewer_id = v_uid))
  into v_out from public.swap_songs w where w.id = v_id;
  return v_out;
end $$;

create or replace function public.swap_send(p_swap uuid, p_works text, p_change text, p_at_ms int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_r public.swap_reviews%rowtype; v_w public.swap_songs%rowtype; v_works text := btrim(coalesce(p_works, '')); v_change text := btrim(coalesce(p_change, ''));
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_w from public.swap_songs where id = p_swap for update;
  select * into v_r from public.swap_reviews where swap_id = p_swap and reviewer_id = v_uid;
  if v_w.id is null or v_r.id is null or v_w.closed_at is not null then raise exception 'This song is no longer in line. Take the next one'; end if;
  if v_r.sent_at is not null then raise exception 'You already reviewed this song'; end if;
  if v_r.claimed_at > now() - interval '45 seconds' then raise exception 'Listen a little longer first'; end if;
  if char_length(v_works) not between 40 and 600 or char_length(v_change) not between 40 and 600 then
    raise exception 'Write at least 40 characters in both boxes';
  end if;
  if lower(v_works) = lower(v_change) then raise exception 'Write something different in each box'; end if;
  update public.swap_reviews set works = v_works, change = v_change, at_ms = p_at_ms, sent_at = now() where id = v_r.id;
  if (select count(*) from public.swap_reviews r where r.swap_id = p_swap and r.sent_at is not null and r.hidden_at is null) >= v_w.wanted then
    update public.swap_songs set closed_at = now() where id = p_swap;
  end if;
  insert into public.notifications (user_id, actor_id, kind, song_id) values (v_w.owner_id, v_uid, 'swap_review', v_w.song_id);
  return public.swap_mine();
end $$;

create or replace function public.swap_helpful(p_review uuid, p_on boolean default true) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_song uuid; v_who uuid; v_was timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select w.song_id, r.reviewer_id, r.helpful_at into v_song, v_who, v_was
  from public.swap_reviews r join public.swap_songs w on w.id = r.swap_id
  where r.id = p_review and w.owner_id = v_uid and r.sent_at is not null and r.hidden_at is null;
  if v_who is null then raise exception 'That review is not on one of your songs'; end if;
  update public.swap_reviews set helpful_at = case when p_on then coalesce(helpful_at, now()) end where id = p_review;
  if p_on and v_was is null
     and not exists (select 1 from public.notifications n where n.user_id = v_who and n.actor_id = v_uid and n.kind = 'swap_thanks' and n.song_id = v_song) then
    insert into public.notifications (user_id, actor_id, kind, song_id) values (v_who, v_uid, 'swap_thanks', v_song);
  end if;
  return p_on;
end $$;

-- Report a review on your own song: it goes out of your sight at once, a moderator reads it, and your song gets another one.
create or replace function public.swap_report(p_review uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_swap uuid;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 then raise exception 'Say in a few words what is wrong'; end if;
  update public.swap_reviews r set hidden_at = now() from public.swap_songs w
  where r.id = p_review and w.id = r.swap_id and w.owner_id = v_uid and r.sent_at is not null and r.hidden_at is null returning r.swap_id into v_swap;
  if v_swap is null then raise exception 'That review is not on one of your songs'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason) values (v_uid, 'swap_review', p_review, btrim(p_reason));
  update public.swap_songs w set closed_at = null where w.id = v_swap
    and not exists (select 1 from public.swap_songs o where o.song_id = w.song_id and o.closed_at is null);
  return public.swap_mine();
end $$;

do $$
declare f text;
begin
  foreach f in array array['swap_mine()', 'swap_add(uuid, text)', 'swap_close(uuid)', 'swap_next(uuid[])', 'swap_send(uuid, text, text, integer)', 'swap_helpful(uuid, boolean)', 'swap_report(uuid, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- ================================================================ 4. words the older tables allow
do $$
declare v_def text; v_vals text[]; r record;
begin
  for r in select * from (values
      ('public.notifications', 'notifications_kind_check', 'kind', array['swap_review', 'swap_thanks']),
      ('public.reports', 'reports_target_type_check', 'target_type', array['swap_review'])) x(tbl, con, col, more) loop
    select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = r.tbl::regclass and c.conname = r.con;
    if v_def is null then raise exception '% is missing', r.con; end if;
    -- Both ways Postgres prints the list: '{a,b}'::text[] and ARRAY['a'::text, 'b'::text]
    select array_agg(distinct w) into v_vals from (
      select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
      union select m.x[1] from regexp_matches(v_def, '''([a-z_]+)''', 'g') as m(x)) q where w is not null;
    if coalesce(cardinality(v_vals), 0) < 10 then raise exception '% could not be read', r.con; end if;
    v_vals := array(select distinct k from unnest(v_vals || r.more) k order by 1);
    execute format('alter table %s drop constraint %I', r.tbl, r.con);
    execute format('alter table %s add constraint %I check (%I = any (%L::text[]))', r.tbl, r.con, r.col, v_vals);
  end loop;
end $$;

-- The moderation page shows what a reported review says and who wrote it.
do $$
declare v text; a text := 'else initcap(replace(g.target_type, ''_'', '' '')) end as preview'; b text := 'else null end as author_id';
begin
  select pg_get_functiondef('public.admin_mod_data(text)'::regprocedure) into v;
  if position('swap_review' in v) > 0 then return; end if;
  if (length(v) - length(replace(v, a, ''))) <> length(a) or (length(v) - length(replace(v, b, ''))) <> length(b) then
    raise exception 'admin_mod_data() changed shape; update this migration';
  end if;
  v := replace(v, a, 'else coalesce(case when g.target_type = ''swap_review'' then (select left(''Works: '' || sr.works || '' Change: '' || sr.change, 1300) from public.swap_reviews sr where sr.id = g.target_id) end, initcap(replace(g.target_type, ''_'', '' ''))) end as preview');
  v := replace(v, b, 'else case when g.target_type = ''swap_review'' then (select sr.reviewer_id from public.swap_reviews sr where sr.id = g.target_id) end end as author_id');
  execute v;
end $$;

-- And can agree with that report: 'hide' on a review keeps it hidden and takes its credit back.
do $$
declare v text; a text := 'and p_kind in (''profile'',''other'') then';
begin
  select pg_get_functiondef('public.admin_mod_resolve(text,uuid,text,text)'::regprocedure) into v;
  if position('swap_reviews' in v) > 0 then return; end if;
  if (length(v) - length(replace(v, a, ''))) <> length(a) then raise exception 'admin_mod_resolve() changed shape; update this migration'; end if;
  execute replace(v, a, 'and p_kind in (''profile'',''other'')
     and not (p_kind = ''other'' and p_action = ''hide'' and exists (select 1 from public.swap_reviews sr where sr.id = p_target and sr.hidden_at is not null)) then');
end $$;
