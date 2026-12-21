-- ONUS owner admin console (Dec 21 2026). Contract: onus-admin/CONTRACT.md in the project files.
--
-- 1. Roles: admin_roles (owner, moderator, curator). Every radio_admins user is an owner (seeded here, and
--    radio_is_admin() keeps meaning owner). admin_role(), admin_can(cap), admin_whoami().
-- 2. Tracking: analytics_events (anonymous counts, 90 days), error_groups + error_events (client errors).
--    Written only through track_events() and log_client_error() (anon + authenticated, rate limited).
--    No client can read them; the console reads aggregates through admin_* functions.
-- 3. Feature flags (feature_flags, readable by everyone), audit log (admin_audit), user bans (user_bans).
-- 4. Moderation: report status columns on reports, chat_reports, radio_reports; hidden_at on songs,
--    comments and posts with a RESTRICTIVE select policy, a guard trigger so only the moderation path can
--    set them, and the radio pool skipping hidden songs.
-- 5. Read and write RPCs for every console page (admin_overview, admin_analytics, admin_listeners,
--    admin_users, admin_user_detail, admin_songs, admin_provenance_*, admin_mod_*, admin_user_ban/unban,
--    admin_errors, admin_error_events, admin_error_set, admin_health, admin_roles_list, admin_role_set,
--    admin_flag_set, admin_audit_list).
--
-- Additive only: new tables, new nullable or defaulted columns, new functions, new policies, new triggers.
-- radio_channel_pool() and song_radio_ready() are rewritten in place (same shape) to also require
-- "song not hidden". Nothing dropped or renamed. Safe to run twice.
--
-- Privacy: radio_listen and song_play rows never carry a user id (anon id only), so no console view can
-- show what a named person listened to. Referrers keep only the site name (host). Error stacks and
-- messages lose query strings and e-mail addresses before they are stored.

-- ============================================================================================
-- 1. Roles
-- ============================================================================================
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','moderator','curator')),
  added_by uuid references auth.users(id) on delete set null,
  added_at timestamptz not null default now()
);
alter table public.admin_roles enable row level security;
revoke all on public.admin_roles from anon, authenticated;
comment on table public.admin_roles is 'ONUS admin console roles. Owners are also in radio_admins (kept in step by admin_role_set).';

insert into public.admin_roles (user_id, role, added_at)
select a.user_id, 'owner', a.added_at from public.radio_admins a
where exists (select 1 from auth.users u where u.id = a.user_id)
on conflict (user_id) do update set role = 'owner';

-- Capabilities per role. Owner: everything.
create or replace function public.admin_caps_for(p_role text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_role
    when 'owner' then array['overview','moderate','users','ban','songs','audit','errors','health',
                            'provenance','analytics','listeners','radio','flags','roles','emails']
    when 'moderator' then array['overview','moderate','users','ban','songs','audit','errors','health']
    when 'curator' then array['overview','provenance','songs','health']
    else array[]::text[] end;
$$;

-- Role of any user (internal). Owner means "in radio_admins", same as radio_is_admin().
create or replace function public.admin_role_of(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_user is null then null
    when exists (select 1 from public.radio_admins where user_id = p_user) then 'owner'
    else (select r.role from public.admin_roles r where r.user_id = p_user and r.role <> 'owner') end;
$$;

create or replace function public.admin_role() returns text
language sql stable security definer set search_path = '' as $$
  select public.admin_role_of((select auth.uid()));
$$;

create or replace function public.admin_can(p_cap text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_cap = any(public.admin_caps_for(public.admin_role())), false);
$$;

-- Internal: raise unless the caller has the capability.
create or replace function public.admin_need(p_cap text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.admin_can(p_cap) then
    raise exception 'Only ONUS admins can see this' using errcode = '42501';
  end if;
end $$;

create or replace function public.admin_whoami() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'role', public.admin_role(),
    'caps', to_json(public.admin_caps_for(public.admin_role())),
    'handle', (select p.handle::text from public.profiles p where p.id = (select auth.uid())));
$$;

-- ============================================================================================
-- 2. Audit log
-- ============================================================================================
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_handle text,
  action text not null check (char_length(action) between 1 and 60),
  target_type text check (target_type is null or char_length(target_type) <= 40),
  target_id text check (target_id is null or char_length(target_id) <= 120),
  detail jsonb not null default '{}'::jsonb
);
create index if not exists admin_audit_target_idx on public.admin_audit (target_type, target_id, id desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;
grant select on public.admin_audit to authenticated;
drop policy if exists "admin audit read" on public.admin_audit;
create policy "admin audit read" on public.admin_audit for select to authenticated
  using ((select public.admin_can('audit')));

create or replace function public.admin_log(p_action text, p_target_type text, p_target_id text, p_detail jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit (actor, actor_handle, action, target_type, target_id, detail)
  values ((select auth.uid()),
          (select p.handle::text from public.profiles p where p.id = (select auth.uid())),
          p_action, p_target_type, left(p_target_id, 120), coalesce(p_detail, '{}'::jsonb));
$$;

create or replace function public.admin_audit_list(p_limit int default 100, p_before bigint default null)
returns setof json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('audit');
  return query
    select json_build_object('id', a.id, 'at', a.at, 'actor_handle', a.actor_handle, 'action', a.action,
                             'target_type', a.target_type, 'target_id', a.target_id, 'detail', a.detail)
    from public.admin_audit a
    where p_before is null or a.id < p_before
    order by a.id desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

-- ============================================================================================
-- 3. Feature flags
-- ============================================================================================
create table if not exists public.feature_flags (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  enabled boolean not null,
  label text,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.feature_flags enable row level security;
revoke all on public.feature_flags from anon, authenticated;
grant select on public.feature_flags to anon, authenticated;
drop policy if exists "feature flags read" on public.feature_flags;
create policy "feature flags read" on public.feature_flags for select to anon, authenticated using (true);

insert into public.feature_flags (key, enabled, label, description) values
  ('hosts', true, 'AI radio hosts', 'Off skips host breaks on the radio even when the keys are set.'),
  ('discord_link', true, 'Discord link', 'Off hides the Discord link and bridge mentions on the site.'),
  ('signups', true, 'New sign-ups', 'Off hides the sign-up form (sign-in still works).'),
  ('song_files', true, 'Song file uploads', 'Off pauses Add song files for everyone except owners.')
on conflict (key) do nothing;

create or replace function public.admin_flag_set(p_key text, p_enabled boolean) returns public.feature_flags
language plpgsql security definer set search_path = '' as $$
declare v_row public.feature_flags; v_old boolean;
begin
  perform public.admin_need('flags');
  if p_enabled is null then raise exception 'Pick on or off'; end if;
  select enabled into v_old from public.feature_flags where key = p_key for update;
  if not found then raise exception 'That switch was not found'; end if;
  update public.feature_flags set enabled = p_enabled, updated_at = now(), updated_by = (select auth.uid())
  where key = p_key returning * into v_row;
  perform public.admin_log('flag.set', 'flag', p_key, jsonb_build_object('from', v_old, 'to', p_enabled));
  return v_row;
end $$;

-- song_files off: the database refuses new song files from anyone but owners (every add path inserts here).
create or replace function public.radio_tracks_flag_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.feature_flags where key = 'song_files' and not enabled)
     and not exists (select 1 from public.radio_admins where user_id = new.uploader_id) then
    raise exception 'Adding song files is paused for a little while. Please try again later';
  end if;
  return new;
end $$;
drop trigger if exists radio_tracks_flag_guard on public.radio_tracks;
create trigger radio_tracks_flag_guard before insert on public.radio_tracks
for each row execute function public.radio_tracks_flag_guard();

-- ============================================================================================
-- 4. Tracking tables
-- ============================================================================================
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('page_view','song_play','radio_listen','signup','song_add','file_add','like','share','search')),
  anon_id text not null check (anon_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  user_id uuid references auth.users(id) on delete set null,
  path text check (path is null or char_length(path) <= 120),
  channel_id text check (channel_id is null or char_length(channel_id) <= 40),
  song_id uuid,
  ref text check (ref is null or char_length(ref) <= 100),
  props jsonb check (props is null or (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 1024))
);
comment on table public.analytics_events is 'Anonymous usage counts for the admin console. Kept 90 days. radio_listen and song_play rows have no user_id.';
create index if not exists analytics_events_at_idx on public.analytics_events (at);
create index if not exists analytics_events_kind_at_idx on public.analytics_events (kind, at);
create index if not exists analytics_events_anon_at_idx on public.analytics_events (anon_id, at);
create index if not exists analytics_events_listen_idx on public.analytics_events (channel_id, at) where kind = 'radio_listen';
create index if not exists analytics_events_song_play_idx on public.analytics_events (song_id, at) where kind = 'song_play';
create index if not exists analytics_events_user_at_idx on public.analytics_events (user_id, at) where user_id is not null;
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;

create table if not exists public.error_groups (
  fingerprint text primary key check (fingerprint ~ '^[0-9a-f]{32}$'),
  source text not null check (source in ('web','worker','tapedeck','android')),
  message text not null check (char_length(message) between 1 and 300),
  count integer not null default 1 check (count >= 0),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  last_path text check (last_path is null or char_length(last_path) <= 120),
  last_release text check (last_release is null or char_length(last_release) <= 40),
  status text not null default 'open' check (status in ('open','resolved','ignored'))
);
create index if not exists error_groups_status_seen_idx on public.error_groups (status, last_seen desc);
alter table public.error_groups enable row level security;
revoke all on public.error_groups from anon, authenticated;

create table if not exists public.error_events (
  id bigint generated always as identity primary key,
  fingerprint text not null references public.error_groups(fingerprint) on delete cascade,
  at timestamptz not null default now(),
  anon_id text not null check (anon_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  path text check (path is null or char_length(path) <= 120),
  release text check (release is null or char_length(release) <= 40),
  stack text check (stack is null or char_length(stack) <= 4000)
);
create index if not exists error_events_fp_at_idx on public.error_events (fingerprint, at);
create index if not exists error_events_anon_at_idx on public.error_events (anon_id, at);
create index if not exists error_events_at_idx on public.error_events (at);
alter table public.error_events enable row level security;
revoke all on public.error_events from anon, authenticated;

-- Small internal key/time store (when admin_prune last ran).
create table if not exists public.admin_state (
  key text primary key,
  at timestamptz not null default now()
);
alter table public.admin_state enable row level security;
revoke all on public.admin_state from anon, authenticated;

-- Referrer: keep only the site name (host), or a short plain source word like "tiktok".
create or replace function public.analytics_ref_host(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p is null or btrim(p) = '' then null
    when p ~* '^[a-z][a-z0-9+.-]*://' then
      nullif(regexp_replace(lower(substring(p from '^[A-Za-z][A-Za-z0-9+.-]*://([A-Za-z0-9.-]{1,100})')), '^www\.', ''), '')
    when p ~ '^[A-Za-z0-9._-]{1,60}$' then regexp_replace(lower(p), '^www\.', '')
    else null end;
$$;

-- Normalizer for error fingerprints: lower case, ids and numbers folded, spaces collapsed.
create or replace function public.admin_err_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(p, '')),
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'u', 'g'),
    '[0-9a-f]{8,}', 'h', 'g'),
    '[0-9]+', '0', 'g'),
    '\s+', ' ', 'g'));
$$;

create or replace function public.track_events(p_events jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n integer := 0;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then return 0; end if;
  with raw as (
    select x.ord, x.e
    from jsonb_array_elements(p_events) with ordinality as x(e, ord)
    where x.ord <= 25 and jsonb_typeof(x.e) = 'object'
  ), parsed as (
    select r.ord,
      r.e->>'kind' as kind,
      r.e->>'anon_id' as anon_id,
      case when r.e->>'path' ~ '^/' then left(r.e->>'path', 120) end as path,
      nullif(left(r.e->>'channel_id', 40), '') as channel_id,
      case when r.e->>'song_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then (r.e->>'song_id')::uuid end as song_id,
      public.analytics_ref_host(left(r.e->>'ref', 400)) as ref,
      case when jsonb_typeof(r.e->'props') = 'object' and octet_length((r.e->'props')::text) <= 1024
           then r.e->'props' end as props
    from raw r
  ), valid as (
    select p.ord, p.kind, p.anon_id, p.path, c.id as channel_id, s.id as song_id, p.ref, p.props
    from parsed p
    left join public.songs s on s.id = p.song_id
    left join public.radio_channels c on c.id = p.channel_id
    where p.kind in ('page_view','song_play','radio_listen','signup','song_add','file_add','like','share','search')
      and p.anon_id ~ '^[A-Za-z0-9_-]{8,64}$'
      and (p.kind <> 'radio_listen' or c.id is not null)
      and (p.kind <> 'song_play' or s.id is not null)
  ), ranked as (
    select v.*,
      row_number() over (partition by v.anon_id order by v.ord) as rn,
      row_number() over (partition by v.anon_id, (v.kind = 'radio_listen') order by v.ord) as listen_rn
    from valid v
  ), seen as (
    select a.anon_id, count(*) as n,
      max(a.at) filter (where a.kind = 'radio_listen') as last_listen
    from public.analytics_events a
    where a.anon_id in (select distinct anon_id from ranked) and a.at > now() - interval '10 minutes'
    group by a.anon_id
  )
  insert into public.analytics_events (kind, anon_id, user_id, path, channel_id, song_id, ref, props)
  select r.kind, r.anon_id,
    case when r.kind in ('radio_listen','song_play') then null else v_uid end,
    r.path, r.channel_id, r.song_id, r.ref, r.props
  from ranked r left join seen on seen.anon_id = r.anon_id
  where r.rn + coalesce(seen.n, 0) <= 240
    -- one listen ping per anon id per ~minute (several tabs or a fast client count once)
    and (r.kind <> 'radio_listen' or (r.listen_rn = 1
         and (seen.last_listen is null or seen.last_listen < now() - interval '40 seconds')))
  order by r.ord;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.log_client_error(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_src text; v_anon text; v_msg text; v_stack text; v_frame text; v_path text; v_release text; v_fp text;
  v_recent int;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return; end if;
  v_src := p->>'source';
  v_anon := p->>'anon_id';
  if v_src is null or v_src not in ('web','worker','tapedeck','android') then return; end if;
  if v_anon is null or v_anon !~ '^[A-Za-z0-9_-]{8,64}$' then return; end if;
  select count(*) into v_recent from public.error_events
  where anon_id = v_anon and at > now() - interval '10 minutes';
  if v_recent >= 30 then return; end if;
  -- no query strings or e-mail addresses are kept
  v_msg := left(btrim(regexp_replace(regexp_replace(regexp_replace(left(coalesce(p->>'message', ''), 2000),
             '\?[^\s)''"]*', '', 'g'), '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'), '\s+', ' ', 'g')), 300);
  if v_msg = '' then return; end if;
  v_stack := nullif(left(regexp_replace(regexp_replace(left(coalesce(p->>'stack', ''), 8000),
             '\?[^\s)''"]*', '', 'g'), '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'), 4000), '');
  select l.line into v_frame
  from regexp_split_to_table(coalesce(v_stack, ''), E'\n') with ordinality as l(line, n)
  where l.line ~ '(^\s*at\s|@)' order by l.n limit 1;
  v_frame := regexp_replace(coalesce(v_frame, ''), ':[0-9]+(:[0-9]+)?', '', 'g');
  v_path := case when p->>'path' ~ '^/' then left(regexp_replace(p->>'path', '[?#].*$', ''), 120) end;
  v_release := case when p->>'release' ~ '^[A-Za-z0-9._+-]{1,40}$' then p->>'release' end;
  v_fp := md5(v_src || '|' || public.admin_err_norm(v_msg) || '|' || public.admin_err_norm(v_frame));
  insert into public.error_groups as g (fingerprint, source, message, count, first_seen, last_seen, last_path, last_release, status)
  values (v_fp, v_src, v_msg, 1, now(), now(), v_path, v_release, 'open')
  on conflict (fingerprint) do update set
    count = g.count + 1, last_seen = now(),
    last_path = coalesce(excluded.last_path, g.last_path),
    last_release = coalesce(excluded.last_release, g.last_release),
    status = case when g.status = 'resolved' then 'open' else g.status end; -- a fixed error that comes back opens again
  insert into public.error_events (fingerprint, anon_id, path, release, stack)
  values (v_fp, v_anon, v_path, v_release, v_stack);
end $$;

create or replace function public.admin_prune() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.analytics_events where at < now() - interval '90 days';
  delete from public.error_events where at < now() - interval '90 days';
  delete from public.error_groups where last_seen < now() - interval '90 days';
  insert into public.admin_state (key, at) values ('prune', now())
  on conflict (key) do update set at = excluded.at;
end $$;

-- ============================================================================================
-- 5. Moderation columns, hidden content and bans
-- ============================================================================================
alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports add column if not exists reviewed_by uuid;
alter table public.reports add column if not exists reviewed_at timestamptz;
alter table public.reports add column if not exists resolution text;
alter table public.chat_reports add column if not exists status text not null default 'open';
alter table public.chat_reports add column if not exists reviewed_by uuid;
alter table public.chat_reports add column if not exists reviewed_at timestamptz;
alter table public.chat_reports add column if not exists resolution text;
alter table public.radio_reports add column if not exists status text not null default 'open';
alter table public.radio_reports add column if not exists reviewed_by uuid;
alter table public.radio_reports add column if not exists reviewed_at timestamptz;
alter table public.radio_reports add column if not exists resolution text;

alter table public.songs add column if not exists hidden_at timestamptz;
alter table public.songs add column if not exists hidden_by uuid;
alter table public.songs add column if not exists hidden_reason text;
alter table public.comments add column if not exists hidden_at timestamptz;
alter table public.comments add column if not exists hidden_by uuid;
alter table public.comments add column if not exists hidden_reason text;
alter table public.posts add column if not exists hidden_at timestamptz;
alter table public.posts add column if not exists hidden_by uuid;
alter table public.posts add column if not exists hidden_reason text;

do $$
declare v_t text;
begin
  foreach v_t in array array['reports','chat_reports','radio_reports'] loop
    if not exists (select 1 from pg_constraint where conname = v_t || '_status_check' and conrelid = ('public.' || v_t)::regclass) then
      execute format('alter table public.%I add constraint %I check (status in (''open'',''dismissed'',''actioned''))', v_t, v_t || '_status_check');
    end if;
    if not exists (select 1 from pg_constraint where conname = v_t || '_resolution_len' and conrelid = ('public.' || v_t)::regclass) then
      execute format('alter table public.%I add constraint %I check (resolution is null or char_length(resolution) <= 500)', v_t, v_t || '_resolution_len');
    end if;
  end loop;
  foreach v_t in array array['songs','comments','posts'] loop
    if not exists (select 1 from pg_constraint where conname = v_t || '_hidden_reason_len' and conrelid = ('public.' || v_t)::regclass) then
      execute format('alter table public.%I add constraint %I check (hidden_reason is null or char_length(hidden_reason) <= 300)', v_t, v_t || '_hidden_reason_len');
    end if;
  end loop;
end $$;

create index if not exists reports_open_target_idx on public.reports (target_type, target_id) where status = 'open';
create index if not exists chat_reports_open_idx on public.chat_reports (message_id) where status = 'open';
create index if not exists radio_reports_open_idx on public.radio_reports (track_id) where status = 'open';
create index if not exists songs_hidden_idx on public.songs (hidden_at) where hidden_at is not null;

-- Only the moderation path (security definer, runs as the table owner) may set hidden_*.
-- Not security definer on purpose: it reads the caller's role.
create or replace function public.content_hidden_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.hidden_at := null; new.hidden_by := null; new.hidden_reason := null;
    else
      new.hidden_at := old.hidden_at; new.hidden_by := old.hidden_by; new.hidden_reason := old.hidden_reason;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists songs_hidden_guard on public.songs;
create trigger songs_hidden_guard before insert or update on public.songs
for each row execute function public.content_hidden_guard();
drop trigger if exists comments_hidden_guard on public.comments;
create trigger comments_hidden_guard before insert or update on public.comments
for each row execute function public.content_hidden_guard();
drop trigger if exists posts_hidden_guard on public.posts;
create trigger posts_hidden_guard before insert or update on public.posts
for each row execute function public.content_hidden_guard();

-- RESTRICTIVE: a hidden item is seen only by its author and moderators. Two policies per table so that
-- anon never needs to run admin_can().
drop policy if exists "songs hidden anon" on public.songs;
create policy "songs hidden anon" on public.songs as restrictive for select to anon using (hidden_at is null);
drop policy if exists "songs hidden signed in" on public.songs;
create policy "songs hidden signed in" on public.songs as restrictive for select to authenticated
  using (hidden_at is null or owner_id = (select auth.uid()) or (select public.admin_can('moderate')));
drop policy if exists "comments hidden anon" on public.comments;
create policy "comments hidden anon" on public.comments as restrictive for select to anon using (hidden_at is null);
drop policy if exists "comments hidden signed in" on public.comments;
create policy "comments hidden signed in" on public.comments as restrictive for select to authenticated
  using (hidden_at is null or author_id = (select auth.uid()) or (select public.admin_can('moderate')));
drop policy if exists "posts hidden anon" on public.posts;
create policy "posts hidden anon" on public.posts as restrictive for select to anon using (hidden_at is null);
drop policy if exists "posts hidden signed in" on public.posts;
create policy "posts hidden signed in" on public.posts as restrictive for select to authenticated
  using (hidden_at is null or author_id = (select auth.uid()) or (select public.admin_can('moderate')));

-- The radio pool and the "on the radio" check skip hidden songs (live definitions rewritten in place).
do $$
declare v_def text; v_fn text;
begin
  foreach v_fn in array array['public.radio_channel_pool(text)','public.song_radio_ready(uuid)'] loop
    v_def := pg_get_functiondef(v_fn::regprocedure);
    if position('hidden_at' in v_def) = 0 then
      v_def := replace(v_def, 'and s.radio_ok', 'and s.radio_ok and s.hidden_at is null');
      if position('hidden_at' in v_def) = 0 then raise exception '% changed shape; update this migration', v_fn; end if;
      execute v_def;
    end if;
  end loop;
end $$;

create table if not exists public.user_bans (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 500),
  banned_by uuid,
  banned_at timestamptz not null default now(),
  until timestamptz, -- null = no end
  lifted_at timestamptz,
  lifted_by uuid
);
create index if not exists user_bans_user_idx on public.user_bans (user_id, banned_at desc);
alter table public.user_bans enable row level security;
revoke all on public.user_bans from anon, authenticated;

-- ============================================================================================
-- 6. Internal data builders (no capability check; callers check)
-- ============================================================================================
create or replace function public.admin_reports_against(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (
    (select count(*) from public.reports r where
       (r.target_type = 'profile' and r.target_id = p_user)
       or (r.target_type = 'song' and r.target_id in (select s.id from public.songs s where s.owner_id = p_user))
       or (r.target_type = 'post' and r.target_id in (select x.id from public.posts x where x.author_id = p_user))
       or (r.target_type = 'comment' and r.target_id in (select c.id from public.comments c where c.author_id = p_user)))
    + (select count(*) from public.chat_reports cr join public.chat_messages m on m.id = cr.message_id where m.author_id = p_user)
    + (select count(*) from public.radio_reports rr join public.radio_tracks t on t.id = rr.track_id where t.uploader_id = p_user)
  )::int;
$$;

create or replace function public.admin_user_row(p_user uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', p.id, 'handle', p.handle::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
    'created_at', p.created_at, 'last_active_at', p.last_active_at,
    'songs', (select count(*) from public.songs s where s.owner_id = p.id)::int,
    'files', (select count(*) from public.radio_tracks t where t.uploader_id = p.id and t.status <> 'removed')::int,
    'reports_against', public.admin_reports_against(p.id),
    'role', public.admin_role_of(p.id),
    'banned_until', (select case when u.banned_until > now() then u.banned_until end from auth.users u where u.id = p.id),
    'email', case when public.admin_can('emails') then (select u.email::text from auth.users u where u.id = p.id) end)
  from public.profiles p where p.id = p_user;
$$;

create or replace function public.admin_mod_data(p_status text) returns json
language sql stable security definer set search_path = '' as $$
  with r as (
    select case when x.target_type in ('song','comment','post','profile') then x.target_type else 'other' end as kind,
           x.target_type, x.target_id, x.reason, x.created_at, x.status
    from public.reports x where p_status = 'all' or x.status = p_status
    union all
    select 'chat', 'chat', cr.message_id, cr.reason, cr.created_at, cr.status
    from public.chat_reports cr where p_status = 'all' or cr.status = p_status
    union all
    select 'radio_track', 'radio_track', rr.track_id, coalesce(rr.reason, ''), rr.created_at, rr.status
    from public.radio_reports rr where p_status = 'all' or rr.status = p_status
  ), g as (
    select r.kind, r.target_id, min(r.target_type) as target_type, count(*)::int as report_count,
      coalesce(array_agg(distinct r.reason) filter (where r.reason <> ''), array[]::text[]) as reasons,
      min(r.created_at) as first_at, max(r.created_at) as last_at,
      case when bool_or(r.status = 'open') then 'open' when bool_or(r.status = 'actioned') then 'actioned' else 'dismissed' end as status
    from r group by r.kind, r.target_id
  ), d as (
    select g.*,
      case g.kind
        when 'song' then (select s.title from public.songs s where s.id = g.target_id)
        when 'comment' then (select left(c.body, 140) from public.comments c where c.id = g.target_id)
        when 'post' then (select left(x.body, 140) from public.posts x where x.id = g.target_id)
        when 'profile' then (select coalesce(nullif(pr.display_name, ''), pr.handle::text) from public.profiles pr where pr.id = g.target_id)
        when 'chat' then (select left(m.body, 140) from public.chat_messages m where m.id = g.target_id)
        when 'radio_track' then (select s.title from public.radio_tracks t join public.songs s on s.id = t.song_id where t.id = g.target_id)
        else initcap(replace(g.target_type, '_', ' ')) end as preview,
      case g.kind
        when 'song' then (select s.owner_id from public.songs s where s.id = g.target_id)
        when 'comment' then (select c.author_id from public.comments c where c.id = g.target_id)
        when 'post' then (select x.author_id from public.posts x where x.id = g.target_id)
        when 'profile' then g.target_id
        when 'chat' then (select m.author_id from public.chat_messages m where m.id = g.target_id)
        when 'radio_track' then (select t.uploader_id from public.radio_tracks t where t.id = g.target_id)
        else null end as author_id,
      case g.kind
        when 'song' then coalesce((select s.hidden_at is not null from public.songs s where s.id = g.target_id), false)
        when 'comment' then coalesce((select c.hidden_at is not null from public.comments c where c.id = g.target_id), false)
        when 'post' then coalesce((select x.hidden_at is not null from public.posts x where x.id = g.target_id), false)
        when 'chat' then coalesce((select m.hidden_by_mod or m.deleted_at is not null from public.chat_messages m where m.id = g.target_id), false)
        when 'radio_track' then coalesce((select t.status <> 'active' from public.radio_tracks t where t.id = g.target_id), false)
        else false end as hidden
    from g
  )
  select coalesce(json_agg(json_build_object(
      'kind', d.kind, 'target_id', d.target_id, 'report_count', d.report_count, 'reasons', to_json(d.reasons),
      'first_at', d.first_at, 'last_at', d.last_at, 'preview', d.preview, 'author_id', d.author_id,
      'author_handle', (select pr.handle::text from public.profiles pr where pr.id = d.author_id),
      'hidden', d.hidden, 'status', d.status,
      'target_type', d.target_type) order by d.last_at desc), '[]'::json)
  from d;
$$;

create or replace function public.admin_provenance_data() returns json
language sql stable security definer set search_path = '' as $$
  with q as (
    select s.id as song_id, s.title, s.owner_id, s.made_with, s.made_plan, s.model_version, s.ai_level, s.radio_ok,
      s.provenance_status, s.provenance_source, s.created_at, s.hidden_at,
      t.id as file_id, t.status as file_status, t.rights_confirmed_at, t.stream_license_at, t.on_radio,
      (t.paid_download_confirmed_at is not null or coalesce(t.radio_grace_until > now(), false)) as plan_ok,
      (t.stream_license_at is not null or coalesce(t.stream_license_grace_until > now(), false)) as license_ok,
      public.radio_track_cleared(t) as cleared
    from public.songs s
    join public.radio_tracks t on t.id = (
      select t2.id from public.radio_tracks t2 where t2.song_id = s.id and t2.status = 'active'
      order by t2.created_at desc limit 1)
    where coalesce(s.provenance_source, '') <> 'admin_review'
  ), w as (
    select q.*, (q.cleared and q.on_radio and q.radio_ok and q.hidden_at is null) as ready from q
  )
  select coalesce(json_agg(json_build_object(
      'song_id', w.song_id, 'title', w.title,
      'handle', (select pr.handle::text from public.profiles pr where pr.id = w.owner_id),
      'made_with', w.made_with, 'made_plan', w.made_plan, 'model_version', w.model_version, 'ai_level', w.ai_level,
      'radio_ok', w.radio_ok, 'on_radio_now', w.ready, 'provenance_status', w.provenance_status, 'provenance_source', w.provenance_source,
      'file_id', w.file_id, 'file_status', w.file_status, 'rights_confirmed_at', w.rights_confirmed_at,
      'stream_license_at', w.stream_license_at, 'created_at', w.created_at,
      'blockers', to_json(array_remove(array[
        case when not w.radio_ok then case w.made_with
          when 'udio' then 'Udio songs never play on the radio'
          when 'eleven_music' then 'Eleven Music songs need an Enterprise license to play on the radio'
          else 'Songs from this tool can''t play on the radio' end end,
        case when w.hidden_at is not null then 'A moderator hid this song' end,
        case when not w.on_radio then 'The file is not offered for the radio (the artist or a reviewer turned it off)' end,
        case when not w.plan_ok then case w.made_with
          when 'suno' then 'The artist has not confirmed they downloaded it on a paid Suno plan'
          else 'The artist has not confirmed the plan they made it on' end end,
        case when not w.license_ok then 'The artist has not given ONUS the streaming permission yet' end
      ], null))
    ) order by w.created_at desc), '[]'::json)
  from w
  where not w.ready or w.provenance_status is null or w.provenance_status in ('unclear','no_record','error');
$$;

-- ============================================================================================
-- 7. Read RPCs
-- ============================================================================================
create or replace function public.admin_overview() returns json
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'utc')::date; v_out json;
begin
  perform public.admin_need('overview');
  if not exists (select 1 from public.admin_state where key = 'prune' and at > now() - interval '1 day') then
    perform public.admin_prune();
  end if;
  select json_build_object(
    'kpis', json_build_object(
      'members', (select count(*) from public.profiles)::int,
      'members_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days')::int,
      'songs', (select count(*) from public.songs)::int,
      'songs_7d', (select count(*) from public.songs where created_at > now() - interval '7 days')::int,
      'files', (select count(*) from public.radio_tracks where status <> 'removed')::int,
      'files_7d', (select count(*) from public.radio_tracks where status <> 'removed' and created_at > now() - interval '7 days')::int,
      'listeners_now', (select count(distinct anon_id) from public.analytics_events
                        where kind = 'radio_listen' and at > now() - interval '150 seconds')::int,
      'plays_24h', (select count(*) from public.analytics_events where kind = 'song_play' and at > now() - interval '24 hours')::int,
      'listen_minutes_24h', (select count(*) from public.analytics_events where kind = 'radio_listen' and at > now() - interval '24 hours')::int,
      'open_reports', json_array_length(public.admin_mod_data('open')),
      'open_errors', (select count(*) from public.error_groups where status = 'open')::int,
      'provenance_waiting', json_array_length(public.admin_provenance_data())),
    'series', (
      select json_agg(json_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'signups', (select count(*) from public.profiles p where (p.created_at at time zone 'utc')::date = d.day)::int,
        'songs', (select count(*) from public.songs s where (s.created_at at time zone 'utc')::date = d.day)::int,
        'plays', coalesce(e.plays, 0), 'listen_minutes', coalesce(e.minutes, 0)) order by d.day)
      from (select generate_series((v_today - 29)::timestamp, v_today::timestamp, interval '1 day')::date as day) d
      left join (
        select (a.at at time zone 'utc')::date as day,
          count(*) filter (where a.kind = 'song_play')::int as plays,
          count(*) filter (where a.kind = 'radio_listen')::int as minutes
        from public.analytics_events a
        where a.kind in ('song_play','radio_listen') and a.at >= (v_today - 29)::timestamp at time zone 'utc'
        group by 1) e on e.day = d.day),
    'recent', (
      select coalesce(json_agg(json_build_object('at', x.at, 'kind', x.kind, 'label', x.label, 'handle', x.handle) order by x.at desc), '[]'::json)
      from (
        select * from (
          select p.created_at as at, 'signup' as kind, coalesce(nullif(p.display_name, ''), p.handle::text) as label, p.handle::text as handle
          from public.profiles p order by p.created_at desc limit 10) a
        union all
        select * from (
          select s.created_at, 'song', s.title, pr.handle::text
          from public.songs s left join public.profiles pr on pr.id = s.owner_id order by s.created_at desc limit 10) b
        union all
        select * from (
          select t.created_at, 'file', s.title, pr.handle::text
          from public.radio_tracks t join public.songs s on s.id = t.song_id
          left join public.profiles pr on pr.id = t.uploader_id order by t.created_at desc limit 10) c
        order by 1 desc limit 10) x)
  ) into v_out;
  return v_out;
end $$;

create or replace function public.admin_analytics(p_days int default 30) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 90);
  v_today date := (now() at time zone 'utc')::date;
  v_from timestamptz;
  v_week0 timestamptz := date_trunc('week', now() at time zone 'utc') at time zone 'utc' - interval '7 weeks';
  v_out json;
begin
  perform public.admin_need('analytics');
  v_from := (v_today - (v_days - 1))::timestamp at time zone 'utc';
  with members as (
    select p.id, p.created_at, p.last_active_at from public.profiles p
  ), activity as (
    select a.user_id as uid, a.at from public.analytics_events a where a.user_id is not null and a.at >= least(v_from, v_week0)
    union all select m.id, m.created_at from members m
    union all select m.id, m.last_active_at from members m where m.last_active_at is not null
    union all select s.owner_id, s.created_at from public.songs s where s.created_at >= least(v_from, v_week0)
    union all select t.uploader_id, t.created_at from public.radio_tracks t where t.created_at >= least(v_from, v_week0)
  ), cohorts as (
    select date_trunc('week', m.created_at at time zone 'utc') as cw, m.id from members m
    where m.created_at >= v_week0
  )
  select json_build_object(
    'days', v_days,
    'series', (
      select json_agg(json_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'page_views', coalesce(e.page_views, 0), 'visitors', coalesce(e.visitors, 0),
        'song_plays', coalesce(e.song_plays, 0), 'radio_minutes', coalesce(e.radio_minutes, 0),
        'signups', (select count(*) from public.profiles p where (p.created_at at time zone 'utc')::date = d.day)::int,
        'songs', (select count(*) from public.songs s where (s.created_at at time zone 'utc')::date = d.day)::int,
        'likes', (select count(*) from public.song_likes l where (l.created_at at time zone 'utc')::date = d.day)::int
      ) order by d.day)
      from (select generate_series((v_today - (v_days - 1))::timestamp, v_today::timestamp, interval '1 day')::date as day) d
      left join (
        select (a.at at time zone 'utc')::date as day,
          count(*) filter (where a.kind = 'page_view')::int as page_views,
          count(distinct a.anon_id)::int as visitors,
          count(*) filter (where a.kind = 'song_play')::int as song_plays,
          count(*) filter (where a.kind = 'radio_listen')::int as radio_minutes
        from public.analytics_events a where a.at >= v_from group by 1) e on e.day = d.day),
    'funnel', (
      with f as (
        select m.id, m.created_at,
          exists (select 1 from public.songs s where s.owner_id = m.id) as has_song,
          exists (select 1 from public.radio_tracks t where t.uploader_id = m.id) as has_file,
          (coalesce(m.last_active_at >= m.created_at + interval '7 days', false)
            or exists (select 1 from public.analytics_events a where a.user_id = m.id and a.at >= m.created_at + interval '7 days')) as came_back
        from members m where m.created_at >= v_from)
      select json_build_array(
        json_build_object('step', 'Signed up', 'n', (select count(*) from f)::int),
        json_build_object('step', 'Added a song', 'n', (select count(*) from f where has_song)::int),
        json_build_object('step', 'Added a song file', 'n', (select count(*) from f where has_file)::int),
        json_build_object('step', 'Came back after a week', 'n', (select count(*) from f where came_back)::int))),
    'retention', (
      select coalesce(json_agg(json_build_object('cohort_week', to_char(co.cw, 'YYYY-MM-DD'), 'size', co.size, 'weeks', (
          select json_agg(case when co.cw + make_interval(weeks => k.k) > (now() at time zone 'utc') then null
                   else round(100.0 * (
                     select count(distinct ac.uid) from activity ac join cohorts c2 on c2.id = ac.uid
                     where c2.cw = co.cw
                       and ac.at at time zone 'utc' >= co.cw + make_interval(weeks => k.k)
                       and ac.at at time zone 'utc' < co.cw + make_interval(weeks => k.k + 1)) / co.size)::int end
                 order by k.k)
          from generate_series(0, 7) as k(k))) order by co.cw), '[]'::json)
      from (select c.cw, count(*)::int as size from cohorts c group by c.cw) co),
    'top_songs', (
      select coalesce(json_agg(json_build_object('song_id', t.song_id, 'title', s.title,
               'handle', (select pr.handle::text from public.profiles pr where pr.id = s.owner_id), 'plays', t.plays) order by t.plays desc), '[]'::json)
      from (select a.song_id, count(*)::int as plays from public.analytics_events a
            where a.kind = 'song_play' and a.at >= v_from and a.song_id is not null
            group by a.song_id order by 2 desc limit 10) t
      join public.songs s on s.id = t.song_id),
    'top_pages', (
      select coalesce(json_agg(json_build_object('path', t.path, 'views', t.views) order by t.views desc), '[]'::json)
      from (select a.path, count(*)::int as views from public.analytics_events a
            where a.kind = 'page_view' and a.at >= v_from and a.path is not null
            group by a.path order by 2 desc limit 10) t),
    'sources', (
      select coalesce(json_agg(json_build_object('ref', t.ref, 'visits', t.visits) order by t.visits desc), '[]'::json)
      from (select a.ref, count(*)::int as visits from public.analytics_events a
            where a.kind = 'page_view' and a.at >= v_from and a.ref is not null
            group by a.ref order by 2 desc limit 10) t)
  ) into v_out;
  return v_out;
end $$;

create or replace function public.admin_listeners() returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_out json; v_day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  perform public.admin_need('listeners');
  with pings as (
    select a.anon_id, a.channel_id, a.at from public.analytics_events a
    where a.kind = 'radio_listen' and a.at > now() - interval '7 days'
  ), marked as (
    select p.*, case when lag(p.at) over w is null or p.at - lag(p.at) over w >= interval '5 minutes' then 1 else 0 end as new_run
    from pings p window w as (partition by p.anon_id, p.channel_id order by p.at)
  ), runs as (
    select m.*, sum(m.new_run) over (partition by m.anon_id, m.channel_id order by m.at) as run_no from marked m
  ), sessions as (
    select r.channel_id, r.anon_id, r.run_no, count(*) as minutes from runs r group by 1, 2, 3
  ), per_channel as (
    select s.channel_id, count(*)::int as sessions_7d, round(avg(s.minutes), 1) as avg_min from sessions s group by 1
  ), peaks as (
    select b.channel_id, max(b.n)::int as peak from (
      select p.channel_id, count(distinct p.anon_id) as n
      from pings p group by p.channel_id, floor(extract(epoch from p.at) / 120)) b group by 1
  )
  select json_build_object(
    'channels', (
      select coalesce(json_agg(json_build_object(
        'channel_id', c.id, 'name', c.name, 'enabled', c.enabled,
        'listeners_now', (select count(distinct p.anon_id) from pings p where p.channel_id = c.id and p.at > now() - interval '150 seconds')::int,
        'minutes_today', (select count(*) from pings p where p.channel_id = c.id and p.at >= v_day)::int,
        'sessions_7d', coalesce(pc.sessions_7d, 0),
        'avg_session_min_7d', coalesce(pc.avg_min, 0),
        'peak_7d', coalesce(pk.peak, 0)) order by c.sort, c.id), '[]'::json)
      from public.radio_channels c
      left join per_channel pc on pc.channel_id = c.id
      left join peaks pk on pk.channel_id = c.id),
    'total_now', (select count(distinct p.anon_id) from pings p where p.at > now() - interval '150 seconds')::int,
    'hourly', (
      select json_agg(json_build_object('hour', to_char(h.hour at time zone 'utc', 'YYYY-MM-DD"T"HH24:00:00"Z"'),
        'listeners', (select count(distinct p.anon_id) from pings p where p.at >= h.hour and p.at < h.hour + interval '1 hour')::int) order by h.hour)
      from (select generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') as hour) h)
  ) into v_out;
  return v_out;
end $$;

create or replace function public.admin_users(p_query text default null, p_limit int default 50, p_offset int default 0) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(btrim(ltrim(btrim(coalesce(p_query, '')), '@'))), '');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_emails boolean;
  v_out json;
begin
  perform public.admin_need('users');
  v_emails := public.admin_can('emails');
  with m as (
    select p.id, p.created_at from public.profiles p
    where v_q is null
       or strpos(lower(p.handle::text), v_q) > 0
       or strpos(lower(p.display_name), v_q) > 0
       or (v_emails and exists (select 1 from auth.users u where u.id = p.id and strpos(lower(u.email::text), v_q) > 0))
  )
  select json_build_object(
    'total', (select count(*) from m)::int,
    'rows', (select coalesce(json_agg(public.admin_user_row(x.id) order by x.created_at desc), '[]'::json)
             from (select m.id, m.created_at from m order by m.created_at desc limit v_limit offset v_offset) x)
  ) into v_out;
  return v_out;
end $$;

create or replace function public.admin_user_detail(p_user uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_row json;
begin
  perform public.admin_need('users');
  v_row := public.admin_user_row(p_user);
  if v_row is null then raise exception 'That person was not found'; end if;
  return json_build_object(
    'profile', v_row,
    'counts', json_build_object(
      'songs', (select count(*) from public.songs where owner_id = p_user)::int,
      'files', (select count(*) from public.radio_tracks where uploader_id = p_user and status <> 'removed')::int,
      'comments', (select count(*) from public.comments where author_id = p_user)::int,
      'posts', (select count(*) from public.posts where author_id = p_user)::int,
      'likes_given', ((select count(*) from public.song_likes where user_id = p_user)
                      + (select count(*) from public.post_likes where user_id = p_user))::int,
      'follows', (select count(*) from public.follows where follower_id = p_user)::int,
      'followers', (select count(*) from public.follows where followee_id = p_user)::int),
    'bans', (select coalesce(json_agg(json_build_object(
               'id', b.id, 'reason', b.reason, 'banned_at', b.banned_at, 'until', b.until,
               'banned_by_handle', (select pr.handle::text from public.profiles pr where pr.id = b.banned_by),
               'lifted_at', b.lifted_at,
               'lifted_by_handle', (select pr.handle::text from public.profiles pr where pr.id = b.lifted_by)) order by b.banned_at desc), '[]'::json)
             from public.user_bans b where b.user_id = p_user),
    'audit', (select coalesce(json_agg(json_build_object('id', a.id, 'at', a.at, 'actor_handle', a.actor_handle, 'action', a.action,
                'target_type', a.target_type, 'target_id', a.target_id, 'detail', a.detail) order by a.id desc), '[]'::json)
              from (select * from public.admin_audit where target_type = 'user' and target_id = p_user::text order by id desc limit 20) a));
end $$;

create or replace function public.admin_songs(p_query text default null, p_filter text default 'all', p_limit int default 50, p_offset int default 0)
returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(btrim(coalesce(p_query, ''))), '');
  v_filter text := coalesce(p_filter, 'all');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_out json;
begin
  perform public.admin_need('songs');
  if v_filter not in ('all','hidden','on_radio','has_file','no_file') then raise exception 'That filter is not one ONUS knows'; end if;
  with m as (
    select s.id, s.created_at from public.songs s
    left join public.profiles pr on pr.id = s.owner_id
    where (v_q is null or strpos(lower(s.title), v_q) > 0 or strpos(lower(pr.handle::text), ltrim(v_q, '@')) > 0)
      and case v_filter
        when 'hidden' then s.hidden_at is not null
        when 'on_radio' then public.song_radio_ready(s.id)
        when 'has_file' then exists (select 1 from public.radio_tracks t where t.song_id = s.id and t.status <> 'removed')
        when 'no_file' then not exists (select 1 from public.radio_tracks t where t.song_id = s.id and t.status <> 'removed')
        else true end
  ), page as (
    select m.id, m.created_at from m order by m.created_at desc limit v_limit offset v_offset
  )
  select json_build_object(
    'total', (select count(*) from m)::int,
    'rows', (select coalesce(json_agg(json_build_object(
        'id', s.id, 'title', s.title,
        'handle', (select pr.handle::text from public.profiles pr where pr.id = s.owner_id),
        'owner_id', s.owner_id, 'created_at', s.created_at, 'made_with', s.made_with, 'made_plan', s.made_plan,
        'ai_level', s.ai_level, 'radio_ok', s.radio_ok, 'on_radio_now', public.song_radio_ready(s.id), 'provenance_status', s.provenance_status,
        'has_file', f.status is not null and f.status <> 'removed',
        'file_status', f.status,
        'plays_30d', (select count(*) from public.analytics_events a where a.kind = 'song_play' and a.song_id = s.id and a.at > now() - interval '30 days')::int,
        'likes', (select count(*) from public.song_likes l where l.song_id = s.id)::int,
        'hidden_at', s.hidden_at) order by p.created_at desc), '[]'::json)
      from page p join public.songs s on s.id = p.id
      left join lateral (
        select t.status::text as status from public.radio_tracks t where t.song_id = s.id
        order by (t.status = 'removed'), t.created_at desc limit 1) f on true)
  ) into v_out;
  return v_out;
end $$;

create or replace function public.admin_provenance_queue() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('provenance');
  return public.admin_provenance_data();
end $$;

create or replace function public.admin_mod_queue(p_status text default 'open') returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('moderate');
  if coalesce(p_status, 'open') not in ('open','dismissed','actioned','all') then raise exception 'That status is not one ONUS knows'; end if;
  return public.admin_mod_data(coalesce(p_status, 'open'));
end $$;

create or replace function public.admin_errors(p_status text default 'open') returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'utc')::date;
begin
  perform public.admin_need('errors');
  if coalesce(p_status, 'open') not in ('open','resolved','ignored','all') then raise exception 'That status is not one ONUS knows'; end if;
  return (
    select coalesce(json_agg(json_build_object(
      'fingerprint', g.fingerprint, 'source', g.source, 'message', g.message, 'count', g.count,
      'first_seen', g.first_seen, 'last_seen', g.last_seen, 'last_path', g.last_path, 'last_release', g.last_release,
      'status', g.status,
      'spark', (select json_agg((select count(*) from public.error_events e where e.fingerprint = g.fingerprint
                                   and e.at >= gs.d and e.at < gs.d + interval '1 day')::int order by gs.d)
                from generate_series((v_today - 6)::timestamp at time zone 'utc', v_today::timestamp at time zone 'utc', interval '1 day') as gs(d))
    ) order by g.last_seen desc), '[]'::json)
    from (select * from public.error_groups x where coalesce(p_status, 'open') = 'all' or x.status = coalesce(p_status, 'open')
          order by x.last_seen desc limit 200) g);
end $$;

create or replace function public.admin_error_events(p_fingerprint text) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('errors');
  return (select coalesce(json_agg(json_build_object('at', e.at, 'path', e.path, 'release', e.release, 'stack', e.stack) order by e.at desc), '[]'::json)
          from (select * from public.error_events where fingerprint = p_fingerprint order by at desc limit 20) e);
end $$;

create or replace function public.admin_health() returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_by json; v_min int;
begin
  perform public.admin_need('health');
  select json_agg(json_build_object('channel_id', c.id, 'name', c.name, 'minutes', x.mins) order by c.sort, c.id),
         min(x.mins)
  into v_by, v_min
  from public.radio_channels c
  cross join lateral (
    select greatest(0, floor(extract(epoch from (max(p.ends_at) - now())) / 60))::int as mins
    from public.radio_plays p where p.channel_id = c.id and p.ends_at > now()) x0
  cross join lateral (select coalesce(x0.mins, 0) as mins) x
  where c.enabled;
  return json_build_object(
    'db_now', now(),
    'last_event_at', (select max(at) from public.analytics_events),
    'events_24h', (select count(*) from public.analytics_events where at > now() - interval '24 hours')::int,
    'errors_24h', (select count(*) from public.error_events where at > now() - interval '24 hours')::int,
    'schedule_ahead_min', coalesce(v_min, 0),
    'schedule_by_channel', coalesce(v_by, '[]'::json),
    'tracks', json_build_object(
      'active', (select count(*) from public.radio_tracks where status = 'active')::int,
      'hidden', (select count(*) from public.radio_tracks where status = 'hidden')::int,
      'removed', (select count(*) from public.radio_tracks where status = 'removed')::int),
    'files_without_car', (select count(*) from public.radio_tracks where status = 'active' and car_r2_key is null)::int,
    'upload_secret_set', exists (select 1 from radio_private.settings where key = 'upload_secret' and char_length(value) >= 32),
    'stream_enabled', coalesce((select stream_enabled from public.radio_settings where id = 1), false),
    'flags', (select coalesce(json_agg(json_build_object('key', f.key, 'enabled', f.enabled) order by f.key), '[]'::json) from public.feature_flags f));
end $$;

create or replace function public.admin_roles_list() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('roles');
  return (
    select coalesce(json_agg(json_build_object(
      'user_id', x.user_id,
      'handle', (select pr.handle::text from public.profiles pr where pr.id = x.user_id),
      'display_name', (select pr.display_name from public.profiles pr where pr.id = x.user_id),
      'role', x.role, 'added_at', x.added_at,
      'added_by_handle', (select pr.handle::text from public.profiles pr where pr.id = x.added_by))
      order by array_position(array['owner','moderator','curator'], x.role), x.added_at), '[]'::json)
    from (
      select coalesce(a.user_id, r.user_id) as user_id,
        case when a.user_id is not null then 'owner' else r.role end as role,
        coalesce(r.added_at, a.added_at) as added_at, r.added_by
      from public.admin_roles r full join public.radio_admins a on a.user_id = r.user_id
      where a.user_id is not null or r.role <> 'owner') x);
end $$;

-- ============================================================================================
-- 8. Write RPCs (all audited)
-- ============================================================================================
create or replace function public.admin_error_set(p_fingerprint text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform public.admin_need('errors');
  if p_status is null or p_status not in ('open','resolved','ignored') then raise exception 'Pick open, resolved or ignored'; end if;
  select status into v_old from public.error_groups where fingerprint = p_fingerprint for update;
  if not found then raise exception 'That error was not found'; end if;
  update public.error_groups set status = p_status where fingerprint = p_fingerprint;
  perform public.admin_log('error.set', 'error', p_fingerprint, jsonb_build_object('from', v_old, 'to', p_status));
end $$;

create or replace function public.admin_mod_resolve(p_kind text, p_target uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), '');
  v_status text; v_n int := 0; v_m int; v_t record;
begin
  perform public.admin_need('moderate');
  if p_kind is null or p_kind not in ('song','comment','post','profile','chat','radio_track','other') then
    raise exception 'That kind of report is not one ONUS knows';
  end if;
  if p_action is null or p_action not in ('dismiss','hide','unhide','remove_file') then
    raise exception 'Pick dismiss, hide, unhide or remove file';
  end if;
  if p_target is null then raise exception 'Pick what to review'; end if;
  if p_action in ('hide','unhide') and p_kind in ('profile','other') then
    raise exception 'This kind of report can only be dismissed. To stop a person, ban them on the Users page';
  end if;
  if p_action = 'remove_file' and p_kind not in ('radio_track','song') then
    raise exception 'Only song files can be removed';
  end if;

  if p_action in ('hide','unhide') then
    if p_kind = 'song' then
      update public.songs set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That song was not found'; end if;
      if p_action = 'hide' then
        for v_t in select id from public.radio_tracks where song_id = p_target and status = 'active' loop
          perform public.radio_cut(v_t.id); -- take it out of the radio schedule now
        end loop;
      end if;
    elsif p_kind = 'comment' then
      update public.comments set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That comment was not found'; end if;
    elsif p_kind = 'post' then
      update public.posts set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That post was not found'; end if;
    elsif p_kind = 'chat' then
      update public.chat_messages set hidden_by_mod = (p_action = 'hide') where id = p_target;
      if not found then raise exception 'That message was not found'; end if;
    elsif p_kind = 'radio_track' then
      if p_action = 'hide' then
        update public.radio_tracks set status = 'hidden' where id = p_target and status = 'active';
      else
        update public.radio_tracks set status = 'active' where id = p_target and status = 'hidden';
      end if;
      if not exists (select 1 from public.radio_tracks where id = p_target) then raise exception 'That song file was not found'; end if;
    end if;
  elsif p_action = 'remove_file' then
    if p_kind = 'radio_track' then
      update public.radio_tracks set status = 'removed' where id = p_target and status <> 'removed';
      if not exists (select 1 from public.radio_tracks where id = p_target) then raise exception 'That song file was not found'; end if;
    else
      update public.radio_tracks set status = 'removed' where song_id = p_target and status <> 'removed';
    end if;
  end if;

  v_status := case when p_action in ('dismiss','unhide') then 'dismissed' else 'actioned' end;
  if p_kind = 'chat' then
    update public.chat_reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where message_id = p_target and status = 'open';
    get diagnostics v_n = row_count;
  elsif p_kind = 'radio_track' then
    update public.radio_reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where track_id = p_target and status = 'open';
    get diagnostics v_n = row_count;
  else
    update public.reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where target_id = p_target and status = 'open'
      and case when p_kind = 'other' then target_type not in ('song','comment','post','profile') else target_type = p_kind end;
    get diagnostics v_n = row_count;
    if p_kind = 'song' and p_action = 'remove_file' then
      -- reports on the removed files are settled too
      update public.radio_reports set status = 'actioned', reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
      where status = 'open' and track_id in (select id from public.radio_tracks where song_id = p_target);
      get diagnostics v_m = row_count;
      v_n := v_n + v_m;
    end if;
  end if;
  perform public.admin_log('mod.' || p_action, p_kind, p_target::text, jsonb_build_object('note', v_note, 'reports', v_n));
end $$;

create or replace function public.admin_user_ban(p_user uuid, p_days int default null, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz; v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 500)), '');
begin
  perform public.admin_need('ban');
  if p_user is null then raise exception 'Pick who to ban'; end if;
  if p_user = auth.uid() then raise exception 'You can''t ban yourself'; end if;
  if exists (select 1 from public.admin_roles where user_id = p_user)
     or exists (select 1 from public.radio_admins where user_id = p_user) then
    raise exception 'ONUS admins can''t be banned. Remove their role on the Team page first';
  end if;
  if p_days is not null and (p_days < 1 or p_days > 3650) then raise exception 'Pick between 1 and 3650 days, or no end'; end if;
  -- "No end" is 100 years, the same as Supabase's own ban for good ('infinity' can trip the sign-in server).
  v_until := now() + case when p_days is null then interval '100 years' else make_interval(days => p_days) end;
  update auth.users set banned_until = v_until where id = p_user;
  if not found then raise exception 'That person was not found'; end if;
  delete from auth.sessions where user_id = p_user; -- signs them out everywhere (refresh tokens go with the sessions)
  update public.user_bans set lifted_at = now(), lifted_by = auth.uid() where user_id = p_user and lifted_at is null;
  insert into public.user_bans (user_id, reason, banned_by, until)
  values (p_user, v_reason, auth.uid(), case when p_days is null then null else v_until end);
  perform public.admin_log('user.ban', 'user', p_user::text, jsonb_build_object('days', p_days, 'reason', v_reason));
end $$;

create or replace function public.admin_user_unban(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_need('ban');
  update auth.users set banned_until = null where id = p_user;
  if not found then raise exception 'That person was not found'; end if;
  update public.user_bans set lifted_at = now(), lifted_by = auth.uid() where user_id = p_user and lifted_at is null;
  perform public.admin_log('user.unban', 'user', p_user::text, '{}'::jsonb);
end $$;

create or replace function public.admin_role_set(p_handle text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_old text; v_handle text := lower(ltrim(btrim(coalesce(p_handle, '')), '@'));
begin
  perform public.admin_need('roles');
  if p_role is not null and p_role not in ('owner','moderator','curator') then
    raise exception 'Pick owner, moderator, curator or no role';
  end if;
  select p.id into v_user from public.profiles p where lower(p.handle::text) = v_handle;
  if not found then raise exception 'No ONUS member has that handle'; end if;
  if not exists (select 1 from auth.users u where u.id = v_user) then raise exception 'That member has no account to sign in with'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:admin:owners', 0));
  v_old := public.admin_role_of(v_user);
  if v_old = 'owner' and p_role is distinct from 'owner' then
    if not exists (select 1 from public.radio_admins where user_id <> v_user) then
      raise exception 'ONUS needs at least one owner. Make someone else an owner first';
    end if;
    delete from public.radio_admins where user_id = v_user;
  end if;
  if p_role is null then
    delete from public.admin_roles where user_id = v_user;
  else
    insert into public.admin_roles (user_id, role, added_by, added_at) values (v_user, p_role, auth.uid(), now())
    on conflict (user_id) do update set role = excluded.role, added_by = excluded.added_by, added_at = excluded.added_at;
    if p_role = 'owner' then
      insert into public.radio_admins (user_id, added_at) values (v_user, now()) on conflict (user_id) do nothing;
    end if;
  end if;
  perform public.admin_log('role.set', 'user', v_user::text, jsonb_build_object('handle', v_handle, 'from', v_old, 'to', p_role));
end $$;

create or replace function public.admin_provenance_set(p_song uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), '');
  v_last record; v_ids uuid[] := array[]::uuid[]; v_detail jsonb;
begin
  perform public.admin_need('provenance');
  if p_decision is null or p_decision not in ('approve','reject','reset') then raise exception 'Pick approve, reject or reset'; end if;
  perform 1 from public.songs where id = p_song for update;
  if not found then raise exception 'That song was not found'; end if;
  if p_decision = 'reject' then
    update public.songs set provenance_status = 'no_record', provenance_source = 'admin_review', provenance_checked_at = now()
    where id = p_song;
    with off as (
      update public.radio_tracks set on_radio = false where song_id = p_song and status <> 'removed' and on_radio returning id)
    select coalesce(array_agg(id), array[]::uuid[]) into v_ids from off;
    v_detail := jsonb_build_object('note', v_note, 'tracks_off', to_jsonb(v_ids));
  else
    update public.songs
    set provenance_status = case when p_decision = 'approve' then 'verified' end,
        provenance_source = case when p_decision = 'approve' then 'admin_review' end,
        provenance_checked_at = case when p_decision = 'approve' then now() end
    where id = p_song;
    -- undo what the last review took off the radio, if the last review was a reject
    select a.action, a.detail into v_last from public.admin_audit a
    where a.target_type = 'song' and a.target_id = p_song::text and a.action like 'provenance.%'
    order by a.id desc limit 1;
    if found and v_last.action = 'provenance.reject' and jsonb_typeof(v_last.detail->'tracks_off') = 'array' then
      with back as (
        update public.radio_tracks set on_radio = true
        where song_id = p_song and status <> 'removed' and not on_radio
          and id in (select (x)::uuid from jsonb_array_elements_text(v_last.detail->'tracks_off') as x)
        returning id)
      select coalesce(array_agg(id), array[]::uuid[]) into v_ids from back;
    end if;
    v_detail := jsonb_build_object('note', v_note, 'tracks_on', to_jsonb(v_ids));
  end if;
  perform public.admin_log('provenance.' || p_decision, 'song', p_song::text, v_detail);
end $$;

-- ============================================================================================
-- 9. Grants
-- ============================================================================================
-- Internal helpers: no client may call them.
revoke all on function public.admin_caps_for(text) from public, anon, authenticated;
revoke all on function public.admin_role_of(uuid) from public, anon, authenticated;
revoke all on function public.admin_need(text) from public, anon, authenticated;
revoke all on function public.admin_log(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.admin_prune() from public, anon, authenticated;
revoke all on function public.analytics_ref_host(text) from public, anon, authenticated;
revoke all on function public.admin_err_norm(text) from public, anon, authenticated;
revoke all on function public.admin_reports_against(uuid) from public, anon, authenticated;
revoke all on function public.admin_user_row(uuid) from public, anon, authenticated;
revoke all on function public.admin_mod_data(text) from public, anon, authenticated;
revoke all on function public.admin_provenance_data() from public, anon, authenticated;
revoke all on function public.radio_tracks_flag_guard() from public, anon, authenticated;
revoke all on function public.content_hidden_guard() from public, anon, authenticated;

-- Tracking: anyone, rate limited.
revoke all on function public.track_events(jsonb) from public;
revoke all on function public.log_client_error(jsonb) from public;
grant execute on function public.track_events(jsonb) to anon, authenticated;
grant execute on function public.log_client_error(jsonb) to anon, authenticated;

-- Console: signed-in users (each checks the caller's capability).
do $$
declare v_fn text;
begin
  foreach v_fn in array array[
    'public.admin_role()', 'public.admin_can(text)', 'public.admin_whoami()',
    'public.admin_audit_list(integer, bigint)', 'public.admin_flag_set(text, boolean)',
    'public.admin_overview()', 'public.admin_analytics(integer)', 'public.admin_listeners()',
    'public.admin_users(text, integer, integer)', 'public.admin_user_detail(uuid)',
    'public.admin_songs(text, text, integer, integer)', 'public.admin_provenance_queue()',
    'public.admin_provenance_set(uuid, text, text)', 'public.admin_mod_queue(text)',
    'public.admin_mod_resolve(text, uuid, text, text)', 'public.admin_user_ban(uuid, integer, text)',
    'public.admin_user_unban(uuid)', 'public.admin_errors(text)', 'public.admin_error_events(text)',
    'public.admin_error_set(text, text)', 'public.admin_health()', 'public.admin_roles_list()',
    'public.admin_role_set(text, text)'] loop
    execute format('revoke all on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end $$;
