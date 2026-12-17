-- ONUS profile extras: Featured section, free profile color, Collaborators list.
-- Additive only: one new table, one new column, one view, three functions. Nothing is dropped or renamed.
-- Conventions follow onus_ideas_1_8: RLS on every table, (select auth.uid()) in policies, security invoker
-- views and functions, search_path = '' on every function, least-privilege grants on top of RLS.
--
-- Checked live before writing (read only): songs and videos are readable by everyone (no private or
-- sealed state on those tables); sealed songs live in public.seals, which only the creator can read and
-- which this migration never touches. The featured view runs as the viewer, so if songs or videos ever
-- get a private state enforced by RLS, featured items hide with it.

-- =====================================================================
-- 1. Featured section: up to 6 of the owner's own songs and videos, in their order
-- =====================================================================
create table public.profile_features (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid references public.songs(id) on delete cascade,
  video_id uuid references public.videos(id) on delete cascade,
  position smallint not null check (position between 1 and 6),
  created_at timestamptz not null default now(),
  constraint profile_features_one_item check ((song_id is null) <> (video_id is null)),
  constraint profile_features_position_uq unique (profile_id, position),
  constraint profile_features_song_uq unique (profile_id, song_id),
  constraint profile_features_video_uq unique (profile_id, video_id)
);
comment on table public.profile_features is 'Featured section at the top of a profile: up to 6 of the owner''s own songs and videos. position 1 to 6 is the order the owner chose. Written through set_profile_features().';
create index profile_features_song_idx on public.profile_features(song_id);
create index profile_features_video_idx on public.profile_features(video_id);

-- Only your own songs and videos, always (also for rows written outside the API, like the backfill below).
create or replace function public.profile_features_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.song_id is not null and not exists (select 1 from public.songs s where s.id = new.song_id and s.owner_id = new.profile_id) then
    raise exception 'You can only feature your own songs';
  end if;
  if new.video_id is not null and not exists (select 1 from public.videos v where v.id = new.video_id and v.owner_id = new.profile_id) then
    raise exception 'You can only feature your own videos';
  end if;
  if current_user in ('authenticated','anon') then
    if tg_op = 'UPDATE' then
      new.id := old.id; new.profile_id := old.profile_id; new.created_at := old.created_at;
    else
      new.created_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger profile_features_guard before insert or update on public.profile_features
  for each row execute function public.profile_features_guard();

alter table public.profile_features enable row level security;
create policy "profile_features read" on public.profile_features for select using (true);
create policy "profile_features insert own" on public.profile_features for insert to authenticated
  with check (profile_id = (select auth.uid()));
create policy "profile_features update own" on public.profile_features for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "profile_features delete own" on public.profile_features for delete to authenticated
  using (profile_id = (select auth.uid()));

-- What a profile shows. Runs as the viewer: an item the viewer may not read (songs or videos RLS)
-- drops out instead of showing a blank.
create view public.profile_featured with (security_invoker = true) as
  select f.id as feature_id, f.profile_id, f.position,
    case when f.song_id is not null then 'song' else 'video' end as kind,
    f.song_id, f.video_id,
    coalesce(s.title, v.title) as title,
    s.suno_url, s.suno_song_id, s.description, s.genres, v.youtube_id,
    coalesce(s.created_at, v.created_at) as item_created_at
  from public.profile_features f
  left join public.songs s on s.id = f.song_id
  left join public.videos v on v.id = f.video_id
  where (f.song_id is not null and s.id is not null) or (f.video_id is not null and v.id is not null);

-- Replace the caller's whole featured list in one step, in the order given:
-- p_items = [{"kind":"song","id":"..."}, {"kind":"video","id":"..."}, ...], at most 6.
-- Also keeps the older profiles.pinned_song_id in step (the first featured song, or none),
-- so anything that still reads the pinned song sees the same choice.
create or replace function public.set_profile_features(p_items jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'Sign in to change your featured items'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Send a list of items'; end if;
  v_n := jsonb_array_length(p_items);
  if v_n > 6 then raise exception 'You can feature up to 6 items'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where jsonb_typeof(e) <> 'object'
       or coalesce(e->>'kind', '') not in ('song','video')
       or coalesce(e->>'id', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  ) then
    raise exception 'Each item needs a kind (song or video) and an id';
  end if;
  if (select count(distinct (e->>'kind') || lower(e->>'id')) from jsonb_array_elements(p_items) e) <> v_n then
    raise exception 'Each item can only be featured once';
  end if;

  delete from public.profile_features where profile_id = v_uid;
  insert into public.profile_features (profile_id, song_id, video_id, position)
  select v_uid,
    case when t.e->>'kind' = 'song' then (t.e->>'id')::uuid end,
    case when t.e->>'kind' = 'video' then (t.e->>'id')::uuid end,
    t.o::smallint
  from jsonb_array_elements(p_items) with ordinality as t(e, o);

  update public.profiles p set pinned_song_id = (
    select f.song_id from public.profile_features f
    where f.profile_id = v_uid and f.song_id is not null order by f.position limit 1)
  where p.id = v_uid and p.pinned_song_id is distinct from (
    select f.song_id from public.profile_features f
    where f.profile_id = v_uid and f.song_id is not null order by f.position limit 1);
  return v_n;
end $$;

-- Fold the existing pinned song in as featured item 1. The column stays.
insert into public.profile_features (profile_id, song_id, position)
select p.id, p.pinned_song_id, 1
from public.profiles p
join public.songs s on s.id = p.pinned_song_id and s.owner_id = p.id
on conflict do nothing;

-- =====================================================================
-- 2. Free profile color: any hex color, next to the presets
-- =====================================================================
alter table public.profiles add column accent_custom text;
alter table public.profiles add constraint profiles_accent_custom_check
  check (accent_custom is null or accent_custom ~ '^#[0-9a-f]{6}$');
comment on column public.profiles.accent_custom is 'Optional custom profile color as #rrggbb (lowercase). When set it wins over accent. The app works out a readable text shade from it (4.5:1 or better on every ONUS surface), so the stored color itself may be dark.';

-- =====================================================================
-- 3. Collaborators: people this person has actually made something with
-- =====================================================================
-- Only relationships both people took part in, and only public ones:
--   request    a request with a picked creator that was delivered or completed (requester and creator)
--   relay      a revealed prompt relay: everyone who wrote a piece of it or finished it
--   song_link  a confirmed family tree link between two different people's songs (the parent's creator said yes)
-- Not counted: collab replies (no acceptance step exists), pitches (private to the two people),
-- pending or declined links, unrevealed relays, seals (private to the creator).
-- Runs as the caller, so table RLS still applies on top of these filters.
create or replace function public.profile_collaborators(p_profile uuid)
returns table (
  collaborator_id uuid, handle text, display_name text, avatar_url text, bio text, genres text[],
  open_to_requests boolean, open_to_collabs boolean,
  request_count integer, relay_count integer, song_link_count integer, last_worked_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  with edges as (
    select case when r.requester_id = p_profile then r.creator_id else r.requester_id end as other,
           'request'::text as kind, r.id as ref_id, r.updated_at as at
    from public.song_requests r
    where r.creator_id is not null
      and r.status in ('delivered','completed')
      and (r.requester_id = p_profile or r.creator_id = p_profile)
    union all
    select x.uid, 'relay', rl.id, coalesce(rl.revealed_at, rl.finished_at, rl.created_at)
    from public.relays rl
    cross join lateral (
      select rp.user_id as uid from public.relay_pieces rp where rp.relay_id = rl.id and rp.user_id is not null
      union
      select rl.finisher_id where rl.finisher_id is not null
    ) x
    where rl.status = 'revealed'
      and (rl.finisher_id = p_profile
           or exists (select 1 from public.relay_pieces mine where mine.relay_id = rl.id and mine.user_id = p_profile))
    union all
    select case when c.owner_id = p_profile then pa.owner_id else c.owner_id end, 'song_link', l.id, coalesce(l.decided_at, l.created_at)
    from public.song_links l
    join public.songs c on c.id = l.child_song_id
    join public.songs pa on pa.id = l.parent_song_id
    where l.status = 'confirmed'
      and c.owner_id <> pa.owner_id
      and (c.owner_id = p_profile or pa.owner_id = p_profile)
  )
  select pr.id, pr.handle::text, pr.display_name, pr.avatar_url, pr.bio, pr.genres,
    pr.open_to_requests, pr.open_to_collabs,
    (count(distinct e.ref_id) filter (where e.kind = 'request'))::int,
    (count(distinct e.ref_id) filter (where e.kind = 'relay'))::int,
    (count(distinct e.ref_id) filter (where e.kind = 'song_link'))::int,
    max(e.at)
  from edges e
  join public.profiles pr on pr.id = e.other
  where e.other is not null and e.other <> p_profile
  group by pr.id
  order by max(e.at) desc, pr.handle
  limit 200;
$$;

-- Indexes the collaborator lookup leans on. Checked live: song_requests had no index on requester_id or
-- creator_id; relay_pieces already has relay_pieces_user_idx (user_id), so nothing is added there.
create index if not exists song_requests_creator_status_idx on public.song_requests(creator_id, status);
create index if not exists song_requests_requester_status_idx on public.song_requests(requester_id, status);

-- =====================================================================
-- Privileges (least privilege on top of RLS)
-- =====================================================================
revoke insert, update, delete, truncate, references, trigger on public.profile_features from anon;
-- writes go through set_profile_features() (security invoker: needs insert and delete, never update)
revoke update, truncate, references, trigger on public.profile_features from authenticated;
revoke insert, update, delete, truncate, references, trigger on public.profile_featured from anon, authenticated;
grant select on public.profile_features, public.profile_featured to anon, authenticated;
grant update (accent_custom) on public.profiles to authenticated;

revoke all on function public.profile_features_guard() from public, anon, authenticated;
revoke all on function public.set_profile_features(jsonb) from public, anon;
grant execute on function public.set_profile_features(jsonb) to authenticated;
revoke all on function public.profile_collaborators(uuid) from public;
grant execute on function public.profile_collaborators(uuid) to anon, authenticated;
