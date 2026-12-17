-- ONUS ideas 1-8: Family Tree, Prompt Recipes, Take Lineup, Happy Accident Vault,
-- Prompt Detective, Sealed Song, Chip-In Requests, Prompt Relay.
-- Conventions follow onus_core / onus_social: RLS on every table, (select auth.uid()) in policies,
-- security invoker views, guard triggers that freeze server-owned columns for the API roles,
-- SECURITY DEFINER only where a rule cannot be expressed with RLS (all with search_path = '').

-- =====================================================================
-- Shared helpers
-- =====================================================================

-- Lowercased Suno song uuid from a suno.com/song/<uuid> link.
create or replace function public.suno_song_id(p_url text) returns text
language sql immutable set search_path = '' as $$
  select lower(substring(p_url from 'song/([0-9a-fA-F-]{36})'));
$$;

-- Tags compared case-insensitively and trimmed, duplicates and blanks removed.
create or replace function public.norm_tags(p_tags text[]) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select distinct lower(btrim(t)) from unnest(coalesce(p_tags, '{}'::text[])) t
    where btrim(t) <> '' order by 1), '{}'::text[]);
$$;

create type public.song_link_kind as enum ('remix','cover','prompt_fork','inspired_by','answered_request','from_collab');
create type public.song_link_status as enum ('pending','confirmed','declined');
create type public.lineup_status as enum ('open','closed');
create type public.accident_kind as enum ('key_change','stray_ad_lib','surprise_instrument','genre_swerve','vocal_glitch','lyric_twist','other');
create type public.accident_verdict as enum ('on_purpose','pure_accident');
create type public.case_status as enum ('open','revealed');
create type public.relay_status as enum ('gathering','finished','revealed');
create type public.relay_piece_kind as enum ('style_tag','lyric_line','section_tag');

-- =====================================================================
-- 1. Family Tree
-- =====================================================================
create table public.song_links (
  id uuid primary key default gen_random_uuid(),
  child_song_id uuid not null references public.songs(id) on delete cascade,
  parent_song_id uuid references public.songs(id) on delete cascade,
  parent_suno_url text check (parent_suno_url is null or parent_suno_url ~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}'),
  kind public.song_link_kind not null,
  request_id uuid references public.song_requests(id) on delete set null,
  collab_id uuid references public.collab_posts(id) on delete set null,
  note text check (note is null or char_length(note) <= 300),
  status public.song_link_status not null default 'pending',
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((parent_song_id is null) <> (parent_suno_url is null)),
  check (parent_song_id is distinct from child_song_id)
);
comment on table public.song_links is 'Family Tree: the child song''s creator names a parent (an ONUS song or an outside Suno link); the parent song''s creator confirms or declines. Links to outside Suno songs have no one on ONUS to confirm them and are stored as confirmed claims by the child''s creator.';
create unique index song_links_pair_uq on public.song_links(child_song_id, parent_song_id);
create unique index song_links_url_uq on public.song_links(child_song_id, lower(parent_suno_url)) where parent_suno_url is not null;
create index song_links_parent_idx on public.song_links(parent_song_id);
create index song_links_created_by_idx on public.song_links(created_by);
create index song_links_request_idx on public.song_links(request_id);
create index song_links_collab_idx on public.song_links(collab_id);

create or replace function public.song_links_guard() returns trigger language plpgsql set search_path = '' as $$
declare v_parent_owner uuid; v_found uuid;
begin
  if tg_op = 'INSERT' then
    if new.kind = 'answered_request' and new.request_id is null then raise exception 'Pick the request this song answered'; end if;
    if new.kind = 'from_collab' and new.collab_id is null then raise exception 'Pick the collab this song came from'; end if;
    -- an outside link that is really an ONUS song becomes a normal link
    if new.parent_suno_url is not null then
      select s.id into v_found from public.songs s
      where s.suno_song_id = public.suno_song_id(new.parent_suno_url) and s.id <> new.child_song_id
      order by s.created_at limit 1;
      if v_found is not null then new.parent_song_id := v_found; new.parent_suno_url := null; end if;
    end if;
    if new.request_id is not null and not exists (
      select 1 from public.song_requests r where r.id = new.request_id and (r.creator_id = new.created_by or r.requester_id = new.created_by)) then
      raise exception 'You can only link a request you made or answered';
    end if;
    if new.collab_id is not null and not exists (
      select 1 from public.collab_posts c where c.id = new.collab_id and c.author_id = new.created_by)
      and not exists (select 1 from public.collab_replies cr where cr.post_id = new.collab_id and cr.author_id = new.created_by) then
      raise exception 'You can only link a collab you posted or replied to';
    end if;
    if current_user in ('authenticated','anon') then
      select owner_id into v_parent_owner from public.songs where id = new.parent_song_id;
      if new.parent_song_id is null or v_parent_owner = new.created_by then
        new.status := 'confirmed'; new.decided_at := now();
      else
        new.status := 'pending'; new.decided_at := null;
      end if;
      new.created_at := now();
    end if;
  elsif current_user in ('authenticated','anon') then
    -- only the decision can change, and only once
    if old.status <> 'pending' then raise exception 'This link was already answered'; end if;
    new.id := old.id; new.child_song_id := old.child_song_id; new.parent_song_id := old.parent_song_id;
    new.parent_suno_url := old.parent_suno_url; new.kind := old.kind; new.request_id := old.request_id;
    new.collab_id := old.collab_id; new.note := old.note; new.created_by := old.created_by; new.created_at := old.created_at;
    new.decided_at := case when new.status <> old.status then now() else old.decided_at end;
  end if;
  return new;
end $$;
create trigger song_links_guard before insert or update on public.song_links for each row execute function public.song_links_guard();

alter table public.song_links enable row level security;
create policy "song_links read" on public.song_links for select using (
  status = 'confirmed' or created_by = (select auth.uid())
  or exists (select 1 from public.songs s where s.id = parent_song_id and s.owner_id = (select auth.uid())));
create policy "song_links propose" on public.song_links for insert to authenticated with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.songs s where s.id = child_song_id and s.owner_id = (select auth.uid())));
create policy "song_links parent decides" on public.song_links for update to authenticated
  using (status = 'pending' and exists (select 1 from public.songs s where s.id = parent_song_id and s.owner_id = (select auth.uid())))
  with check (status in ('confirmed','declined'));
create policy "song_links delete" on public.song_links for delete to authenticated using (
  created_by = (select auth.uid())
  or exists (select 1 from public.songs s where s.id = parent_song_id and s.owner_id = (select auth.uid())));

create or replace function public.respond_song_link(p_link uuid, p_accept boolean) returns public.song_link_status
language plpgsql security invoker set search_path = '' as $$
declare v public.song_link_status;
begin
  update public.song_links set status = case when p_accept then 'confirmed'::public.song_link_status else 'declined'::public.song_link_status end
  where id = p_link and status = 'pending' returning status into v;
  if v is null then raise exception 'This link is not waiting on you'; end if;
  return v;
end $$;

-- Ancestors (generation -1, -2, ...) and descendants (1, 2, ...). Runs as the caller, so RLS shows
-- confirmed links to everyone and pending ones only to the two creators; declined links are left out.
create or replace function public.song_family(p_song uuid, p_depth int default 4)
returns table (link_id uuid, child_song_id uuid, parent_song_id uuid, parent_suno_url text,
               kind public.song_link_kind, status public.song_link_status, generation int)
language sql stable security invoker set search_path = '' as $$
  with recursive
  lim as (select least(greatest(coalesce(p_depth, 4), 1), 8) as n),
  up as (
    select l.id, l.child_song_id, l.parent_song_id, l.parent_suno_url, l.kind, l.status, -1 as generation,
           array[l.child_song_id] as path
    from public.song_links l where l.child_song_id = p_song and l.status <> 'declined'
    union all
    select l.id, l.child_song_id, l.parent_song_id, l.parent_suno_url, l.kind, l.status, up.generation - 1,
           up.path || l.child_song_id
    from up join public.song_links l on l.child_song_id = up.parent_song_id
    where l.status <> 'declined' and -up.generation < (select n from lim)
      and not (l.child_song_id = any(up.path))
  ),
  down as (
    select l.id, l.child_song_id, l.parent_song_id, l.parent_suno_url, l.kind, l.status, 1 as generation,
           array[l.parent_song_id] as path
    from public.song_links l where l.parent_song_id = p_song and l.status <> 'declined'
    union all
    select l.id, l.child_song_id, l.parent_song_id, l.parent_suno_url, l.kind, l.status, down.generation + 1,
           down.path || l.parent_song_id
    from down join public.song_links l on l.parent_song_id = down.child_song_id
    where l.status <> 'declined' and down.generation < (select n from lim)
      and not (l.parent_song_id = any(down.path))
  )
  select id, child_song_id, parent_song_id, parent_suno_url, kind, status, generation from up
  union all
  select id, child_song_id, parent_song_id, parent_suno_url, kind, status, generation from down;
$$;

-- =====================================================================
-- 2. Prompt Recipes
-- =====================================================================
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  style_prompt text not null check (char_length(style_prompt) between 1 and 1000),
  structure_tags text[] not null default '{}' check (cardinality(structure_tags) <= 40),
  notes text check (notes is null or char_length(notes) <= 2000),
  source_song_id uuid references public.songs(id) on delete set null,
  share_lyrics boolean not null default false,
  lyrics text check (lyrics is null or char_length(lyrics) <= 10000),
  parent_recipe_id uuid references public.recipes(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (share_lyrics or lyrics is null),
  check (parent_recipe_id is distinct from id)
);
comment on column public.recipes.lyrics is 'Only stored when the author opts in with share_lyrics. Forks never copy lyrics.';
create index recipes_author_idx on public.recipes(author_id, created_at desc);
create index recipes_parent_idx on public.recipes(parent_recipe_id);
create index recipes_source_song_idx on public.recipes(source_song_id);
create index recipes_created_idx on public.recipes(created_at desc);

create or replace function public.recipes_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.share_lyrics then new.lyrics := null; end if;
  if current_user in ('authenticated','anon') then
    if tg_op = 'UPDATE' then
      new.author_id := old.author_id; new.parent_recipe_id := old.parent_recipe_id; new.created_at := old.created_at;
      if new.source_song_id is not distinct from old.source_song_id then
        new.updated_at := now();
        return new;
      end if;
    else
      new.created_at := now();
    end if;
    new.updated_at := now();
    if new.source_song_id is not null
       and not exists (select 1 from public.songs s where s.id = new.source_song_id and s.owner_id = new.author_id) then
      raise exception 'The source song must be one of your own songs';
    end if;
  end if;
  return new;
end $$;
create trigger recipes_guard before insert or update on public.recipes for each row execute function public.recipes_guard();

create table public.recipe_songs (
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  added_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (recipe_id, song_id)
);
comment on table public.recipe_songs is 'Songs made from a recipe. Each row credits the recipe author; the count is the recipe''s yield.';
create index recipe_songs_song_idx on public.recipe_songs(song_id);
create index recipe_songs_added_by_idx on public.recipe_songs(added_by);

alter table public.recipes enable row level security;
alter table public.recipe_songs enable row level security;
create policy "recipes read" on public.recipes for select using (true);
create policy "recipes insert own" on public.recipes for insert to authenticated with check (author_id = (select auth.uid()));
create policy "recipes update own" on public.recipes for update to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "recipes delete own" on public.recipes for delete to authenticated using (author_id = (select auth.uid()));
create policy "recipe_songs read" on public.recipe_songs for select using (true);
create policy "recipe_songs add own song" on public.recipe_songs for insert to authenticated with check (
  added_by = (select auth.uid()) and exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())));
create policy "recipe_songs remove own" on public.recipe_songs for delete to authenticated using (added_by = (select auth.uid()));

create view public.recipe_stats with (security_invoker = true) as
  select r.id as recipe_id,
    (select count(*) from public.recipe_songs rs where rs.recipe_id = r.id)::int as yield_count,
    (select count(*) from public.recipes f where f.parent_recipe_id = r.id)::int as fork_count
  from public.recipes r;

create view public.recipe_fork_diffs with (security_invoker = true) as
  select c.id as fork_id, p.id as parent_id, c.author_id as fork_author_id, p.author_id as parent_author_id,
    p.title as parent_title, c.title as fork_title,
    p.style_prompt as parent_style_prompt, c.style_prompt as fork_style_prompt,
    (c.style_prompt is distinct from p.style_prompt) as style_changed,
    p.structure_tags as parent_structure_tags, c.structure_tags as fork_structure_tags,
    coalesce(array(select t from unnest(public.norm_tags(c.structure_tags)) t except select u from unnest(public.norm_tags(p.structure_tags)) u order by 1), '{}'::text[]) as tags_added,
    coalesce(array(select u from unnest(public.norm_tags(p.structure_tags)) u except select t from unnest(public.norm_tags(c.structure_tags)) t order by 1), '{}'::text[]) as tags_removed,
    p.notes as parent_notes, c.notes as fork_notes,
    (c.notes is distinct from p.notes) as notes_changed,
    c.created_at as forked_at
  from public.recipes c join public.recipes p on p.id = c.parent_recipe_id;

create or replace function public.fork_recipe(p_recipe uuid, p_title text default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to fork a recipe'; end if;
  insert into public.recipes (author_id, title, style_prompt, structure_tags, notes, parent_recipe_id)
  select auth.uid(), left(coalesce(nullif(btrim(p_title), ''), 'Fork of ' || r.title), 90), r.style_prompt, r.structure_tags, r.notes, r.id
  from public.recipes r where r.id = p_recipe
  returning id into v_id;
  if v_id is null then raise exception 'Recipe not found'; end if;
  return v_id;
end $$;

-- =====================================================================
-- 3. Take Lineup
-- =====================================================================
create table public.lineups (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 90),
  prompt text not null check (char_length(prompt) between 1 and 1000),
  status public.lineup_status not null default 'open',
  closes_at timestamptz,
  winner_take_id uuid,
  song_id uuid references public.songs(id) on delete set null,
  vote_count int not null default 0,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index lineups_creator_idx on public.lineups(creator_id, created_at desc);
create index lineups_status_idx on public.lineups(status, created_at desc);
create index lineups_song_idx on public.lineups(song_id);
create index lineups_winner_idx on public.lineups(winner_take_id);

create table public.lineup_takes (
  id uuid primary key default gen_random_uuid(),
  lineup_id uuid not null references public.lineups(id) on delete cascade,
  suno_url text not null check (suno_url ~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}'),
  label text check (label is null or char_length(label) <= 60),
  position smallint not null check (position between 1 and 4),
  created_at timestamptz not null default now(),
  unique (lineup_id, position),
  unique (lineup_id, suno_url),
  unique (id, lineup_id)
);
comment on column public.lineup_takes.label is 'The creator''s own name for the take. Hidden from listeners until the lineup closes.';
alter table public.lineups add constraint lineups_winner_take_id_fkey foreign key (winner_take_id) references public.lineup_takes(id) on delete set null;

create table public.lineup_votes (
  lineup_id uuid not null references public.lineups(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  take_id uuid not null,
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (lineup_id, voter_id),
  foreign key (take_id, lineup_id) references public.lineup_takes(id, lineup_id) on delete cascade
);
create index lineup_votes_take_idx on public.lineup_votes(take_id, lineup_id);
create index lineup_votes_voter_idx on public.lineup_votes(voter_id);

create or replace function public.lineups_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.status := 'open'; new.winner_take_id := null; new.song_id := null; new.closed_at := null;
      new.vote_count := 0; new.created_at := now();
      if new.closes_at is not null and new.closes_at <= now() then raise exception 'Pick a closing time in the future'; end if;
    else
      if old.status = 'closed' then raise exception 'This lineup is closed'; end if;
      new.creator_id := old.creator_id; new.status := old.status; new.winner_take_id := old.winner_take_id;
      new.song_id := old.song_id; new.closed_at := old.closed_at; new.vote_count := old.vote_count; new.created_at := old.created_at;
      if new.closes_at is not null and new.closes_at <= now() and new.closes_at is distinct from old.closes_at then
        raise exception 'Pick a closing time in the future';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger lineups_guard before insert or update on public.lineups for each row execute function public.lineups_guard();

create or replace function public.lineup_votes_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'UPDATE' then
      new.lineup_id := old.lineup_id; new.voter_id := old.voter_id; new.created_at := old.created_at;
    else
      new.created_at := now();
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger lineup_votes_guard before insert or update on public.lineup_votes for each row execute function public.lineup_votes_guard();

-- total vote count (not per take) so the creator knows people voted
create or replace function public.lineup_votes_count() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.lineups set vote_count = vote_count + 1 where id = new.lineup_id;
  elsif tg_op = 'DELETE' then update public.lineups set vote_count = greatest(vote_count - 1, 0) where id = old.lineup_id;
  end if;
  return null;
end $$;
create trigger lineup_votes_count after insert or delete on public.lineup_votes for each row execute function public.lineup_votes_count();

alter table public.lineups enable row level security;
alter table public.lineup_takes enable row level security;
alter table public.lineup_votes enable row level security;
create policy "lineups read" on public.lineups for select using (true);
create policy "lineups insert own" on public.lineups for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "lineups update own" on public.lineups for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "lineups delete own" on public.lineups for delete to authenticated using (creator_id = (select auth.uid()));
-- listeners get takes through lineup_ballot() until the lineup closes
create policy "lineup_takes read" on public.lineup_takes for select using (
  exists (select 1 from public.lineups l where l.id = lineup_id and (l.status = 'closed' or l.creator_id = (select auth.uid()))));
create policy "lineup_takes insert" on public.lineup_takes for insert to authenticated with check (
  exists (select 1 from public.lineups l where l.id = lineup_id and l.creator_id = (select auth.uid()) and l.status = 'open' and l.vote_count = 0));
create policy "lineup_takes update" on public.lineup_takes for update to authenticated
  using (exists (select 1 from public.lineups l where l.id = lineup_id and l.creator_id = (select auth.uid()) and l.status = 'open' and l.vote_count = 0))
  with check (exists (select 1 from public.lineups l where l.id = lineup_id and l.creator_id = (select auth.uid()) and l.status = 'open' and l.vote_count = 0));
create policy "lineup_takes delete" on public.lineup_takes for delete to authenticated using (
  exists (select 1 from public.lineups l where l.id = lineup_id and l.creator_id = (select auth.uid()) and l.status = 'open' and l.vote_count = 0));
create policy "lineup_votes read" on public.lineup_votes for select using (
  voter_id = (select auth.uid()) or exists (select 1 from public.lineups l where l.id = lineup_id and l.status = 'closed'));
create policy "lineup_votes cast" on public.lineup_votes for insert to authenticated with check (
  voter_id = (select auth.uid())
  and exists (select 1 from public.lineups l where l.id = lineup_id and l.status = 'open'
              and (l.closes_at is null or l.closes_at > now()) and l.creator_id <> (select auth.uid())));
create policy "lineup_votes change" on public.lineup_votes for update to authenticated
  using (voter_id = (select auth.uid()) and exists (select 1 from public.lineups l where l.id = lineup_id and l.status = 'open' and (l.closes_at is null or l.closes_at > now())))
  with check (voter_id = (select auth.uid()));
create policy "lineup_votes withdraw" on public.lineup_votes for delete to authenticated using (
  voter_id = (select auth.uid()) and exists (select 1 from public.lineups l where l.id = lineup_id and l.status = 'open'));

-- Per-take tallies, only for closed lineups.
create view public.lineup_tallies with (security_invoker = true) as
  select t.lineup_id, t.id as take_id, t.position, t.label, t.suno_url,
    (select count(*) from public.lineup_votes v where v.take_id = t.id)::int as votes,
    (l.winner_take_id = t.id) as is_winner
  from public.lineup_takes t join public.lineups l on l.id = t.lineup_id
  where l.status = 'closed';

-- The takes as a listener hears them: shuffled per viewer (by user id, or a seed the browser keeps
-- for signed-out listeners), lettered A-D, without the creator's labels or order.
create or replace function public.lineup_ballot(p_lineup uuid, p_seed text default null)
returns table (take_id uuid, letter text, suno_url text, is_my_vote boolean)
language sql stable security definer set search_path = '' as $$
  select t.id,
    chr(64 + (row_number() over (order by md5(t.id::text || coalesce(auth.uid()::text, left(p_seed, 64), ''))))::int),
    t.suno_url,
    exists (select 1 from public.lineup_votes v where v.take_id = t.id and v.voter_id = auth.uid())
  from public.lineup_takes t
  where t.lineup_id = p_lineup
  order by md5(t.id::text || coalesce(auth.uid()::text, left(p_seed, 64), ''));
$$;

-- Creator closes the lineup. Winner = p_winner if given (override), else most votes (ties: lower position).
-- With p_attach_song the winning take is added to the creator's songs and linked to the lineup.
create or replace function public.close_lineup(p_lineup uuid, p_winner uuid default null, p_attach_song boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare l public.lineups; v_winner uuid; v_url text; v_song uuid;
begin
  select * into l from public.lineups where id = p_lineup for update;
  if l.id is null or l.creator_id is distinct from auth.uid() then raise exception 'Only the creator can close this lineup'; end if;
  if l.status <> 'open' then raise exception 'This lineup is already closed'; end if;
  if p_winner is not null then
    select id into v_winner from public.lineup_takes where id = p_winner and lineup_id = p_lineup;
    if v_winner is null then raise exception 'That take is not in this lineup'; end if;
  else
    select t.id into v_winner from public.lineup_takes t join public.lineup_votes v on v.take_id = t.id
    where t.lineup_id = p_lineup group by t.id, t.position order by count(*) desc, t.position limit 1;
    if v_winner is null then raise exception 'No votes yet, so pick the keeper yourself'; end if;
  end if;
  if p_attach_song then
    select suno_url into v_url from public.lineup_takes where id = v_winner;
    select id into v_song from public.songs where owner_id = l.creator_id and suno_song_id = public.suno_song_id(v_url);
    if v_song is null then
      insert into public.songs (owner_id, suno_url, title, description)
      values (l.creator_id, v_url, left(l.title, 120), 'Picked as the keeper in a Take Lineup.') returning id into v_song;
    end if;
  end if;
  update public.lineups set status = 'closed', closed_at = now(), winner_take_id = v_winner, song_id = v_song where id = p_lineup;
  perform public.notify(v.voter_id, l.creator_id, 'lineup_closed', p_lineup => p_lineup)
  from public.lineup_votes v where v.lineup_id = p_lineup;
  return v_winner;
end $$;

-- =====================================================================
-- 4. Happy Accident Vault
-- =====================================================================
create table public.accidents (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  marked_by uuid not null references public.profiles(id) on delete cascade,
  at_seconds int not null check (at_seconds between 0 and 3600),
  kind public.accident_kind not null,
  note text check (note is null or char_length(note) <= 300),
  creator_verdict public.accident_verdict,
  creator_prompt_note text check (creator_prompt_note is null or char_length(creator_prompt_note) <= 1000),
  verdict_at timestamptz,
  created_at timestamptz not null default now(),
  unique (song_id, marked_by, at_seconds)
);
create index accidents_song_idx on public.accidents(song_id, at_seconds);
create index accidents_marked_by_idx on public.accidents(marked_by);
create index accidents_kind_idx on public.accidents(kind, created_at desc);

create table public.accident_votes (
  accident_id uuid not null references public.accidents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (accident_id, user_id)
);
create index accident_votes_user_idx on public.accident_votes(user_id);

create or replace function public.accidents_guard() returns trigger language plpgsql set search_path = '' as $$
declare v_is_owner boolean;
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.creator_verdict := null; new.creator_prompt_note := null; new.verdict_at := null; new.created_at := now();
    else
      v_is_owner := exists (select 1 from public.songs s where s.id = old.song_id and s.owner_id = auth.uid());
      new.id := old.id; new.song_id := old.song_id; new.marked_by := old.marked_by; new.created_at := old.created_at;
      if not v_is_owner then new.creator_verdict := old.creator_verdict; new.creator_prompt_note := old.creator_prompt_note; end if;
      if old.marked_by is distinct from auth.uid() then new.at_seconds := old.at_seconds; new.kind := old.kind; new.note := old.note; end if;
      if new.creator_verdict is distinct from old.creator_verdict or new.creator_prompt_note is distinct from old.creator_prompt_note then
        new.verdict_at := now();
      else
        new.verdict_at := old.verdict_at;
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger accidents_guard before insert or update on public.accidents for each row execute function public.accidents_guard();

alter table public.accidents enable row level security;
alter table public.accident_votes enable row level security;
create policy "accidents read" on public.accidents for select using (true);
create policy "accidents mark" on public.accidents for insert to authenticated with check (marked_by = (select auth.uid()));
create policy "accidents edit" on public.accidents for update to authenticated
  using (marked_by = (select auth.uid()) or exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())))
  with check (marked_by = (select auth.uid()) or exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())));
create policy "accidents delete" on public.accidents for delete to authenticated
  using (marked_by = (select auth.uid()) or exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())));
create policy "accident_votes read" on public.accident_votes for select using (true);
create policy "accident_votes me too" on public.accident_votes for insert to authenticated with check (
  user_id = (select auth.uid()) and not exists (select 1 from public.accidents a where a.id = accident_id and a.marked_by = (select auth.uid())));
create policy "accident_votes undo" on public.accident_votes for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.set_accident_verdict(p_accident uuid, p_verdict public.accident_verdict, p_prompt_note text default null)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.accidents a set creator_verdict = p_verdict, creator_prompt_note = nullif(btrim(p_prompt_note), '')
  where a.id = p_accident and exists (select 1 from public.songs s where s.id = a.song_id and s.owner_id = auth.uid());
  if not found then raise exception 'Only the song''s creator can say whether it was on purpose'; end if;
end $$;

-- Site-wide browse: filter by kind, order by metoo_count.
create view public.accident_vault with (security_invoker = true) as
  select a.id, a.song_id, a.marked_by, a.at_seconds, a.kind, a.note, a.creator_verdict, a.creator_prompt_note,
    a.verdict_at, a.created_at, s.title as song_title, s.owner_id as song_owner_id, s.suno_url,
    (select count(*) from public.accident_votes v where v.accident_id = a.id)::int as metoo_count
  from public.accidents a join public.songs s on s.id = a.song_id;

-- =====================================================================
-- 5. Prompt Detective
-- =====================================================================
create table public.detective_cases (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 90),
  song_id uuid references public.songs(id) on delete set null,
  suno_url text not null check (suno_url ~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}'),
  reveal_at timestamptz not null,
  status public.case_status not null default 'open',
  guess_count int not null default 0,
  created_at timestamptz not null default now(),
  revealed_at timestamptz
);
create index detective_cases_creator_idx on public.detective_cases(creator_id, created_at desc);
create index detective_cases_song_idx on public.detective_cases(song_id);
create index detective_cases_reveal_idx on public.detective_cases(status, reveal_at);

-- The hidden prompt lives in its own table so RLS can hide it until reveal_at.
create table public.detective_case_secrets (
  case_id uuid primary key references public.detective_cases(id) on delete cascade,
  true_tags text[] not null check (cardinality(true_tags) between 1 and 40),
  true_prompt text check (true_prompt is null or char_length(true_prompt) <= 1000)
);

create table public.detective_guesses (
  case_id uuid not null references public.detective_cases(id) on delete cascade,
  guesser_id uuid not null references public.profiles(id) on delete cascade,
  tags text[] not null check (cardinality(tags) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (case_id, guesser_id)
);
create index detective_guesses_guesser_idx on public.detective_guesses(guesser_id);

create or replace function public.detective_cases_guard() returns trigger language plpgsql set search_path = '' as $$
declare v_url text;
begin
  if tg_op = 'INSERT' and new.song_id is not null then
    select s.suno_url into v_url from public.songs s where s.id = new.song_id and s.owner_id = new.creator_id;
    if v_url is null then raise exception 'The song must be one of your own songs'; end if;
    new.suno_url := v_url;
  end if;
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.status := 'open'; new.revealed_at := null; new.guess_count := 0; new.created_at := now();
      if new.reveal_at <= now() then raise exception 'Pick a reveal time in the future'; end if;
    else
      if old.status = 'revealed' or old.reveal_at <= now() then raise exception 'This case is already revealed'; end if;
      new.creator_id := old.creator_id; new.status := old.status; new.revealed_at := old.revealed_at;
      new.guess_count := old.guess_count; new.created_at := old.created_at; new.song_id := old.song_id; new.suno_url := old.suno_url;
      if new.reveal_at <= now() then raise exception 'To reveal early, use Reveal now'; end if;
    end if;
  end if;
  return new;
end $$;
create trigger detective_cases_guard before insert or update on public.detective_cases for each row execute function public.detective_cases_guard();

create or replace function public.detective_guesses_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  new.tags := public.norm_tags(new.tags);
  if cardinality(new.tags) = 0 then raise exception 'Add at least one tag'; end if;
  if current_user in ('authenticated','anon') then
    if tg_op = 'UPDATE' then new.case_id := old.case_id; new.guesser_id := old.guesser_id; new.created_at := old.created_at;
    else new.created_at := now(); end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger detective_guesses_guard before insert or update on public.detective_guesses for each row execute function public.detective_guesses_guard();

create or replace function public.detective_guess_count() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.detective_cases set guess_count = guess_count + 1 where id = new.case_id;
  elsif tg_op = 'DELETE' then update public.detective_cases set guess_count = greatest(guess_count - 1, 0) where id = old.case_id;
  end if;
  return null;
end $$;
create trigger detective_guess_count after insert or delete on public.detective_guesses for each row execute function public.detective_guess_count();

alter table public.detective_cases enable row level security;
alter table public.detective_case_secrets enable row level security;
alter table public.detective_guesses enable row level security;
create policy "cases read" on public.detective_cases for select using (true);
create policy "cases insert own" on public.detective_cases for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "cases update own" on public.detective_cases for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "cases delete own" on public.detective_cases for delete to authenticated using (creator_id = (select auth.uid()));
create policy "secrets read" on public.detective_case_secrets for select using (
  exists (select 1 from public.detective_cases c where c.id = case_id
          and (c.creator_id = (select auth.uid()) or c.status = 'revealed' or c.reveal_at <= now())));
-- the creator can set or fix the prompt only before anyone has guessed
create policy "secrets insert" on public.detective_case_secrets for insert to authenticated with check (
  exists (select 1 from public.detective_cases c where c.id = case_id and c.creator_id = (select auth.uid()) and c.guess_count = 0 and c.reveal_at > now()));
create policy "secrets update" on public.detective_case_secrets for update to authenticated
  using (exists (select 1 from public.detective_cases c where c.id = case_id and c.creator_id = (select auth.uid()) and c.guess_count = 0 and c.reveal_at > now()))
  with check (exists (select 1 from public.detective_cases c where c.id = case_id and c.creator_id = (select auth.uid()) and c.guess_count = 0 and c.reveal_at > now()));
create policy "guesses read" on public.detective_guesses for select using (
  guesser_id = (select auth.uid())
  or exists (select 1 from public.detective_cases c where c.id = case_id and (c.status = 'revealed' or c.reveal_at <= now())));
create policy "guesses insert" on public.detective_guesses for insert to authenticated with check (
  guesser_id = (select auth.uid())
  and exists (select 1 from public.detective_cases c where c.id = case_id and c.status = 'open' and c.reveal_at > now() and c.creator_id <> (select auth.uid())));
create policy "guesses update" on public.detective_guesses for update to authenticated
  using (guesser_id = (select auth.uid()) and exists (select 1 from public.detective_cases c where c.id = case_id and c.status = 'open' and c.reveal_at > now()))
  with check (guesser_id = (select auth.uid()));
create policy "guesses delete" on public.detective_guesses for delete to authenticated
  using (guesser_id = (select auth.uid()) and exists (select 1 from public.detective_cases c where c.id = case_id and c.status = 'open' and c.reveal_at > now()));

-- Scores: tag overlap, case-insensitive and trimmed. Runs as the caller, so rows only appear once
-- both the guesses and the true tags are readable, which is after the reveal.
create view public.detective_scores with (security_invoker = true) as
  select g.case_id, g.guesser_id, g.tags, h.hits, cardinality(h.hits) as score,
    cardinality(public.norm_tags(s.true_tags)) as total_tags, g.created_at
  from public.detective_guesses g
  join public.detective_case_secrets s on s.case_id = g.case_id
  cross join lateral (
    select coalesce(array(select t from unnest(public.norm_tags(g.tags)) t
                          intersect select u from unnest(public.norm_tags(s.true_tags)) u order by 1), '{}'::text[]) as hits
  ) h;

create or replace function public.create_detective_case(p_title text, p_reveal_at timestamptz, p_true_tags text[],
  p_suno_url text default null, p_song_id uuid default null, p_true_prompt text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_tags text[] := public.norm_tags(p_true_tags);
begin
  if auth.uid() is null then raise exception 'Sign in to open a case'; end if;
  if cardinality(v_tags) = 0 then raise exception 'Add at least one true tag'; end if;
  insert into public.detective_cases (creator_id, title, song_id, suno_url, reveal_at)
  values (auth.uid(), p_title, p_song_id, p_suno_url, p_reveal_at) returning id into v_id;
  insert into public.detective_case_secrets (case_id, true_tags, true_prompt) values (v_id, v_tags, nullif(btrim(p_true_prompt), ''));
  return v_id;
end $$;

-- Anyone signed in may flip a case to revealed once reveal_at has passed (this sends the
-- notifications); the creator may reveal early. Safe to call more than once.
create or replace function public.reveal_detective_case(p_case uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.detective_cases;
begin
  select * into c from public.detective_cases where id = p_case for update;
  if c.id is null then raise exception 'Case not found'; end if;
  if c.status = 'revealed' then return; end if;
  if c.reveal_at > now() then
    if c.creator_id is distinct from auth.uid() then raise exception 'This case is not revealed yet'; end if;
  end if;
  update public.detective_cases set status = 'revealed', revealed_at = now(), reveal_at = least(reveal_at, now()) where id = p_case;
  perform public.notify(g.guesser_id, c.creator_id, 'case_revealed', p_case => p_case)
  from public.detective_guesses g where g.case_id = p_case;
end $$;

-- =====================================================================
-- 6. Sealed Song
-- =====================================================================
create or replace function public.new_seal_token() returns text
language sql volatile set search_path = '' as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
$$;

create table public.seals (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid references public.song_requests(id) on delete set null,
  recipient_name text not null check (char_length(recipient_name) between 1 and 80),
  token text not null unique default public.new_seal_token(),
  title text not null check (char_length(title) between 1 and 120),
  lyric_line text check (lyric_line is null or char_length(lyric_line) <= 300),
  suno_url text not null check (suno_url ~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}'),
  message text check (message is null or char_length(message) <= 2000),
  unlock_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.seals.token is '256-bit random, url-safe. Only the creator can read it; the recipient link carries it. Any attempt to change it makes a fresh random token.';
create index seals_creator_idx on public.seals(creator_id, created_at desc);
create index seals_request_idx on public.seals(request_id);

create or replace function public.seals_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.token := public.new_seal_token(); new.opened_at := null; new.created_at := now();
    else
      if new.token is distinct from old.token then new.token := public.new_seal_token(); end if;
      new.creator_id := old.creator_id; new.opened_at := old.opened_at; new.created_at := old.created_at;
    end if;
    new.updated_at := now();
    if new.request_id is not null
       and not exists (select 1 from public.song_requests r where r.id = new.request_id and r.creator_id = new.creator_id) then
      raise exception 'You can only seal a song for a request you are making';
    end if;
  end if;
  return new;
end $$;
create trigger seals_guard before insert or update on public.seals for each row execute function public.seals_guard();

create table public.seal_reactions (
  seal_id uuid primary key references public.seals(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (char_length(reaction) between 1 and 40),
  from_name text check (from_name is null or char_length(from_name) <= 60),
  song_title text,
  show_on_profile boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.seal_reactions.show_on_profile is 'Set by the recipient. The creator can turn it off but never on.';
create index seal_reactions_creator_idx on public.seal_reactions(creator_id, created_at desc);

create or replace function public.seal_reactions_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    -- the creator may only hide a reaction from their profile
    new.seal_id := old.seal_id; new.creator_id := old.creator_id; new.reaction := old.reaction; new.from_name := old.from_name;
    new.song_title := old.song_title; new.created_at := old.created_at; new.updated_at := now();
    new.show_on_profile := old.show_on_profile and new.show_on_profile;
  end if;
  return new;
end $$;
create trigger seal_reactions_guard before update on public.seal_reactions for each row execute function public.seal_reactions_guard();

alter table public.seals enable row level security;
alter table public.seal_reactions enable row level security;
create policy "seals own read" on public.seals for select to authenticated using (creator_id = (select auth.uid()));
create policy "seals own insert" on public.seals for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "seals own update" on public.seals for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "seals own delete" on public.seals for delete to authenticated using (creator_id = (select auth.uid()));
create policy "seal_reactions read" on public.seal_reactions for select using (show_on_profile or creator_id = (select auth.uid()));
create policy "seal_reactions creator hides" on public.seal_reactions for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "seal_reactions creator deletes" on public.seal_reactions for delete to authenticated using (creator_id = (select auth.uid()));

create or replace function public.rotate_seal_link(p_seal uuid) returns text
language plpgsql security invoker set search_path = '' as $$
declare v text;
begin
  update public.seals set token = 'rotate' where id = p_seal returning token into v;
  if v is null then raise exception 'Seal not found'; end if;
  return v;
end $$;

-- What the recipient's link may show right now. Nothing but the names and the date before unlock_at;
-- stage 1 = title and message, 2 = plus the lyric line, 3 = plus the song link.
create or replace function public.open_seal(p_token text, p_stage int default 1)
returns table (locked boolean, unlock_at timestamptz, recipient_name text, creator_handle text, creator_display_name text,
               stage int, title text, message text, lyric_line text, suno_url text, reaction text)
language plpgsql volatile security definer set search_path = '' as $$
declare s public.seals; v_stage int := least(greatest(coalesce(p_stage, 1), 1), 3); p public.profiles;
begin
  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 64 then return; end if;
  select * into s from public.seals where token = p_token;
  if s.id is null then return; end if;
  select * into p from public.profiles where id = s.creator_id;
  if s.unlock_at is not null and s.unlock_at > now() then
    return query select true, s.unlock_at, s.recipient_name, p.handle::text, p.display_name,
      0, null::text, null::text, null::text, null::text, null::text;
    return;
  end if;
  if s.opened_at is null then update public.seals set opened_at = now() where id = s.id; end if;
  return query select false, s.unlock_at, s.recipient_name, p.handle::text, p.display_name, v_stage,
    s.title, s.message,
    case when v_stage >= 2 then s.lyric_line end,
    case when v_stage >= 3 then s.suno_url end,
    (select r.reaction from public.seal_reactions r where r.seal_id = s.id);
end $$;

-- The recipient's one-tap reaction (also works signed out, via the link's token).
create or replace function public.react_to_seal(p_token text, p_reaction text, p_from_name text default null, p_show_on_profile boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.seals; v_first boolean;
begin
  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 64 then raise exception 'This link does not work'; end if;
  select * into s from public.seals where token = p_token;
  if s.id is null then raise exception 'This link does not work'; end if;
  if s.unlock_at is not null and s.unlock_at > now() then raise exception 'This song is still sealed'; end if;
  if char_length(btrim(coalesce(p_reaction, ''))) not between 1 and 40 then raise exception 'Keep the reaction to 40 characters or fewer'; end if;
  v_first := not exists (select 1 from public.seal_reactions where seal_id = s.id);
  insert into public.seal_reactions (seal_id, creator_id, reaction, from_name, song_title, show_on_profile)
  values (s.id, s.creator_id, btrim(p_reaction), left(nullif(btrim(p_from_name), ''), 60), s.title, coalesce(p_show_on_profile, false))
  on conflict (seal_id) do update set reaction = excluded.reaction, from_name = excluded.from_name,
    show_on_profile = excluded.show_on_profile, updated_at = now();
  if v_first then perform public.notify(s.creator_id, null, 'seal_reaction', p_seal => s.id); end if;
end $$;

-- =====================================================================
-- 7. Chip-In Requests (records promised song tokens only; the tokens stay on Suno)
-- =====================================================================
create table public.request_pots (
  request_id uuid primary key references public.song_requests(id) on delete cascade,
  goal_tokens integer not null check (goal_tokens > 0 and goal_tokens <= 100000),
  deadline timestamptz,
  pledged_tokens bigint not null default 0,
  pledge_count int not null default 0,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.request_pots is 'Chip-In: a group pot of song tokens on a song request. ONUS only records how many song tokens people promise; the tokens themselves stay on Suno.';
comment on column public.request_pots.goal_tokens is 'How many song tokens the group hopes to promise in total (a whole number).';
comment on column public.request_pots.pledged_tokens is 'Sum of promised song tokens, kept by the pledges_totals trigger.';

create table public.pledges (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.request_pots(request_id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  tokens integer not null check (tokens > 0 and tokens <= 100000),
  memory text check (memory is null or char_length(memory) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, user_id)
);
comment on column public.pledges.tokens is 'A pledge is a promise of song tokens; ONUS only records the number.';
comment on column public.pledges.memory is 'One memory or line for the creator to use as source material. Visible to the pledger, the requester and the request''s creator.';
create index pledges_user_idx on public.pledges(user_id);

create table public.request_credits (
  request_id uuid not null references public.song_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (request_id, user_id)
);
comment on table public.request_credits is 'Chip-In contributors (everyone who promised song tokens) credited on the finished song. Filled when the song is delivered.';
create index request_credits_user_idx on public.request_credits(user_id);

create or replace function public.request_pots_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.pledged_tokens := 0; new.pledge_count := 0; new.closed_at := null; new.created_at := now();
      if new.deadline is not null and new.deadline <= now() then raise exception 'Pick a deadline in the future'; end if;
    else
      if old.closed_at is not null then raise exception 'This pot is closed'; end if;
      new.request_id := old.request_id; new.pledged_tokens := old.pledged_tokens; new.pledge_count := old.pledge_count;
      new.created_at := old.created_at;
      if new.closed_at is not null then new.closed_at := now(); end if;
    end if;
  end if;
  return new;
end $$;
create trigger request_pots_guard before insert or update on public.request_pots for each row execute function public.request_pots_guard();

create or replace function public.pledges_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  new.memory := nullif(btrim(new.memory), '');
  if current_user in ('authenticated','anon') then
    if tg_op = 'UPDATE' then new.request_id := old.request_id; new.user_id := old.user_id; new.created_at := old.created_at;
    else new.created_at := now(); end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger pledges_guard before insert or update on public.pledges for each row execute function public.pledges_guard();

create or replace function public.pledges_totals() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_req uuid := coalesce(new.request_id, old.request_id);
begin
  update public.request_pots p set
    pledged_tokens = coalesce((select sum(tokens) from public.pledges where request_id = v_req), 0),
    pledge_count = (select count(*) from public.pledges where request_id = v_req)
  where p.request_id = v_req;
  return null;
end $$;
create trigger pledges_totals after insert or update of tokens or delete on public.pledges for each row execute function public.pledges_totals();

-- Delivered: credit every pledger and close the pot. Cancelled: close the pot.
create or replace function public.trg_request_pot_status() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    insert into public.request_credits (request_id, user_id)
    select request_id, user_id from public.pledges where request_id = new.id
    on conflict do nothing;
  end if;
  if new.status in ('delivered','completed','cancelled') then
    update public.request_pots set closed_at = now() where request_id = new.id and closed_at is null;
  end if;
  return null;
end $$;
create trigger request_pot_status after update of status on public.song_requests for each row execute function public.trg_request_pot_status();

alter table public.request_pots enable row level security;
alter table public.pledges enable row level security;
alter table public.request_credits enable row level security;
create policy "pots read" on public.request_pots for select using (true);
create policy "pots open" on public.request_pots for insert to authenticated with check (
  exists (select 1 from public.song_requests r where r.id = request_id and r.requester_id = (select auth.uid()) and r.status in ('open','in_progress')));
create policy "pots edit" on public.request_pots for update to authenticated
  using (exists (select 1 from public.song_requests r where r.id = request_id and r.requester_id = (select auth.uid())))
  with check (exists (select 1 from public.song_requests r where r.id = request_id and r.requester_id = (select auth.uid())));
create policy "pots delete empty" on public.request_pots for delete to authenticated using (
  pledge_count = 0 and exists (select 1 from public.song_requests r where r.id = request_id and r.requester_id = (select auth.uid())));
create policy "pledges read parties" on public.pledges for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.song_requests r where r.id = request_id and (r.requester_id = (select auth.uid()) or r.creator_id = (select auth.uid()))));
create policy "pledges add" on public.pledges for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.request_pots p join public.song_requests r on r.id = p.request_id
              where p.request_id = pledges.request_id and p.closed_at is null and (p.deadline is null or p.deadline > now())
                and r.status in ('open','in_progress')));
create policy "pledges edit own" on public.pledges for update to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.request_pots p where p.request_id = pledges.request_id
         and p.closed_at is null and (p.deadline is null or p.deadline > now())))
  with check (user_id = (select auth.uid()));
create policy "pledges withdraw own" on public.pledges for delete to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.request_pots p where p.request_id = pledges.request_id
         and p.closed_at is null and (p.deadline is null or p.deadline > now())));
create policy "credits read" on public.request_credits for select using (true);

create view public.request_pot_progress with (security_invoker = true) as
  select p.request_id, p.goal_tokens, p.deadline, p.pledged_tokens, p.pledge_count,
    round(100.0 * p.pledged_tokens / p.goal_tokens, 1) as percent_of_goal,
    (p.closed_at is null and (p.deadline is null or p.deadline > now()) and r.status in ('open','in_progress')) as is_open,
    p.closed_at, p.created_at
  from public.request_pots p join public.song_requests r on r.id = p.request_id;

create view public.request_contributors with (security_invoker = true) as
  select c.request_id, c.user_id, pr.handle::text as handle, pr.display_name, pr.avatar_url, c.created_at
  from public.request_credits c join public.profiles pr on pr.id = c.user_id;

-- =====================================================================
-- 8. Prompt Relay
-- =====================================================================
create table public.relays (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 90),
  piece_kinds public.relay_piece_kind[] not null,
  max_players smallint generated always as (cardinality(piece_kinds)::smallint) stored check (max_players between 4 and 8),
  status public.relay_status not null default 'gathering',
  piece_count smallint not null default 0,
  finisher_id uuid references public.profiles(id) on delete set null,
  final_suno_url text check (final_suno_url is null or final_suno_url ~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}'),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  revealed_at timestamptz,
  check (status <> 'revealed' or final_suno_url is not null)
);
comment on column public.relays.piece_kinds is 'The kind of piece for each position, in order. Its length is the number of players (4 to 8).';
create index relays_creator_idx on public.relays(creator_id, created_at desc);
create index relays_status_idx on public.relays(status, created_at desc);
create index relays_finisher_idx on public.relays(finisher_id);

create table public.relay_players (
  relay_id uuid not null references public.relays(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  primary key (relay_id, user_id)
);
create index relay_players_user_idx on public.relay_players(user_id);
create index relay_players_order_idx on public.relay_players(relay_id, joined_at);

create table public.relay_pieces (
  relay_id uuid not null references public.relays(id) on delete cascade,
  position smallint not null check (position between 1 and 8),
  user_id uuid references public.profiles(id) on delete set null,
  kind public.relay_piece_kind not null,
  text text not null check (char_length(text) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (relay_id, position),
  unique (relay_id, user_id)
);
create index relay_pieces_user_idx on public.relay_pieces(user_id);

create or replace function public.relays_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.status := 'gathering'; new.piece_count := 0; new.finisher_id := null; new.final_suno_url := null;
      new.finished_at := null; new.revealed_at := null; new.created_at := now();
    else
      if old.status <> 'gathering' then raise exception 'This relay can no longer be edited'; end if;
      new.creator_id := old.creator_id; new.status := old.status; new.piece_count := old.piece_count;
      new.finisher_id := old.finisher_id; new.final_suno_url := old.final_suno_url; new.finished_at := old.finished_at;
      new.revealed_at := old.revealed_at; new.created_at := old.created_at;
      if new.piece_kinds is distinct from old.piece_kinds and (old.piece_count > 0 or cardinality(new.piece_kinds) < (select count(*) from public.relay_players where relay_id = old.id)) then
        raise exception 'The piece order cannot change now';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger relays_guard before insert or update on public.relays for each row execute function public.relays_guard();

-- The creator starts the queue.
create or replace function public.relays_seat_creator() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.relay_players (relay_id, user_id) values (new.id, new.creator_id) on conflict do nothing;
  return null;
end $$;
create trigger relays_seat_creator after insert on public.relays for each row execute function public.relays_seat_creator();

-- Whose turn: the earliest-joined player without a piece. Internal only.
create or replace function public.relay_current_turn(p_relay uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select rp.user_id from public.relay_players rp
  where rp.relay_id = p_relay and not exists (select 1 from public.relay_pieces x where x.relay_id = p_relay and x.user_id = rp.user_id)
  order by rp.joined_at, rp.user_id limit 1;
$$;

create or replace function public.relay_players_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.relays;
begin
  if tg_op = 'INSERT' then
    select * into r from public.relays where id = new.relay_id for update;
    if r.status <> 'gathering' then raise exception 'This relay is not taking players'; end if;
    if (select count(*) from public.relay_players where relay_id = new.relay_id) >= r.max_players then
      raise exception 'This relay is full';
    end if;
    new.joined_at := clock_timestamp();
    return new;
  else
    select * into r from public.relays where id = old.relay_id for update;
    -- the relay or the profile is being deleted: let the cascade through
    if r.id is null or not exists (select 1 from public.profiles where id = old.user_id) then return old; end if;
    if exists (select 1 from public.relay_pieces where relay_id = old.relay_id and user_id = old.user_id) then
      raise exception 'Players who added a piece stay in the relay';
    end if;
    if r.status <> 'gathering' then raise exception 'This relay is not taking changes'; end if;
    return old;
  end if;
end $$;
create trigger relay_players_guard before insert or delete on public.relay_players for each row execute function public.relay_players_guard();

-- When someone leaves or is removed, tell the next player if it is now their turn.
create or replace function public.relay_players_after_delete() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_turn uuid; r public.relays;
begin
  select * into r from public.relays where id = old.relay_id;
  if r.id is null or r.status <> 'gathering' or r.piece_count = 0 then return null; end if;
  v_turn := public.relay_current_turn(old.relay_id);
  if v_turn is not null and v_turn is distinct from old.user_id then
    perform public.notify(v_turn, null, 'relay_turn', p_relay => old.relay_id);
  end if;
  return null;
end $$;
create trigger relay_players_after_delete after delete on public.relay_players for each row execute function public.relay_players_after_delete();

alter table public.relays enable row level security;
alter table public.relay_players enable row level security;
alter table public.relay_pieces enable row level security;
create policy "relays read" on public.relays for select using (true);
create policy "relays insert own" on public.relays for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "relays update own" on public.relays for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "relays delete own" on public.relays for delete to authenticated using (creator_id = (select auth.uid()));
create policy "relay_players read" on public.relay_players for select using (true);
create policy "relay_players join" on public.relay_players for insert to authenticated with check (user_id = (select auth.uid()));
create policy "relay_players leave" on public.relay_players for delete to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.relays r where r.id = relay_id and r.creator_id = (select auth.uid())));
-- Your own piece always; every piece once revealed; the finisher sees the whole chain to make the song.
create policy "relay_pieces read" on public.relay_pieces for select using (
  user_id = (select auth.uid())
  or exists (select 1 from public.relays r where r.id = relay_id
             and (r.status = 'revealed' or (r.status = 'finished' and r.finisher_id = (select auth.uid())))));

-- The one piece a player may see before the reveal: the piece right before theirs.
create or replace function public.relay_previous_piece(p_relay uuid)
returns table (relay_status public.relay_status, your_turn boolean, your_position int, next_kind public.relay_piece_kind,
               prev_position int, prev_kind public.relay_piece_kind, prev_text text)
language plpgsql stable security definer set search_path = '' as $$
declare r public.relays; v_uid uuid := auth.uid(); v_mine int; v_turn boolean; v_prev int;
begin
  select * into r from public.relays where id = p_relay;
  if r.id is null or v_uid is null then return; end if;
  select position into v_mine from public.relay_pieces where relay_id = p_relay and user_id = v_uid;
  v_turn := v_mine is null and r.status = 'gathering' and public.relay_current_turn(p_relay) = v_uid;
  v_prev := case when v_mine is not null then v_mine - 1 when v_turn then r.piece_count else null end;
  return query
    select r.status, v_turn, coalesce(v_mine, case when v_turn then r.piece_count + 1 end),
      case when v_turn then r.piece_kinds[r.piece_count + 1] end,
      x.position::int, x.kind, x.text
    from (select 1) one
    left join public.relay_pieces x on x.relay_id = p_relay and x.position = v_prev and v_prev >= 1;
end $$;

create or replace function public.relay_add_piece(p_relay uuid, p_text text) returns int
language plpgsql security definer set search_path = '' as $$
declare r public.relays; v_uid uuid := auth.uid(); v_pos int; v_next uuid; v_text text := btrim(coalesce(p_text, ''));
begin
  if v_uid is null then raise exception 'Sign in to play'; end if;
  select * into r from public.relays where id = p_relay for update;
  if r.id is null then raise exception 'Relay not found'; end if;
  if r.status <> 'gathering' then raise exception 'This relay is not taking pieces now'; end if;
  if not exists (select 1 from public.relay_players where relay_id = p_relay and user_id = v_uid) then raise exception 'Join the relay first'; end if;
  if exists (select 1 from public.relay_pieces where relay_id = p_relay and user_id = v_uid) then raise exception 'You already added your piece'; end if;
  if public.relay_current_turn(p_relay) is distinct from v_uid then raise exception 'It is not your turn yet'; end if;
  if char_length(v_text) not between 1 and 300 then raise exception 'Write between 1 and 300 characters'; end if;
  v_pos := r.piece_count + 1;
  insert into public.relay_pieces (relay_id, position, user_id, kind, text) values (p_relay, v_pos, v_uid, r.piece_kinds[v_pos], v_text);
  if v_pos >= r.max_players then
    update public.relays set piece_count = v_pos, status = 'finished', finisher_id = v_uid, finished_at = now() where id = p_relay;
  else
    update public.relays set piece_count = v_pos where id = p_relay;
    v_next := public.relay_current_turn(p_relay);
    if v_next is not null then perform public.notify(v_next, v_uid, 'relay_turn', p_relay => p_relay); end if;
  end if;
  return v_pos;
end $$;

-- The creator ends a stalled relay early (2+ pieces); the last piece's author makes the song.
create or replace function public.relay_wrap_up(p_relay uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.relays; v_last uuid;
begin
  select * into r from public.relays where id = p_relay for update;
  if r.id is null or r.creator_id is distinct from auth.uid() then raise exception 'Only the relay''s starter can end it early'; end if;
  if r.status <> 'gathering' then raise exception 'This relay is not taking pieces now'; end if;
  if r.piece_count < 2 then raise exception 'A relay needs at least 2 pieces'; end if;
  select user_id into v_last from public.relay_pieces where relay_id = p_relay and position = r.piece_count;
  if v_last is null then raise exception 'The last player left ONUS, so the relay cannot finish'; end if;
  update public.relays set status = 'finished', finisher_id = v_last, finished_at = now() where id = p_relay;
  perform public.notify(v_last, r.creator_id, 'relay_turn', p_relay => p_relay);
end $$;

-- The finisher posts the Suno link; everything is revealed and every player is told.
create or replace function public.relay_finish(p_relay uuid, p_suno_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.relays; v_uid uuid := auth.uid();
begin
  select * into r from public.relays where id = p_relay for update;
  if r.id is null then raise exception 'Relay not found'; end if;
  if r.status <> 'finished' or r.finisher_id is distinct from v_uid then raise exception 'Only the last player can post the song'; end if;
  if p_suno_url is null or p_suno_url !~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}' then raise exception 'Use a suno.com/song link'; end if;
  update public.relays set status = 'revealed', final_suno_url = p_suno_url, revealed_at = now() where id = p_relay;
  perform public.notify(x.user_id, v_uid, 'relay_revealed', p_relay => p_relay)
  from (select user_id from public.relay_players where relay_id = p_relay
        union select user_id from public.relay_pieces where relay_id = p_relay and user_id is not null
        union select r.creator_id) x;
end $$;

-- =====================================================================
-- Notifications
-- =====================================================================
alter table public.notifications
  add column recipe_id uuid references public.recipes(id) on delete cascade,
  add column lineup_id uuid references public.lineups(id) on delete cascade,
  add column case_id uuid references public.detective_cases(id) on delete cascade,
  add column seal_id uuid references public.seals(id) on delete cascade,
  add column relay_id uuid references public.relays(id) on delete cascade;
create index notifications_recipe_idx on public.notifications(recipe_id);
create index notifications_lineup_idx on public.notifications(lineup_id);
create index notifications_case_idx on public.notifications(case_id);
create index notifications_seal_idx on public.notifications(seal_id);
create index notifications_relay_idx on public.notifications(relay_id);
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'follow','song_like','post_like','comment','reply','forum_reply','pitch','pitch_accepted','delivery','request_completed','collab_reply',
  'link_proposed','link_confirmed','recipe_forked','lineup_closed','accident_marked','case_revealed','seal_reaction','pledge_added',
  'relay_turn','relay_revealed'));

drop function public.notify(uuid,uuid,text,uuid,uuid,uuid,uuid,uuid);
create function public.notify(p_user uuid, p_actor uuid, p_kind text, p_song uuid default null, p_post uuid default null,
  p_topic uuid default null, p_request uuid default null, p_collab uuid default null, p_recipe uuid default null,
  p_lineup uuid default null, p_case uuid default null, p_seal uuid default null, p_relay uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  insert into public.notifications(user_id, actor_id, kind, song_id, post_id, topic_id, request_id, collab_id,
                                   recipe_id, lineup_id, case_id, seal_id, relay_id)
  values (p_user, p_actor, p_kind, p_song, p_post, p_topic, p_request, p_collab, p_recipe, p_lineup, p_case, p_seal, p_relay);
end $$;

create or replace function public.trg_notify_ideas() returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  case tg_table_name
  when 'song_links' then
    select owner_id into target from public.songs where id = new.parent_song_id;
    if tg_op = 'INSERT' and new.status = 'pending' then
      perform public.notify(target, new.created_by, 'link_proposed', p_song => new.child_song_id);
    elsif tg_op = 'UPDATE' and new.status = 'confirmed' and old.status <> 'confirmed' then
      perform public.notify(new.created_by, target, 'link_confirmed', p_song => new.child_song_id);
    end if;
  when 'recipes' then
    if new.parent_recipe_id is not null then
      select author_id into target from public.recipes where id = new.parent_recipe_id;
      perform public.notify(target, new.author_id, 'recipe_forked', p_recipe => new.id);
    end if;
  when 'accidents' then
    select owner_id into target from public.songs where id = new.song_id;
    perform public.notify(target, new.marked_by, 'accident_marked', p_song => new.song_id);
  when 'pledges' then
    select requester_id into target from public.song_requests where id = new.request_id;
    perform public.notify(target, new.user_id, 'pledge_added', p_request => new.request_id);
  end case;
  return null;
end $$;
create trigger notify_song_link after insert or update of status on public.song_links for each row execute function public.trg_notify_ideas();
create trigger notify_recipe_fork after insert on public.recipes for each row execute function public.trg_notify_ideas();
create trigger notify_accident after insert on public.accidents for each row execute function public.trg_notify_ideas();
create trigger notify_pledge after insert on public.pledges for each row execute function public.trg_notify_ideas();

-- =====================================================================
-- Privileges (least privilege on top of RLS)
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['song_links','recipes','recipe_songs','lineups','lineup_takes','lineup_votes','accidents','accident_votes',
    'detective_cases','detective_case_secrets','detective_guesses','seals','seal_reactions','request_pots','pledges','request_credits',
    'relays','relay_players','relay_pieces'] loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
  end loop;
end $$;
revoke all on public.seals, public.pledges from anon;
revoke insert on public.seal_reactions, public.request_credits, public.relay_pieces from authenticated;
revoke update on public.recipe_songs, public.accident_votes, public.request_credits, public.relay_players, public.relay_pieces from authenticated;
revoke delete on public.request_credits, public.relay_pieces, public.detective_case_secrets from authenticated;

-- internal functions: no API access
revoke all on function public.notify(uuid,uuid,text,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.trg_notify_ideas() from public, anon, authenticated;
revoke all on function public.song_links_guard() from public, anon, authenticated;
revoke all on function public.recipes_guard() from public, anon, authenticated;
revoke all on function public.lineups_guard() from public, anon, authenticated;
revoke all on function public.lineup_votes_guard() from public, anon, authenticated;
revoke all on function public.lineup_votes_count() from public, anon, authenticated;
revoke all on function public.accidents_guard() from public, anon, authenticated;
revoke all on function public.detective_cases_guard() from public, anon, authenticated;
revoke all on function public.detective_guesses_guard() from public, anon, authenticated;
revoke all on function public.detective_guess_count() from public, anon, authenticated;
revoke all on function public.seals_guard() from public, anon, authenticated;
revoke all on function public.seal_reactions_guard() from public, anon, authenticated;
revoke all on function public.request_pots_guard() from public, anon, authenticated;
revoke all on function public.pledges_guard() from public, anon, authenticated;
revoke all on function public.pledges_totals() from public, anon, authenticated;
revoke all on function public.trg_request_pot_status() from public, anon, authenticated;
revoke all on function public.relays_guard() from public, anon, authenticated;
revoke all on function public.relays_seat_creator() from public, anon, authenticated;
revoke all on function public.relay_current_turn(uuid) from public, anon, authenticated;
revoke all on function public.relay_players_guard() from public, anon, authenticated;
revoke all on function public.relay_players_after_delete() from public, anon, authenticated;
revoke all on function public.new_seal_token() from public, anon;
grant execute on function public.new_seal_token() to authenticated;

-- signed-in only
revoke all on function public.respond_song_link(uuid, boolean), public.fork_recipe(uuid, text),
  public.close_lineup(uuid, uuid, boolean), public.set_accident_verdict(uuid, public.accident_verdict, text),
  public.create_detective_case(text, timestamptz, text[], text, uuid, text), public.reveal_detective_case(uuid),
  public.rotate_seal_link(uuid), public.relay_previous_piece(uuid), public.relay_add_piece(uuid, text),
  public.relay_wrap_up(uuid), public.relay_finish(uuid, text) from public, anon;
grant execute on function public.respond_song_link(uuid, boolean), public.fork_recipe(uuid, text),
  public.close_lineup(uuid, uuid, boolean), public.set_accident_verdict(uuid, public.accident_verdict, text),
  public.create_detective_case(text, timestamptz, text[], text, uuid, text), public.reveal_detective_case(uuid),
  public.rotate_seal_link(uuid), public.relay_previous_piece(uuid), public.relay_add_piece(uuid, text),
  public.relay_wrap_up(uuid), public.relay_finish(uuid, text) to authenticated;

-- open to everyone (signed out listeners and seal recipients)
revoke all on function public.song_family(uuid, int), public.lineup_ballot(uuid, text),
  public.open_seal(text, int), public.react_to_seal(text, text, text, boolean) from public;
grant execute on function public.song_family(uuid, int), public.lineup_ballot(uuid, text),
  public.open_seal(text, int), public.react_to_seal(text, text, text, boolean) to anon, authenticated;

-- views are read-only for the API roles
revoke insert, update, delete, truncate, references, trigger on public.recipe_stats, public.recipe_fork_diffs, public.lineup_tallies,
  public.accident_vault, public.detective_scores, public.request_pot_progress, public.request_contributors from anon, authenticated;

-- =====================================================================
-- Song tokens, not money (owner's correction, Dec 17)
-- ONUS never handles money. Budgets and pitch prices become whole numbers of song tokens:
-- what people put toward making a song on Suno. ONUS only records how many.
-- Checked live before writing: only the two check constraints depend on these columns
-- (no views, functions, policies or indexes), and both tables had 0 rows.
-- Rename keeps the column, its grants and its data; the cast turns old cents into whole units.
-- =====================================================================
alter table public.song_requests drop constraint if exists song_requests_budget_cents_check;
alter table public.song_requests rename column budget_cents to budget_tokens;
alter table public.song_requests alter column budget_tokens type integer using (budget_tokens / 100);
alter table public.song_requests add constraint song_requests_budget_tokens_check
  check (budget_tokens is null or (budget_tokens >= 0 and budget_tokens <= 100000));
comment on column public.song_requests.budget_tokens is 'Token budget: how many song tokens the requester plans to put toward the song. Empty means open. ONUS only records the number; the tokens stay on Suno.';

alter table public.request_pitches drop constraint if exists request_pitches_price_cents_check;
alter table public.request_pitches rename column price_cents to price_tokens;
alter table public.request_pitches alter column price_tokens type integer using (price_tokens / 100);
alter table public.request_pitches add constraint request_pitches_price_tokens_check
  check (price_tokens is null or (price_tokens >= 0 and price_tokens <= 100000));
comment on column public.request_pitches.price_tokens is 'How many song tokens the creator asks for to make the song. Empty means open. ONUS only records the number.';
