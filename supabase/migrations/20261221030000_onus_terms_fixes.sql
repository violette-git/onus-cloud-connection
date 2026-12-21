-- Suno terms fixes (Dec 21 2026). See the report "ONUS and Suno's terms of service".
--
-- 1. Cover lookup off: song_cover_claim never hands out a Suno id again, so the worker never fetches
--    a Suno song page. The worker route is also switched off (src/cover/route.ts).
-- 2. Paid plan radio: a song file plays on ONUS Radio and in the car app only once its owner confirms
--    it was downloaded from Suno with a paid plan download (Pro, Premier or Platinum), and that the song
--    is their own (not a remix or extension of someone else's song). Files added before today keep
--    playing for a short grace period (radio_grace_until) so the owner can confirm them.
-- 3. AI hosts: songs.hosts_may_use_lyrics. The radio hosts may read a song's lyrics only when the owner
--    says they wrote them and opts in. Off by default.
-- 4. Imported Suno data: profiles.suno_import_kept_at records the owner's own choice to keep lyrics,
--    styles and covers that ONUS read from Suno before today.
-- 5. Chip-In becomes a request board: pledges are promises to back, stream or share a song (no token
--    numbers), pots count backers, and artists earn ONUS reputation points for filling requests.
--    Points are not money and not Suno credits.
--
-- Rollback: radio and request parts in /mnt/project-files/onus-terms-fixes/ROLLBACK.sql (Suno lookups stay off).

-- ---------------------------------------------------------------- 1. cover lookup off
create or replace function public.song_cover_claim(p_song uuid, p_expires bigint, p_ticket text)
returns text
language plpgsql security definer set search_path = '' as $$
begin
  -- Switched off Dec 21 2026: ONUS no longer reads song pages on suno.com. Artists add covers themselves.
  return null;
end $$;

alter table public.songs add column if not exists cover_from_suno boolean not null default false;
comment on column public.songs.cover_from_suno is 'True when cover_url was read from the song''s Suno page before Dec 21 2026 (the lookup is now off).';
update public.songs set cover_from_suno = true
where cover_url is not null and cover_url ~ '^https://cdn[12]\.suno\.ai/' and not cover_from_suno;

-- ---------------------------------------------------------------- 2. paid plan radio
alter table public.radio_tracks add column if not exists suno_plan text;
alter table public.radio_tracks add column if not exists paid_download_confirmed_at timestamptz;
alter table public.radio_tracks add column if not exists radio_grace_until timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'radio_tracks_suno_plan_check') then
    alter table public.radio_tracks add constraint radio_tracks_suno_plan_check
      check (suno_plan is null or suno_plan in ('pro','premier','platinum'));
  end if;
end $$;
comment on column public.radio_tracks.suno_plan is 'The paid Suno plan the owner says this file was downloaded on: pro, premier or platinum.';
comment on column public.radio_tracks.paid_download_confirmed_at is 'When the owner confirmed this file is their own song, downloaded from Suno with a paid plan download (not a trial download, recording or someone else''s remix).';
comment on column public.radio_tracks.radio_grace_until is 'Files added before Dec 21 2026 keep playing until this time so the owner can confirm them.';

update public.radio_tracks set radio_grace_until = '2027-01-04 06:00:00+00'
where paid_download_confirmed_at is null and radio_grace_until is null and status <> 'removed';

create or replace function public.radio_track_cleared(p_track public.radio_tracks) returns boolean
language sql stable set search_path = '' as $$
  select p_track.paid_download_confirmed_at is not null
      or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now());
$$;
grant execute on function public.radio_track_cleared(public.radio_tracks) to anon, authenticated;

-- The radio pool only takes cleared files.
create or replace function public.radio_channel_pool(p_channel text)
returns table(track_id uuid, genres text[])
language sql stable security definer set search_path = '' as $$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  where t.status = 'active' and t.on_radio and public.radio_track_cleared(t)
    and public.radio_genres_match(s.genres, c.genres);
$$;

-- The car app's lists only take cleared files (same rule; rewrite the live definition in place).
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.car_songs(text,text,integer)'::regprocedure);
  if position('radio_track_cleared' in v_def) = 0 then
    v_def := replace(v_def, 't.status = ''active''', 't.status = ''active'' and public.radio_track_cleared(t)');
    execute v_def;
  end if;
end $$;

-- The owner confirms one file (or every file of theirs) was a paid plan download of their own song.
create or replace function public.song_file_confirm(p_track uuid, p_plan text)
returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_plan is null or p_plan not in ('pro','premier','platinum') then
    raise exception 'Pick the paid Suno plan you downloaded this file on: Pro, Premier or Platinum';
  end if;
  select * into v_row from public.radio_tracks where id = p_track for update;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can confirm it'; end if;
  if v_row.status = 'removed' then raise exception 'This song file was removed'; end if;
  update public.radio_tracks
  set suno_plan = p_plan, paid_download_confirmed_at = now(), radio_grace_until = null
  where id = p_track returning * into v_row;
  return v_row;
end $$;

create or replace function public.song_file_confirm_all(p_plan text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_plan is null or p_plan not in ('pro','premier','platinum') then
    raise exception 'Pick the paid Suno plan you downloaded these files on: Pro, Premier or Platinum';
  end if;
  update public.radio_tracks
  set suno_plan = p_plan, paid_download_confirmed_at = now(), radio_grace_until = null
  where uploader_id = v_uid and status <> 'removed' and paid_download_confirmed_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.song_file_confirm(uuid, text) from public, anon;
revoke all on function public.song_file_confirm_all(text) from public, anon;
grant execute on function public.song_file_confirm(uuid, text) to authenticated;
grant execute on function public.song_file_confirm_all(text) to authenticated;

-- ---------------------------------------------------------------- 3. AI hosts opt-in
alter table public.songs add column if not exists hosts_may_use_lyrics boolean not null default false;
comment on column public.songs.hosts_may_use_lyrics is 'The owner says they wrote these lyrics and lets the ONUS Radio AI hosts read them to talk about the song. Off by default. Hosts must not use lyrics when false.';

-- ---------------------------------------------------------------- 4. imported Suno data
alter table public.profiles add column if not exists suno_import_kept_at timestamptz;
comment on column public.profiles.suno_import_kept_at is 'When the owner chose to keep the lyrics, styles and covers ONUS read from Suno for their songs before Dec 21 2026.';

-- profiles rows are readable by everyone and the owner updates their own row; this column only says when.
create or replace function public.suno_import_keep() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_at timestamptz := now();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  update public.profiles set suno_import_kept_at = v_at where id = v_uid;
  return v_at;
end $$;
revoke all on function public.suno_import_keep() from public, anon;
grant execute on function public.suno_import_keep() to authenticated;

-- ---------------------------------------------------------------- 5. request board (Chip-In reworked)
-- Nobody has made a request or pledge yet (0 rows on Dec 21), so the token columns are simply retired.
alter table public.pledges alter column tokens drop not null;
alter table public.pledges drop constraint if exists pledges_tokens_check;
alter table public.pledges add column if not exists will_stream boolean not null default false;
alter table public.pledges add column if not exists will_share boolean not null default false;
comment on table public.pledges is 'Request board backers: someone backs a song request, and can promise to stream it and share it once it is made. No money and no Suno credits.';
comment on column public.pledges.tokens is 'Retired Dec 21 2026 (song tokens can''t move between Suno accounts). Always null.';
update public.pledges set tokens = null where tokens is not null;

create or replace function public.pledges_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  new.memory := nullif(btrim(new.memory), '');
  new.tokens := null;
  if current_user in ('authenticated','anon') then
    if tg_op = 'UPDATE' then new.request_id := old.request_id; new.user_id := old.user_id; new.created_at := old.created_at;
    else new.created_at := now(); end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

alter table public.request_pots alter column goal_tokens drop not null;
alter table public.request_pots drop constraint if exists request_pots_goal_tokens_check;
alter table public.request_pots add column if not exists goal_backers integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'request_pots_goal_backers_check') then
    alter table public.request_pots add constraint request_pots_goal_backers_check check (goal_backers is null or (goal_backers > 0 and goal_backers <= 10000));
  end if;
end $$;
comment on table public.request_pots is 'Request board backing on a song request: how many people the requester hopes will back it. No money and no Suno credits.';
comment on column public.request_pots.goal_tokens is 'Retired Dec 21 2026. Always null.';
update public.request_pots set goal_tokens = null where goal_tokens is not null;

alter table public.request_pitches drop constraint if exists request_pitches_price_tokens_check;
alter table public.request_pitches add constraint request_pitches_price_tokens_check check (price_tokens is null);
comment on column public.request_pitches.price_tokens is 'Retired Dec 21 2026: artists claim requests, they don''t set a price. Always null.';
alter table public.song_requests drop constraint if exists song_requests_budget_tokens_check;
alter table public.song_requests add constraint song_requests_budget_tokens_check check (budget_tokens is null);
comment on column public.song_requests.budget_tokens is 'Retired Dec 21 2026. Always null.';

drop view if exists public.request_pot_progress;
-- Same as before (runs as its owner), so counts are public while each pledge stays private to its parties.
create view public.request_pot_progress as
select p.request_id,
  p.goal_backers,
  p.deadline,
  p.pledge_count as backer_count,
  (select count(*)::int from public.pledges x where x.request_id = p.request_id and x.will_stream) as stream_count,
  (select count(*)::int from public.pledges x where x.request_id = p.request_id and x.will_share) as share_count,
  case when p.goal_backers is null then null else round(100.0 * p.pledge_count / p.goal_backers, 1) end as percent_of_goal,
  (p.closed_at is null and (p.deadline is null or p.deadline > now()) and r.status in ('open','in_progress')) as is_open,
  p.closed_at,
  p.created_at
from public.request_pots p
join public.song_requests r on r.id = p.request_id;
grant select on public.request_pot_progress to anon, authenticated;

-- Reputation points: ONUS-only score for artists who fill requests.
create table if not exists public.reputation_points (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid references public.song_requests(id) on delete set null,
  points integer not null check (points > 0 and points <= 1000),
  reason text not null check (reason in ('filled_request','backed_request_bonus')),
  created_at timestamptz not null default now(),
  unique (user_id, request_id, reason)
);
comment on table public.reputation_points is 'ONUS reputation points. Earned by filling song requests. Not money, not Suno credits, can''t be bought, sold or traded.';
alter table public.reputation_points enable row level security;
drop policy if exists "reputation_points read" on public.reputation_points;
create policy "reputation_points read" on public.reputation_points for select using (true);
revoke all on public.reputation_points from anon, authenticated;
grant select on public.reputation_points to anon, authenticated;

create or replace view public.profile_points with (security_invoker = true) as
select user_id, sum(points)::int as points, count(*) filter (where reason = 'filled_request')::int as requests_filled
from public.reputation_points group by user_id;
grant select on public.profile_points to anon, authenticated;

-- When a request is delivered: the artist gets 10 points plus 2 per backer (up to 60 more).
create or replace function public.trg_request_points() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_backers int;
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered'
     and new.creator_id is not null and new.creator_id <> new.requester_id then
    select count(*) into v_backers from public.pledges where request_id = new.id and user_id <> new.creator_id;
    insert into public.reputation_points (user_id, request_id, points, reason)
    values (new.creator_id, new.id, 10 + least(60, 2 * v_backers), 'filled_request')
    on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists request_points on public.song_requests;
create trigger request_points after update of status on public.song_requests
  for each row execute function public.trg_request_points();
revoke all on function public.trg_request_points() from public, anon, authenticated;
