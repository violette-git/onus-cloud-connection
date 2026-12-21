-- ONUS getting heard (Dec 21 2026): weekly challenges, a free curator queue, a Curator Picks radio channel,
-- and music videos from YouTube, TikTok and Vimeo. Additive only: new tables, views and functions, new
-- columns on videos and radio_channels, one new radio_channels row. videos.youtube_id becomes nullable
-- (only YouTube rows carry it). radio_channel_pool(text) is redefined so the existing channels pick exactly
-- the same songs as before; the new pool kind 'curator_picks' is the only new branch.
-- Runs after 20261221060000_onus_multitool_core.sql (songs.radio_ok, songs.ai_level).
-- Exposure is the only prize: no cash, no credits, no tokens move between people here.

-- 1. Weekly challenges ----------------------------------------------------------------------------------

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 100),
  brief text not null check (char_length(btrim(brief)) between 1 and 2000),
  from_request_id uuid references public.song_requests(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','open','judging','closed')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint challenges_window check (ends_at > starts_at and ends_at <= starts_at + interval '31 days')
);
comment on table public.challenges is 'Weekly challenges: free entry, exposure is the prize (badge, home feature, Curator Picks radio). Written only through challenge_* RPCs.';
create index if not exists challenges_status_idx on public.challenges (status, ends_at desc);
create unique index if not exists challenges_from_request_once on public.challenges (from_request_id) where from_request_id is not null;

create table if not exists public.challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  entrant_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  shortlisted_at timestamptz,
  winner_rank smallint check (winner_rank is null or winner_rank between 1 and 3),
  constraint challenge_entries_one_each unique (challenge_id, entrant_id)
);
create unique index if not exists challenge_entries_rank_once on public.challenge_entries (challenge_id, winner_rank) where winner_rank is not null;
create index if not exists challenge_entries_song_idx on public.challenge_entries (song_id);
create index if not exists challenge_entries_winners_idx on public.challenge_entries (song_id) where winner_rank is not null;

alter table public.challenges enable row level security;
alter table public.challenge_entries enable row level security;
drop policy if exists "challenges read" on public.challenges;
create policy "challenges read" on public.challenges for select
  using (status <> 'draft' or created_by = (select auth.uid()) or (select public.radio_is_admin()));
drop policy if exists "challenge_entries read" on public.challenge_entries;
create policy "challenge_entries read" on public.challenge_entries for select
  using (exists (select 1 from public.challenges c where c.id = challenge_id and c.status <> 'draft'));
-- No insert, update or delete policies: every write goes through the RPCs below.

-- Who judges a challenge: the requester of its source request, or its creator (and radio admins).
create or replace function public.challenge_can_judge(p_challenge uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.challenges c
    left join public.song_requests r on r.id = c.from_request_id
    where c.id = p_challenge
      and ((select auth.uid()) = c.created_by or (select auth.uid()) = r.requester_id or public.radio_is_admin()));
$$;

-- Admin: draft next week's challenge from the open request with the most backers.
create or replace function public.challenge_from_top_request() returns public.challenges
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_req public.song_requests%rowtype; v_row public.challenges%rowtype;
        v_tz text := 'America/Chicago'; v_start timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not public.radio_is_admin() then raise exception 'Only ONUS admins can draft challenges'; end if;
  select r.* into v_req
  from public.song_requests r
  left join public.request_pot_progress p on p.request_id = r.id
  where r.status = 'open' and coalesce(p.is_open, true)
    and not exists (select 1 from public.challenges c where c.from_request_id = r.id)
  order by coalesce(p.backer_count, 0) desc, r.created_at asc
  limit 1;
  if not found then raise exception 'There is no open request to build a challenge from yet'; end if;
  -- Next Monday 12 AM Central, for 7 days.
  v_start := (date_trunc('week', now() at time zone v_tz) + interval '7 days') at time zone v_tz;
  insert into public.challenges (title, brief, from_request_id, starts_at, ends_at, status, created_by)
  values (left('Weekly challenge: ' || v_req.title, 100), left(coalesce(nullif(btrim(v_req.brief), ''), v_req.title), 2000),
          v_req.id, v_start, v_start + interval '7 days', 'draft', v_uid)
  returning * into v_row;
  return v_row;
end $$;

-- Admin: write a challenge by hand, or edit a draft (p_id null makes a new one).
create or replace function public.challenge_save(p_id uuid, p_title text, p_brief text, p_starts timestamptz, p_ends timestamptz)
returns public.challenges
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.challenges%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not public.radio_is_admin() then raise exception 'Only ONUS admins can write challenges'; end if;
  if p_id is null then
    insert into public.challenges (title, brief, starts_at, ends_at, status, created_by)
    values (btrim(p_title), btrim(p_brief), p_starts, p_ends, 'draft', v_uid) returning * into v_row;
  else
    update public.challenges set title = btrim(p_title), brief = btrim(p_brief), starts_at = p_starts, ends_at = p_ends
    where id = p_id and status = 'draft' returning * into v_row;
    if not found then raise exception 'Only a draft challenge can be edited'; end if;
  end if;
  return v_row;
end $$;

-- Move a challenge along: draft -> open (admins), open -> judging (judges), anything -> closed (admins).
create or replace function public.challenge_set_status(p_challenge uuid, p_status text) returns public.challenges
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.challenges%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_row from public.challenges where id = p_challenge for update;
  if not found then raise exception 'Challenge not found'; end if;
  if p_status = 'open' and v_row.status = 'draft' and public.radio_is_admin() then null;
  elsif p_status = 'judging' and v_row.status = 'open' and public.challenge_can_judge(p_challenge) then null;
  elsif p_status = 'closed' and v_row.status <> 'closed' and public.radio_is_admin() then null;
  else raise exception 'You can''t move this challenge to %', p_status;
  end if;
  update public.challenges set status = p_status, closed_at = case when p_status = 'closed' then now() else closed_at end
  where id = p_challenge returning * into v_row;
  return v_row;
end $$;

-- Enter with one of your own songs. Free, one entry per person per challenge.
create or replace function public.challenge_enter(p_challenge uuid, p_song uuid, p_note text default null)
returns public.challenge_entries
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_c public.challenges%rowtype; v_row public.challenge_entries%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_c from public.challenges where id = p_challenge;
  if not found or v_c.status <> 'open' or now() < v_c.starts_at or now() >= v_c.ends_at then
    raise exception 'This challenge is not open for entries right now';
  end if;
  if v_uid = v_c.created_by or exists (select 1 from public.song_requests r where r.id = v_c.from_request_id and r.requester_id = v_uid) then
    raise exception 'Judges can''t enter their own challenge';
  end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'Enter with one of your own songs';
  end if;
  if exists (select 1 from public.challenge_entries e where e.challenge_id = p_challenge and e.entrant_id = v_uid) then
    raise exception 'You already entered this challenge. Withdraw your entry first to change it';
  end if;
  insert into public.challenge_entries (challenge_id, entrant_id, song_id, note)
  values (p_challenge, v_uid, p_song, nullif(btrim(p_note), '')) returning * into v_row;
  return v_row;
end $$;

-- Take back your entry while the challenge is open and before it is shortlisted.
create or replace function public.challenge_withdraw(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  delete from public.challenge_entries e using public.challenges c
  where e.id = p_entry and e.entrant_id = v_uid and c.id = e.challenge_id and c.status = 'open'
    and e.shortlisted_at is null and e.winner_rank is null;
  if not found then raise exception 'This entry can''t be withdrawn now'; end if;
end $$;

-- Judges put an entry on (or take it off) the shortlist.
create or replace function public.challenge_shortlist(p_entry uuid, p_on boolean) returns public.challenge_entries
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.challenge_entries%rowtype; v_status text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select e.* into v_row from public.challenge_entries e where e.id = p_entry;
  if not found then raise exception 'Entry not found'; end if;
  if not public.challenge_can_judge(v_row.challenge_id) then raise exception 'Only the judges can shortlist'; end if;
  select status into v_status from public.challenges where id = v_row.challenge_id;
  if v_status not in ('open','judging') then raise exception 'This challenge is closed'; end if;
  update public.challenge_entries set shortlisted_at = case when p_on then coalesce(shortlisted_at, now()) else null end
  where id = p_entry returning * into v_row;
  return v_row;
end $$;

-- Judges pick 1 to 3 winners, in order (first is 1st place). Closes the challenge.
create or replace function public.challenge_pick_winners(p_challenge uuid, p_entries uuid[]) returns public.challenges
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_c public.challenges%rowtype; v_n int; i int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_c from public.challenges where id = p_challenge for update;
  if not found then raise exception 'Challenge not found'; end if;
  if not public.challenge_can_judge(p_challenge) then raise exception 'Only the judges can pick winners'; end if;
  if not (v_c.status = 'judging' or (v_c.status = 'open' and now() >= v_c.ends_at)) then
    raise exception 'Winners are picked once entries close';
  end if;
  v_n := coalesce(cardinality(p_entries), 0);
  if v_n < 1 or v_n > 3 then raise exception 'Pick 1 to 3 winners'; end if;
  if (select count(distinct x) from unnest(p_entries) x) <> v_n
     or (select count(*) from public.challenge_entries e where e.challenge_id = p_challenge and e.id = any(p_entries)) <> v_n then
    raise exception 'Winners must be different entries in this challenge';
  end if;
  update public.challenge_entries set winner_rank = null where challenge_id = p_challenge;
  for i in 1..v_n loop
    update public.challenge_entries set winner_rank = i, shortlisted_at = coalesce(shortlisted_at, now())
    where id = p_entries[i];
  end loop;
  update public.challenges set status = 'closed', closed_at = now() where id = p_challenge returning * into v_c;
  return v_c;
end $$;

-- 2. Free curator queue -----------------------------------------------------------------------------------

create table if not exists public.curators (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  note text check (note is null or char_length(note) <= 300),
  genres text[] not null default '{}' check (cardinality(genres) <= 10),
  created_at timestamptz not null default now()
);
comment on table public.curators is 'People who turned on curating themselves. Curators listen to the queue and pick or pass. Free.';
alter table public.curators enable row level security;
drop policy if exists "curators read" on public.curators;
create policy "curators read" on public.curators for select using (true);
drop policy if exists "curators insert own" on public.curators;
create policy "curators insert own" on public.curators for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "curators update own" on public.curators;
create policy "curators update own" on public.curators for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "curators delete own" on public.curators;
create policy "curators delete own" on public.curators for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.is_curator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.curators where user_id = (select auth.uid()));
$$;

create table if not exists public.curator_queue (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create unique index if not exists curator_queue_song_once on public.curator_queue (song_id) where withdrawn_at is null;
create index if not exists curator_queue_sender_idx on public.curator_queue (sender_id, created_at desc);
create index if not exists curator_queue_open_idx on public.curator_queue (created_at) where withdrawn_at is null;

create table if not exists public.curator_picks (
  queue_id uuid not null references public.curator_queue(id) on delete cascade,
  curator_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  verdict text not null check (verdict in ('pick','pass')),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (queue_id, curator_id)
);
create index if not exists curator_picks_song_idx on public.curator_picks (song_id) where verdict = 'pick';
create index if not exists curator_picks_curator_idx on public.curator_picks (curator_id, created_at desc);

alter table public.curator_queue enable row level security;
alter table public.curator_picks enable row level security;
drop policy if exists "curator_queue read" on public.curator_queue;
create policy "curator_queue read" on public.curator_queue for select to authenticated
  using (sender_id = (select auth.uid()) or (select public.is_curator()));
drop policy if exists "curator_picks read" on public.curator_picks;
create policy "curator_picks read" on public.curator_picks for select
  using (verdict = 'pick' or curator_id = (select auth.uid())
         or exists (select 1 from public.curator_queue q where q.id = queue_id and q.sender_id = (select auth.uid())));
-- No insert, update or delete policies on the queue or picks: RPCs only.

-- A song that may go on the radio at all: an active, on-radio, cleared file and a radio-ok tool.
create or replace function public.song_radio_ready(p_song uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.radio_tracks t join public.songs s on s.id = t.song_id
    where t.song_id = p_song and t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok);
$$;

-- How many curator sends this person has left this week (3 a week, free).
create or replace function public.curator_sends_left() returns int
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then 0 else greatest(0, 3 - (
    select count(*)::int from public.curator_queue q
    where q.sender_id = (select auth.uid()) and q.created_at > now() - interval '7 days')) end;
$$;

-- Send one of your own radio-ready songs to the curators.
create or replace function public.curator_send(p_song uuid, p_note text default null) returns public.curator_queue
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.curator_queue%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'You can only send your own songs';
  end if;
  if not public.song_radio_ready(p_song) then
    raise exception 'Only songs that can play on ONUS Radio can go to the curators. Add the song file and confirm it first';
  end if;
  if exists (select 1 from public.curator_queue q where q.song_id = p_song and q.withdrawn_at is null) then
    raise exception 'This song is already with the curators';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:curator_send:' || v_uid::text, 0));
  if public.curator_sends_left() <= 0 then raise exception 'You can send 3 songs a week. Try again in a few days'; end if;
  insert into public.curator_queue (song_id, sender_id, note) values (p_song, v_uid, nullif(btrim(p_note), ''))
  returning * into v_row;
  return v_row;
end $$;

-- Take your song back out of the queue (it still counts toward this week's 3).
create or replace function public.curator_withdraw(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  update public.curator_queue set withdrawn_at = now() where id = p_item and sender_id = v_uid and withdrawn_at is null;
  if not found then raise exception 'Nothing to withdraw'; end if;
end $$;

-- A curator picks or passes a queued song (changing their mind replaces their verdict).
create or replace function public.curator_verdict(p_item uuid, p_verdict text, p_note text default null) returns public.curator_picks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_q public.curator_queue%rowtype; v_row public.curator_picks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not public.is_curator() then raise exception 'Turn on curating first'; end if;
  if p_verdict not in ('pick','pass') then raise exception 'Pick or pass'; end if;
  select * into v_q from public.curator_queue where id = p_item;
  if not found or v_q.withdrawn_at is not null then raise exception 'This song is no longer in the queue'; end if;
  if v_q.sender_id = v_uid then raise exception 'You can''t judge your own song'; end if;
  insert into public.curator_picks (queue_id, curator_id, song_id, verdict, note)
  values (p_item, v_uid, v_q.song_id, p_verdict, nullif(btrim(p_note), ''))
  on conflict (queue_id, curator_id) do update set verdict = excluded.verdict, note = excluded.note, created_at = now()
  returning * into v_row;
  return v_row;
end $$;

-- The curator's queue: open items they have not judged yet, oldest first, never their own.
create or replace function public.curator_queue_next(p_limit int default 20)
returns table (id uuid, song_id uuid, sender_id uuid, note text, created_at timestamptz, pick_count int)
language sql stable security definer set search_path = '' as $$
  select q.id, q.song_id, q.sender_id, q.note, q.created_at,
         (select count(*)::int from public.curator_picks p where p.queue_id = q.id and p.verdict = 'pick')
  from public.curator_queue q
  where public.is_curator() and q.withdrawn_at is null and q.sender_id <> (select auth.uid())
    and not exists (select 1 from public.curator_picks p where p.queue_id = q.id and p.curator_id = (select auth.uid()))
  order by q.created_at
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- 3. Curator Picks radio channel ---------------------------------------------------------------------------

alter table public.radio_channels add column if not exists pool text not null default 'genres';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'radio_channels_pool_check') then
    alter table public.radio_channels add constraint radio_channels_pool_check check (pool in ('genres','curator_picks'));
  end if;
end $$;
comment on column public.radio_channels.pool is 'How the channel fills its pool: genres (match radio_channels.genres, the v1 rule) or curator_picks (songs a curator picked, plus challenge winners).';

-- Songs that belong on Curator Picks: picked by a curator (not withdrawn) or a winner of a closed challenge.
create or replace function public.curator_pick_song(p_song uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.curator_picks p join public.curator_queue q on q.id = p.queue_id
                 where p.song_id = p_song and p.verdict = 'pick' and q.withdrawn_at is null)
      or exists (select 1 from public.challenge_entries e join public.challenges c on c.id = e.challenge_id
                 where e.song_id = p_song and e.winner_rank is not null and c.status = 'closed');
$$;

-- Same rule as before for every 'genres' channel (cleared file, radio-ok tool, genre match); the new pool
-- kind keeps the same radio gate.
create or replace function public.radio_channel_pool(p_channel text)
returns table(track_id uuid, genres text[])
language sql stable security definer set search_path = '' as $$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  where t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok
    and case c.pool
      when 'curator_picks' then public.curator_pick_song(s.id)
      else public.radio_genres_match(s.genres, c.genres) end;
$$;

insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, pool)
values ('picks', 'Curator Picks', 'Songs ONUS curators picked, plus challenge winners', '{}', false, false, 40, 'curator_picks')
on conflict (id) do nothing;

-- 4. Badges and the home feature ----------------------------------------------------------------------------

create or replace view public.profile_badges with (security_invoker = true) as
  select e.entrant_id as profile_id, 'challenge_winner'::text as kind,
         case e.winner_rank when 1 then 'Challenge winner' when 2 then 'Challenge 2nd place' else 'Challenge 3rd place' end as label,
         c.id as challenge_id, c.title as challenge_title, e.winner_rank::int as rank, e.song_id, c.closed_at as awarded_at
  from public.challenge_entries e join public.challenges c on c.id = e.challenge_id
  where e.winner_rank is not null and c.status = 'closed'
  union all
  select u.user_id, 'curator', 'Curator', null, null, null, null, u.created_at from public.curators u;

create or replace view public.home_features with (security_invoker = true) as
  select 'challenge_winner'::text as kind, c.id as challenge_id, c.title as challenge_title, e.winner_rank::int as rank,
         e.song_id, e.entrant_id as profile_id, c.closed_at as featured_at
  from public.challenge_entries e join public.challenges c on c.id = e.challenge_id
  where e.winner_rank is not null and c.status = 'closed' and c.closed_at > now() - interval '14 days';

-- 5. Music videos: YouTube, TikTok, Vimeo ---------------------------------------------------------------------

alter table public.videos alter column youtube_id drop not null;
alter table public.videos add column if not exists provider text not null default 'youtube';
alter table public.videos add column if not exists external_id text;
alter table public.videos add column if not exists song_id uuid references public.songs(id) on delete set null;
alter table public.videos add column if not exists made_with text;
alter table public.videos add column if not exists ai_level text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'videos_provider_check') then
    alter table public.videos add constraint videos_provider_check check (provider in ('youtube','tiktok','vimeo'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'videos_provider_ids') then
    alter table public.videos add constraint videos_provider_ids check (
      (provider = 'youtube' and youtube_id is not null and external_id is null)
      or (provider = 'tiktok' and youtube_id is null and external_id ~ '^[0-9]{10,25}$')
      or (provider = 'vimeo' and youtube_id is null and external_id ~ '^[0-9]{3,15}$'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'videos_made_with_check') then
    alter table public.videos add constraint videos_made_with_check
      check (made_with is null or made_with in ('flow','veo','runway','luma','kling','pika','other','none'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'videos_ai_level_check') then
    alter table public.videos add constraint videos_ai_level_check
      check (ai_level is null or ai_level in ('ai_generated','ai_core','ai_production','no_ai'));
  end if;
end $$;
create index if not exists videos_song_idx on public.videos (song_id) where song_id is not null;
comment on column public.videos.provider is 'youtube (youtube_id), tiktok or vimeo (external_id, digits). Official embed players only.';
comment on column public.videos.made_with is 'Video tool: flow, veo, runway, luma, kling, pika, other, none. Flow, Runway and Luma have no public players; those videos embed from where the creator posted them.';

-- A video can only point at one of its owner's own songs.
create or replace function public.videos_song_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.song_id is not null and not exists (select 1 from public.songs s where s.id = new.song_id and s.owner_id = new.owner_id) then
    raise exception 'A video can only be linked to one of your own songs';
  end if;
  return new;
end $$;
drop trigger if exists videos_song_guard on public.videos;
create trigger videos_song_guard before insert or update of song_id, owner_id on public.videos
for each row execute function public.videos_song_guard();

-- 6. Grants --------------------------------------------------------------------------------------------------

revoke all on function public.challenge_can_judge(uuid), public.challenge_from_top_request(),
  public.challenge_save(uuid, text, text, timestamptz, timestamptz), public.challenge_set_status(uuid, text),
  public.challenge_enter(uuid, uuid, text), public.challenge_withdraw(uuid), public.challenge_shortlist(uuid, boolean),
  public.challenge_pick_winners(uuid, uuid[]), public.is_curator(), public.curator_sends_left(),
  public.curator_send(uuid, text), public.curator_withdraw(uuid), public.curator_verdict(uuid, text, text),
  public.curator_queue_next(int), public.song_radio_ready(uuid), public.curator_pick_song(uuid),
  public.videos_song_guard() from public, anon;
grant execute on function public.challenge_can_judge(uuid), public.challenge_from_top_request(),
  public.challenge_save(uuid, text, text, timestamptz, timestamptz), public.challenge_set_status(uuid, text),
  public.challenge_enter(uuid, uuid, text), public.challenge_withdraw(uuid), public.challenge_shortlist(uuid, boolean),
  public.challenge_pick_winners(uuid, uuid[]), public.is_curator(), public.curator_sends_left(),
  public.curator_send(uuid, text), public.curator_withdraw(uuid), public.curator_verdict(uuid, text, text),
  public.curator_queue_next(int), public.song_radio_ready(uuid) to authenticated;
-- curator_pick_song is used inside radio_channel_pool (security definer, runs as owner); anon listeners reach it that way.
grant select on public.profile_badges, public.home_features to anon, authenticated;
