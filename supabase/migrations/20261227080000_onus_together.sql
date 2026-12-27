-- Together (Dec 27 2026): listening parties, crews, city scenes, mentors and the invite chain.
-- Additive: new tables that only the functions below read and write, more words allowed in notifications.kind and
-- reports.target_type, and one trigger on radio_plays that tells people when a party they joined is about to start.
-- Charts are read from trending's own list, never worked out again here. Safe to run twice.
-- Undo: supabase/tests/together_undo.sql

do $$
declare v_def text; v_vals text[]; r record;
begin
  for r in select * from (values
      ('public.notifications', 'notifications_kind_check', 'kind', array['party_soon', 'crew_ask', 'crew_in', 'mentor_ask', 'mentor_yes', 'invite_in']),
      ('public.reports', 'reports_target_type_check', 'target_type', array['party', 'party_message', 'crew', 'mentor'])) x(tbl, con, col, more) loop
    select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = r.tbl::regclass and c.conname = r.con;
    if v_def is null then raise exception '% is missing', r.con; end if;
    select array_agg(distinct w) into v_vals from (
      select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
      union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
    if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read %', r.con; end if;
    if r.more <@ v_vals then continue; end if;
    execute format('alter table %s drop constraint %I', r.tbl, r.con);
    execute format('alter table %s add constraint %I check (%I = any (%L::text[]))', r.tbl, r.con, r.col, (select array_agg(distinct w order by w) from unnest(v_vals || r.more) w));
  end loop;
end $$;

create or replace function public.together_me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  return auth.uid();
end $$;
create or replace function public.together_person(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url) from public.profiles p where p.id = p_id;
$$;
create or replace function public.together_words(p text, p_max int, p_what text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(regexp_replace(coalesce(p, ''), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if v is null then raise exception '%', p_what; end if;
  if char_length(v) > p_max then raise exception 'That is too long. % letters is the most', p_max; end if;
  return v;
end $$;
create or replace function public.together_tell(p_to uuid, p_from uuid, p_kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, actor_id, kind)
  select p_to, p_from, p_kind where p_to is distinct from p_from
    and not exists (select 1 from public.notifications n where n.user_id = p_to and n.actor_id = p_from and n.kind = p_kind and n.created_at > now() - interval '10 minutes');
$$;

-- ================================================================ 1. listening parties
create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  told_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists parties_when on public.parties (ends_at);
create index if not exists parties_host on public.parties (host_id);
create table if not exists public.party_songs (
  party_id uuid not null references public.parties(id) on delete cascade,
  position smallint not null,
  song_id uuid not null references public.songs(id) on delete cascade,
  at_ms int not null,
  duration_ms int not null,
  primary key (party_id, position)
);
create index if not exists party_songs_song on public.party_songs (song_id);
create table if not exists public.party_people (
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  coming boolean not null default false,
  seen_at timestamptz,
  primary key (party_id, user_id)
);
create index if not exists party_people_user on public.party_people (user_id);
create table if not exists public.party_messages (
  id bigint generated always as identity primary key,
  key uuid not null default gen_random_uuid() unique,
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists party_messages_party on public.party_messages (party_id, id);
create index if not exists party_messages_user on public.party_messages (user_id, created_at desc);

create or replace function public.party_create(p_title text, p_songs uuid[], p_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_title text := public.together_words(p_title, 60, 'Give it a name'); v_n int := coalesce(cardinality(p_songs), 0);
  v_at timestamptz := coalesce(p_at, now() + interval '1 minute'); v_id uuid; v_ms int := 0; v_len int; i int;
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:party:' || v_uid, 0));
  if v_n not between 1 and 20 then raise exception 'Pick 1 to 20 songs'; end if;
  if (select count(distinct x) from unnest(p_songs) x) <> v_n then raise exception 'Each song goes in once'; end if;
  if v_at < now() - interval '1 minute' or v_at > now() + interval '30 days' then raise exception 'Pick a time in the next 30 days'; end if;
  if (select count(*) from public.parties p where p.host_id = v_uid and p.ends_at > now()) >= 3 then raise exception 'You have three parties planned. One has to end first'; end if;
  insert into public.parties (host_id, title, starts_at, ends_at) values (v_uid, v_title, v_at, v_at + interval '1 minute') returning id into v_id;
  for i in 1..v_n loop
    select t.duration_ms into v_len from public.radio_tracks t join public.songs s on s.id = t.song_id
      where t.id = public.radio_ready_track(p_songs[i]) and s.hidden_at is null and not public.radio_held(s.id) and not public.collab_blocked(v_uid, s.owner_id);
    if v_len is null then raise exception 'One of those songs cannot play here yet'; end if;
    insert into public.party_songs (party_id, position, song_id, at_ms, duration_ms) values (v_id, i, p_songs[i], v_ms, v_len);
    v_ms := v_ms + v_len + 1500;
  end loop;
  if v_ms > 3 * 3600000 then raise exception 'Three hours is the most'; end if;
  update public.parties set ends_at = v_at + make_interval(secs => v_ms / 1000.0) where id = v_id;
  insert into public.party_people (party_id, user_id, coming) values (v_id, v_uid, true);
  return v_id;
end $$;

create or replace function public.party_tell() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in update public.parties p set told_at = now() where p.told_at is null and p.starts_at between now() - interval '10 minutes' and now() + interval '10 minutes' returning p.id, p.host_id loop
    insert into public.notifications (user_id, actor_id, kind) select x.user_id, r.host_id, 'party_soon' from public.party_people x
      where x.party_id = r.id and x.coming and x.user_id <> r.host_id and not public.collab_blocked(x.user_id, r.host_id);
  end loop;
end $$;
create or replace function public.party_tell_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.parties p where p.told_at is null and p.starts_at < now() + interval '10 minutes' and p.ends_at > now()) then perform public.party_tell(); end if;
  delete from public.parties where ends_at < now() - interval '30 days';
  return null;
exception when others then return null; -- the radio never waits for a party
end $$;
drop trigger if exists party_tell on public.radio_plays;
create trigger party_tell after insert on public.radio_plays for each statement execute function public.party_tell_trigger();

create or replace function public.party_json(p public.parties) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'title', p.title, 'host', public.together_person(p.host_id), 'starts_at', p.starts_at, 'ends_at', p.ends_at,
    'songs', (select count(*) from public.party_songs s where s.party_id = p.id),
    'cover', (select public.radio_song_json(s.song_id) from public.party_songs s where s.party_id = p.id order by s.position limit 1),
    'here', (select count(*) from public.party_people x where x.party_id = p.id and x.seen_at > now() - interval '45 seconds'),
    'coming', coalesce((select x.coming from public.party_people x where x.party_id = p.id and x.user_id = auth.uid()), false));
$$;
create or replace function public.party_list() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.party_tell();
  delete from public.parties where ends_at < now() - interval '30 days';
  return coalesce((select jsonb_agg(public.party_json(p) order by p.starts_at) from (
    select * from public.parties x where x.ends_at > now() and (auth.uid() is null or not public.collab_blocked(auth.uid(), x.host_id)) order by x.starts_at limit 40) p), '[]'::jsonb);
end $$;

-- One look at a party: the clock, the songs, who is here and the chat after the last message this person has.
create or replace function public.party_look(p_id uuid, p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); p public.parties%rowtype; v_run boolean;
begin
  select * into p from public.parties x where x.id = p_id;
  if p.id is null or (v_uid is not null and public.collab_blocked(v_uid, p.host_id)) then raise exception 'That party is over or was called off'; end if;
  v_run := p.ends_at + interval '30 minutes' > now();
  if v_uid is not null and v_run then
    insert into public.party_people (party_id, user_id, seen_at) values (p.id, v_uid, now()) on conflict (party_id, user_id) do update set seen_at = now();
  end if;
  return public.party_json(p) || jsonb_build_object(
    'now_ms', round(extract(epoch from clock_timestamp()) * 1000), 'start_ms', round(extract(epoch from p.starts_at) * 1000), 'end_ms', round(extract(epoch from p.ends_at) * 1000),
    'mine', p.host_id is not distinct from v_uid, 'chat_open', v_run and now() > p.starts_at - interval '15 minutes',
    'list', (select jsonb_agg(public.radio_song_json(s.song_id) || jsonb_build_object('at_ms', s.at_ms, 'duration_ms', s.duration_ms,
      'audio_key', (select t.r2_key from public.radio_tracks t where t.id = public.radio_ready_track(s.song_id))) order by s.position) from public.party_songs s where s.party_id = p.id),
    'people', coalesce((select jsonb_agg(public.together_person(q.user_id)) from (select x.user_id from public.party_people x where x.party_id = p.id and x.seen_at > now() - interval '45 seconds' order by x.user_id = p.host_id desc, x.seen_at limit 12) q), '[]'::jsonb),
    'chat', case when v_uid is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'key', m.key, 'body', m.body, 'at', m.created_at, 'who', public.together_person(m.user_id)) order by m.id) from (
      select * from public.party_messages y where y.party_id = p.id and y.id > coalesce(p_after, 0) and y.hidden_at is null and not public.collab_blocked(v_uid, y.user_id)
        and not exists (select 1 from public.reports r where r.reporter_id = v_uid and r.target_type = 'party_message' and r.target_id = y.key)
      order by y.id desc limit 80) m), '[]'::jsonb) end,
    'gone', coalesce((select jsonb_agg(y.id) from public.party_messages y where y.party_id = p.id and y.hidden_at is not null), '[]'::jsonb));
end $$;

create or replace function public.party_coming(p_id uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  if not exists (select 1 from public.parties p where p.id = p_id and p.ends_at > now() and not public.collab_blocked(v_uid, p.host_id)) then raise exception 'That party is over or was called off'; end if;
  insert into public.party_people (party_id, user_id, coming) values (p_id, v_uid, p_on) on conflict (party_id, user_id) do update set coming = p_on;
  return p_on;
end $$;
create or replace function public.party_say(p_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_body text := public.together_words(p_body, 280, 'Write something first'); v_id bigint;
begin
  if not exists (select 1 from public.parties p where p.id = p_id and now() between p.starts_at - interval '15 minutes' and p.ends_at + interval '30 minutes' and not public.collab_blocked(v_uid, p.host_id)) then
    raise exception 'The chat opens 15 minutes before the party and closes half an hour after it'; end if;
  if (select count(*) from public.party_messages m where m.user_id = v_uid and m.created_at > now() - interval '10 seconds') >= 4 then raise exception 'That was quick. Wait a few seconds'; end if;
  insert into public.party_messages (party_id, user_id, body) values (p_id, v_uid, v_body) returning id into v_id;
  return v_id;
end $$;
-- Its writer, the host and the people who run the radio can take a message off.
create or replace function public.party_hush(p_key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  update public.party_messages m set hidden_at = now() where m.key = p_key and m.hidden_at is null
    and (m.user_id = v_uid or public.radio_is_admin() or exists (select 1 from public.parties p where p.id = m.party_id and p.host_id = v_uid));
  if not found then raise exception 'That message is gone already'; end if;
end $$;
-- A report takes a message off for the person who sends it at once, and for everyone when two people report it.
create or replace function public.together_report(p_type text, p_target uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  if p_type is null or p_type not in ('party', 'party_message', 'crew', 'mentor') then raise exception 'That cannot be reported here'; end if;
  if not ((p_type = 'party' and exists (select 1 from public.parties where id = p_target)) or (p_type = 'party_message' and exists (select 1 from public.party_messages where key = p_target))
      or (p_type = 'crew' and exists (select 1 from public.crews where id = p_target)) or (p_type = 'mentor' and exists (select 1 from public.mentor_offers where profile_id = p_target))) then raise exception 'That is gone already'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = v_uid and r.target_type = p_type and r.target_id = p_target) then return; end if;
  if (select count(*) from public.reports r where r.reporter_id = v_uid and r.created_at > now() - interval '1 hour') >= 20 then raise exception 'That is a lot of reports in an hour. Try again later'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason) values (v_uid, p_type, p_target, coalesce(nullif(btrim(left(p_reason, 500)), ''), 'Reported from the page'));
  if p_type = 'party_message' and (select count(distinct r.reporter_id) from public.reports r where r.target_type = p_type and r.target_id = p_target) >= 2 then
    update public.party_messages set hidden_at = coalesce(hidden_at, now()) where key = p_target;
  end if;
end $$;
create or replace function public.party_end(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.parties p where p.id = p_id and (p.host_id = public.together_me() or public.radio_is_admin());
  if not found then raise exception 'That party is over or was called off'; end if;
end $$;

-- ================================================================ 2. crews
create table if not exists public.crews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 30),
  about text check (about is null or char_length(about) between 1 and 140),
  created_at timestamptz not null default now()
);
create unique index if not exists crews_name on public.crews (lower(name));
create index if not exists crews_owner on public.crews (owner_id);
create table if not exists public.crew_people (
  crew_id uuid not null references public.crews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'in')),
  since timestamptz not null default now(),
  primary key (crew_id, user_id)
);
create index if not exists crew_people_user on public.crew_people (user_id);

create or replace function public.crew_make(p_name text, p_about text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_name text := public.together_words(p_name, 30, 'Give your crew a name'); v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:crew:' || v_uid, 0));
  if char_length(v_name) < 2 then raise exception 'Give your crew a name'; end if;
  if (select count(*) from public.crew_people c where c.user_id = v_uid and c.state = 'in') >= 3 then raise exception 'Three crews is the most for one person'; end if;
  if exists (select 1 from public.crews c where lower(c.name) = lower(v_name)) then raise exception 'There is a crew with that name. Pick another one'; end if;
  insert into public.crews (owner_id, name, about) values (v_uid, v_name, nullif(btrim(left(p_about, 140)), '')) returning id into v_id;
  insert into public.crew_people (crew_id, user_id, state) values (v_id, v_uid, 'in');
  return v_id;
end $$;
create or replace function public.crew_ask(p_crew uuid, p_handle text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_who uuid;
begin
  perform 1 from public.crews c where c.id = p_crew and c.owner_id = v_uid for update;
  if not found then raise exception 'Only the person who started the crew can ask people in'; end if;
  select p.id into v_who from public.profiles p where lower(p.handle::text) = lower(ltrim(btrim(p_handle), '@'));
  if v_who is null or public.collab_blocked(v_uid, v_who) then raise exception 'Nobody by that name is on ONUS'; end if;
  if exists (select 1 from public.crew_people c where c.crew_id = p_crew and c.user_id = v_who) then raise exception 'They are in already, or have your invite'; end if;
  if (select count(*) from public.crew_people c where c.crew_id = p_crew) >= 12 then raise exception 'A crew has room for 12'; end if;
  insert into public.crew_people (crew_id, user_id) values (p_crew, v_who);
  perform public.together_tell(v_who, v_uid, 'crew_ask');
end $$;
create or replace function public.crew_answer(p_crew uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_owner uuid;
begin
  select c.owner_id into v_owner from public.crews c join public.crew_people x on x.crew_id = c.id and x.user_id = v_uid and x.state = 'asked' where c.id = p_crew;
  if v_owner is null then raise exception 'That invite is gone'; end if;
  if not coalesce(p_yes, false) then delete from public.crew_people x where x.crew_id = p_crew and x.user_id = v_uid; return; end if;
  if (select count(*) from public.crew_people c where c.user_id = v_uid and c.state = 'in') >= 3 then raise exception 'Three crews is the most for one person'; end if;
  update public.crew_people set state = 'in', since = now() where crew_id = p_crew and user_id = v_uid;
  perform public.together_tell(v_owner, v_uid, 'crew_in');
end $$;
-- Leaving, or being taken out by the person who started it. When that person leaves, the one who has been in longest takes over.
create or replace function public.crew_leave(p_crew uuid, p_who uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_who uuid := coalesce(p_who, v_uid); v_owner uuid; v_next uuid;
begin
  select c.owner_id into v_owner from public.crews c where c.id = p_crew for update;
  if v_owner is null or (v_who <> v_uid and v_owner <> v_uid) then raise exception 'That crew is gone'; end if;
  delete from public.crew_people where crew_id = p_crew and user_id = v_who;
  if v_who = v_owner then
    select x.user_id into v_next from public.crew_people x where x.crew_id = p_crew and x.state = 'in' order by x.since limit 1;
    if v_next is null then delete from public.crews where id = p_crew; else update public.crews set owner_id = v_next where id = p_crew; end if;
  end if;
end $$;
create or replace function public.crew_end(p_crew uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.crews c where c.id = p_crew and (c.owner_id = public.together_me() or public.radio_is_admin());
  if not found then raise exception 'That crew is gone'; end if;
end $$;
-- The songs of these people in trending's order, then the rest, newest first.
create or replace function public.together_chart(p_people uuid[], p_n int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.radio_song_json(q.id) || jsonb_build_object('charting', q.score is not null) order by q.n), '[]'::jsonb) from (
    select s.id, c.score, row_number() over (order by c.score desc nulls last, s.created_at desc, s.id) n
    from public.songs s left join trending_private.chart c on c.song_id = s.id
    where s.owner_id = any (p_people) and s.hidden_at is null and (auth.uid() is null or not public.collab_blocked(auth.uid(), s.owner_id)) order by n limit p_n) q;
$$;
create or replace function public.crew_json(p_crew uuid, p_all boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'about', c.about, 'mine', c.owner_id is not distinct from auth.uid(),
    'state', (select x.state from public.crew_people x where x.crew_id = c.id and x.user_id = auth.uid()),
    'people', (select coalesce(jsonb_agg(public.together_person(x.user_id) || jsonb_build_object('state', x.state, 'starter', x.user_id = c.owner_id) order by x.state desc, x.since), '[]'::jsonb) from public.crew_people x
      where x.crew_id = c.id and (x.state = 'in' or c.owner_id is not distinct from auth.uid() or x.user_id is not distinct from auth.uid())),
    'chart', public.together_chart(array(select x.user_id from public.crew_people x where x.crew_id = c.id and x.state = 'in'), case when p_all then 20 else 1 end))
  from public.crews c where c.id = p_crew;
$$;
create or replace function public.crew_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.crew_json(q.id, false) order by q.n), '[]'::jsonb) from (
    select c.id, row_number() over (order by exists (select 1 from public.crew_people x where x.crew_id = c.id and x.user_id = auth.uid()) desc,
      (select max(t.score) from trending_private.chart t join public.songs s on s.id = t.song_id join public.crew_people x on x.user_id = s.owner_id and x.crew_id = c.id and x.state = 'in' where s.hidden_at is null) desc nulls last, c.created_at desc) n
    from public.crews c where auth.uid() is null or not public.collab_blocked(auth.uid(), c.owner_id) order by n limit 60) q;
$$;
create or replace function public.crew_get(p_crew uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select public.crew_json(p_crew, true) $$;

-- ================================================================ 3. city scenes
create table if not exists public.artist_cities (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  city text not null check (char_length(city) between 2 and 40),
  region text not null check (char_length(region) between 2 and 40),
  key text not null check (key ~ '^[a-z0-9-]{3,90}$'),
  since timestamptz not null default now()
);
create index if not exists artist_cities_key on public.artist_cities (key);
comment on table public.artist_cities is 'The city an artist chose to stand for. Typed by the artist, never worked out from anything.';

create or replace function public.city_region(p text) returns text
language sql immutable set search_path = '' as $$
  select coalesce((select x.short from (values ('alabama','AL'),('alaska','AK'),('arizona','AZ'),('arkansas','AR'),('california','CA'),('colorado','CO'),('connecticut','CT'),('delaware','DE'),('florida','FL'),('georgia','GA'),('hawaii','HI'),('idaho','ID'),('illinois','IL'),('indiana','IN'),('iowa','IA'),('kansas','KS'),('kentucky','KY'),('louisiana','LA'),('maine','ME'),('maryland','MD'),('massachusetts','MA'),('michigan','MI'),('minnesota','MN'),('mississippi','MS'),('missouri','MO'),('montana','MT'),('nebraska','NE'),('nevada','NV'),('new hampshire','NH'),('new jersey','NJ'),('new mexico','NM'),('new york','NY'),('north carolina','NC'),('north dakota','ND'),('ohio','OH'),('oklahoma','OK'),('oregon','OR'),('pennsylvania','PA'),('rhode island','RI'),('south carolina','SC'),('south dakota','SD'),('tennessee','TN'),('texas','TX'),('utah','UT'),('vermont','VT'),('virginia','VA'),('washington','WA'),('west virginia','WV'),('wisconsin','WI'),('wyoming','WY'),('united kingdom','UK')) x(long, short)
    where x.long = lower(btrim(p)) or x.short = upper(btrim(p))), initcap(btrim(p)));
$$;
create or replace function public.city_set(p_city text, p_region text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_city text; v_region text; v_key text;
begin
  if nullif(btrim(p_city), '') is null then delete from public.artist_cities where profile_id = v_uid; return null; end if;
  v_city := initcap(regexp_replace(public.together_words(p_city, 40, 'Type your city'), '\s+', ' ', 'g'));
  v_region := public.city_region(regexp_replace(public.together_words(p_region, 40, 'Add the state or country'), '\s+', ' ', 'g'));
  if v_city !~ '^[[:alpha:]][[:alpha:] .''-]+$' or v_region !~ '^[[:alpha:]][[:alpha:] .''-]+$' then raise exception 'A city and a state or country have letters only'; end if;
  v_key := btrim(regexp_replace(lower(translate(v_city || ' ' || v_region, 'áàâäãåéèêëíìîïóòôöõøúùûüñçÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕØÚÙÛÜÑÇ', 'aaaaaaeeeeiiiioooooouuuuncAAAAAAEEEEIIIIOOOOOOUUUUNC')), '[^a-z0-9]+', '-', 'g'), '-');
  if v_key !~ '^[a-z0-9-]{3,90}$' then raise exception 'Write the city in English letters'; end if;
  insert into public.artist_cities (profile_id, city, region, key) values (v_uid, v_city, v_region, v_key)
    on conflict (profile_id) do update set city = excluded.city, region = excluded.region, key = excluded.key, since = now();
  return v_key;
end $$;
create or replace function public.city_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('city', c.city, 'region', c.region, 'key', c.key) from public.artist_cities c where c.profile_id = auth.uid();
$$;
-- A scene opens when three artists with a song stand for it. Below that nobody but its own artists hears that it exists.
create or replace function public.city_artists(p_key text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.profile_id order by c.since), '{}') from public.artist_cities c where c.key = p_key and exists (select 1 from public.songs s where s.owner_id = c.profile_id and s.hidden_at is null);
$$;
create or replace function public.city_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', q.key, 'city', q.city, 'region', q.region, 'artists', q.n, 'top', public.together_chart(public.city_artists(q.key), 1)->0) order by q.n desc, q.city), '[]'::jsonb)
  from (select c.key, min(c.city) city, min(c.region) region, count(*) n from public.artist_cities c where exists (select 1 from public.songs s where s.owner_id = c.profile_id and s.hidden_at is null)
    group by c.key having count(*) >= 3 order by count(*) desc limit 100) q;
$$;
create or replace function public.city_get(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_who uuid[] := public.city_artists(p_key); v_own boolean; r record;
begin
  select min(c.city) city, min(c.region) region into r from public.artist_cities c where c.key = p_key;
  v_own := exists (select 1 from public.artist_cities c where c.key = p_key and c.profile_id = auth.uid());
  if r.city is null or (cardinality(v_who) < 3 and not v_own) then return null; end if;
  return jsonb_build_object('key', p_key, 'city', r.city, 'region', r.region, 'open', cardinality(v_who) >= 3, 'mine', v_own,
    'artists', case when cardinality(v_who) >= 3 then (select jsonb_agg(public.together_person(x) order by n) from unnest(v_who[1:24]) with ordinality u(x, n)) else '[]'::jsonb end,
    'count', case when cardinality(v_who) >= 3 then cardinality(v_who) end,
    'chart', case when cardinality(v_who) >= 3 then public.together_chart(v_who, 10) else '[]'::jsonb end);
end $$;

-- ================================================================ 4. mentors
create table if not exists public.mentor_offers (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  topics text[] not null check (cardinality(topics) between 1 and 5 and topics <@ array['prompts', 'lyrics', 'vocals', 'mixing', 'release', 'covers', 'live']),
  line text check (line is null or char_length(line) between 1 and 200),
  room smallint not null default 2 check (room between 1 and 5),
  open boolean not null default true,
  since timestamptz not null default now()
);
create table if not exists public.mentor_asks (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.profiles(id) on delete cascade,
  asker_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null,
  note text not null check (char_length(note) between 1 and 300),
  state text not null default 'asked' check (state in ('asked', 'on', 'no', 'done')),
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  check (mentor_id <> asker_id)
);
create unique index if not exists mentor_asks_one on public.mentor_asks (mentor_id, asker_id) where state in ('asked', 'on');
create index if not exists mentor_asks_asker on public.mentor_asks (asker_id);

create or replace function public.mentor_offer(p_topics text[], p_line text, p_room int, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_topics text[] := array(select distinct x from unnest(p_topics) x where x = any (array['prompts', 'lyrics', 'vocals', 'mixing', 'release', 'covers', 'live']));
begin
  if cardinality(v_topics) = 0 then raise exception 'Pick what you can help with'; end if;
  if cardinality(v_topics) > 5 then raise exception 'Five is the most'; end if;
  if (select count(*) from public.songs s where s.owner_id = v_uid and s.hidden_at is null) < 3 then raise exception 'Mentors have at least three songs on ONUS'; end if;
  insert into public.mentor_offers (profile_id, topics, line, room, open) values (v_uid, v_topics, nullif(btrim(left(p_line, 200)), ''), greatest(1, least(5, coalesce(p_room, 2))), coalesce(p_open, true))
    on conflict (profile_id) do update set topics = excluded.topics, line = excluded.line, room = excluded.room, open = excluded.open;
end $$;
create or replace function public.mentor_free(p_mentor uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, o.room - (select count(*)::int from public.mentor_asks a where a.mentor_id = o.profile_id and a.state = 'on')) from public.mentor_offers o where o.profile_id = p_mentor and o.open;
$$;
-- Mentors with room come first, then turns change every day so it is not always the same names on top.
create or replace function public.mentor_list(p_topic text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.together_person(q.profile_id) || jsonb_build_object('topics', q.topics, 'line', q.line, 'room', q.free, 'song', public.together_chart(array[q.profile_id], 1)->0,
      'asked', (select a.state from public.mentor_asks a where a.mentor_id = q.profile_id and a.asker_id = auth.uid() and a.state in ('asked', 'on'))) order by q.free = 0, q.turn), '[]'::jsonb)
  from (select o.*, public.mentor_free(o.profile_id) free, md5(o.profile_id::text || current_date::text) turn from public.mentor_offers o
    where o.open and (p_topic is null or p_topic = any (o.topics)) and (auth.uid() is null or not public.collab_blocked(auth.uid(), o.profile_id)) limit 100) q;
$$;
create or replace function public.mentor_ask(p_mentor uuid, p_topic text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_note text := public.together_words(p_note, 300, 'Say what you want help with');
begin
  if not exists (select 1 from public.mentor_offers o where o.profile_id = p_mentor and o.open and p_topic = any (o.topics)) or p_mentor = v_uid or public.collab_blocked(v_uid, p_mentor) then raise exception 'They are not taking questions about that now'; end if;
  if public.mentor_free(p_mentor) = 0 then raise exception 'They have no room right now. Try someone else'; end if;
  if exists (select 1 from public.mentor_asks a where a.mentor_id = p_mentor and a.asker_id = v_uid and (a.state in ('asked', 'on') or (a.state = 'no' and a.changed_at > now() - interval '30 days'))) then raise exception 'You have asked them already'; end if;
  if (select count(*) from public.mentor_asks a where a.asker_id = v_uid and a.state = 'asked') >= 3 then raise exception 'Three of yours wait for an answer. Give them a little time'; end if;
  insert into public.mentor_asks (mentor_id, asker_id, topic, note) values (p_mentor, v_uid, p_topic, v_note);
  perform public.together_tell(p_mentor, v_uid, 'mentor_ask');
end $$;
create or replace function public.mentor_answer(p_id uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_who uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:mentor:' || v_uid, 0));
  if coalesce(p_yes, false) and coalesce((select o.room - (select count(*) from public.mentor_asks a where a.mentor_id = v_uid and a.state = 'on') from public.mentor_offers o where o.profile_id = v_uid), 0) <= 0 then
    raise exception 'You have no room for one more. End one first, or make more room'; end if;
  update public.mentor_asks a set state = case when p_yes then 'on' else 'no' end, changed_at = now() where a.id = p_id and a.mentor_id = v_uid and a.state = 'asked' returning a.asker_id into v_who;
  if v_who is null then raise exception 'That question is gone'; end if;
  if p_yes then perform public.together_tell(v_who, v_uid, 'mentor_yes'); end if;
end $$;
-- Either of the two can end it, or take a question back.
create or replace function public.mentor_done(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me();
begin
  update public.mentor_asks a set state = 'done', changed_at = now() where a.id = p_id and v_uid in (a.mentor_id, a.asker_id) and a.state in ('asked', 'on');
  if not found then raise exception 'That is over already'; end if;
end $$;
create or replace function public.mentor_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'may', (select count(*) >= 3 from public.songs s where s.owner_id = auth.uid() and s.hidden_at is null),
    'offer', (select jsonb_build_object('topics', o.topics, 'line', o.line, 'room', o.room, 'open', o.open) from public.mentor_offers o where o.profile_id = auth.uid()),
    'asks', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'topic', a.topic, 'note', a.note, 'state', a.state, 'at', a.created_at, 'to_me', a.mentor_id = auth.uid(),
      'who', public.together_person(case when a.mentor_id = auth.uid() then a.asker_id else a.mentor_id end)) order by a.changed_at desc) from public.mentor_asks a
      where auth.uid() in (a.mentor_id, a.asker_id) and a.state in ('asked', 'on') and not public.collab_blocked(a.mentor_id, a.asker_id)), '[]'::jsonb));
$$;

-- ================================================================ 5. the invite chain
create table if not exists public.invited (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  by_id uuid not null references public.profiles(id) on delete cascade,
  since timestamptz not null default now(),
  check (profile_id <> by_id)
);
create index if not exists invited_by on public.invited (by_id);
comment on table public.invited is 'Who brought whom to ONUS. The new person says so by using the link, and can take it back in Settings.';

create or replace function public.invite_claim(p_handle text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.together_me(); v_by uuid;
begin
  select p.id into v_by from public.profiles p where lower(p.handle::text) = lower(ltrim(btrim(p_handle), '@'));
  -- Only somebody new, once, and never in a circle.
  if v_by is null or v_by = v_uid or public.collab_blocked(v_uid, v_by) or exists (select 1 from public.invited i where i.profile_id = v_uid)
    or not exists (select 1 from public.profiles p where p.id = v_uid and p.created_at > now() - interval '7 days')
    or not exists (select 1 from public.profiles a, public.profiles b where a.id = v_by and b.id = v_uid and a.created_at < b.created_at) then return false; end if;
  insert into public.invited (profile_id, by_id) values (v_uid, v_by) on conflict do nothing;
  perform public.together_tell(v_by, v_uid, 'invite_in');
  return true;
end $$;
create or replace function public.invite_from() returns text
language sql stable security definer set search_path = '' as $$ select p.handle::text from public.invited i join public.profiles p on p.id = i.by_id where i.profile_id = auth.uid() $$;
create or replace function public.invite_forget() returns void
language sql security definer set search_path = '' as $$ delete from public.invited where profile_id = auth.uid() $$;
-- The people this person brought, the people they brought, and so on, with what anyone can see about their songs.
create or replace function public.invite_chain() returns jsonb
language sql stable security definer set search_path = '' as $$
  with recursive tree as (
    select i.profile_id, i.by_id, i.since, 1 as step from public.invited i where i.by_id = auth.uid()
    union all select i.profile_id, i.by_id, i.since, t.step + 1 from public.invited i join tree t on t.profile_id = i.by_id where t.step < 6
  )
  select coalesce(jsonb_agg(public.together_person(t.profile_id) || jsonb_build_object('by', t.by_id, 'step', t.step, 'since', t.since,
      'songs', (select count(*) from public.songs s where s.owner_id = t.profile_id and s.hidden_at is null),
      'song', public.together_chart(array[t.profile_id], 1)->0) order by t.step, t.since), '[]'::jsonb)
  from (select * from tree where not public.collab_blocked(auth.uid(), profile_id) order by step, since limit 300) t;
$$;

-- ================================================================ who may call what
do $$
declare r record;
begin
  for r in select unnest(array['parties', 'party_songs', 'party_people', 'party_messages', 'crews', 'crew_people', 'artist_cities', 'mentor_offers', 'mentor_asks', 'invited']) t loop
    execute format('alter table public.%I enable row level security', r.t);
    execute format('revoke all on public.%I from public, anon, authenticated', r.t);
  end loop;
  for r in select p.oid::regprocedure::text f, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^(party|crew|city|mentor|invite|together)_' loop
    execute 'revoke all on function ' || r.f || ' from public, anon, authenticated';
    if r.n in ('party_list', 'party_look', 'crew_list', 'crew_get', 'city_list', 'city_get', 'mentor_list') then execute 'grant execute on function ' || r.f || ' to anon, authenticated';
    elsif r.n not in ('together_me', 'together_person', 'together_words', 'together_tell', 'together_chart', 'party_tell', 'party_tell_trigger', 'party_json', 'crew_json', 'city_region', 'city_artists', 'mentor_free') then
      execute 'grant execute on function ' || r.f || ' to authenticated';
    end if;
  end loop;
end $$;
