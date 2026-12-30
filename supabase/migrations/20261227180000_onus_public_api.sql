-- The public ONUS API (Dec 27 2026): other apps can look up public songs, artists and playlists, and what is on the
-- radio now. It only reads. The site's worker answers https://onus.social/api/v1/... and asks one function here,
-- public_api(key, route, params), which checks the key, counts the call, holds the limits and looks the answer up.
--
--   * Everything starts switched off: api_settings.enabled is false until an owner turns it on at /admin/api.
--   * A key belongs to one person. Only its SHA-256 hash is kept, so nobody can read a key back from here.
--   * Calling public_api() straight from the database address gives the same answers under the same limits.
--   * Left out of every answer: hidden songs, banned people, and anyone who said no in Settings (their songs, page and
--     playlists, their songs in other people's playlists, and the details of their songs on the radio).
--   * Never in any answer: song files and their addresses, e-mail, messages, plans, rights, file checks, account ids.
--   * Counted: calls per key per day, kept 90 days. No internet addresses and no search words are stored.
--
-- Limits (all three in api_settings): 1,000 calls a day for a key, 20,000 a day for the whole API, 60 a minute for a key.
-- The day starts at midnight UTC.
--
-- Additive: three tables, two columns on artist_permissions and new functions. Safe to run twice.
-- Undo: supabase/tests/public_api_undo.sql

-- ================================================================ 1. tables
create table if not exists public.api_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  per_key_daily integer not null default 1000 check (per_key_daily between 1 and 100000),
  total_daily integer not null default 20000 check (total_daily between 1 and 90000),
  per_key_minute integer not null default 60 check (per_key_minute between 1 and 600),
  updated_at timestamptz not null default now()
);
comment on table public.api_settings is 'One row: is the public API on, and its three limits. Changed with admin_api_settings_set().';
insert into public.api_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  hint text not null check (char_length(hint) = 4),
  created_at timestamptz not null default now(),
  last_used_on date,
  revoked_at timestamptz,
  revoked_by text check (revoked_by in ('owner', 'admin')),
  reason text check (char_length(reason) <= 300),
  daily_cap integer check (daily_cap between 1 and 100000),
  check ((revoked_at is null) = (revoked_by is null))
);
create index if not exists api_keys_owner_idx on public.api_keys (owner, created_at desc);
comment on table public.api_keys is 'Keys for the public API. key_hash is SHA-256 of the key: the key itself is shown once and never kept. daily_cap null = the default.';

-- One row per key per day. minute and minute_calls only hold the latest minute, for the short limit.
-- The spare room lets Postgres update the count in place.
create table if not exists public.api_usage (
  key_id uuid not null references public.api_keys(id) on delete cascade,
  day date not null,
  calls integer not null default 0 check (calls >= 0),
  minute timestamptz not null default '-infinity',
  minute_calls integer not null default 0 check (minute_calls >= 0),
  primary key (key_id, day)
) with (fillfactor = 60);
create index if not exists api_usage_day_idx on public.api_usage (day);
comment on table public.api_usage is 'Public API calls per key per day (midnight UTC), kept 90 days. No addresses, no search words.';

alter table public.api_settings enable row level security;
alter table public.api_keys enable row level security;
alter table public.api_usage enable row level security;
revoke all on public.api_settings, public.api_keys, public.api_usage from public, anon, authenticated;
-- No policies on purpose: every read and write goes through the functions below.

-- ================================================================ 2. the artist's own switch
alter table public.artist_permissions add column if not exists public_api boolean not null default true;
alter table public.artist_permissions add column if not exists public_api_at timestamptz;
comment on column public.artist_permissions.public_api is 'May other apps look this person up through the public API. No row = yes. Off works from the very next call.';

create or replace function public.public_api_set(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_on boolean := coalesce(p_on, false);
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  insert into public.artist_permissions (user_id, public_api, public_api_at) values (v_uid, v_on, now())
  on conflict (user_id) do update set public_api = excluded.public_api,
    public_api_at = case when artist_permissions.public_api = excluded.public_api then artist_permissions.public_api_at else now() end;
  return v_on;
end $$;
revoke all on function public.public_api_set(boolean) from public, anon;
grant execute on function public.public_api_set(boolean) to authenticated;

-- The person's own state. On unless they turned it off.
create or replace function public.public_api_mine() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.public_api from public.artist_permissions a where a.user_id = auth.uid()), true);
$$;
revoke all on function public.public_api_mine() from public, anon;
grant execute on function public.public_api_mine() to authenticated;

-- ================================================================ 3. small helpers (internal, nobody can call them)
-- Everyone the API must not mention: people who said no, and banned people.
create or replace function public.api_closed_people() returns table (user_id uuid)
language sql stable set search_path = '' as $$
  select a.user_id from public.artist_permissions a where not a.public_api
  union
  select b.user_id from public.user_bans b where b.lifted_at is null and (b.until is null or b.until > now());
$$;

-- Text as people type it: small letters, no accents.
create or replace function public.api_fold(p text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case when octet_length(p) = char_length(p) then lower(p)
    else lower(regexp_replace(normalize(p, NFKD), '[\u0300-\u036f]', '', 'g')) end;
$$;

create or replace function public.api_time(p timestamptz) returns text
language sql stable set search_path = '' as $$ select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;
create or replace function public.api_micros(p timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select (extract(epoch from p) * 1000000)::bigint $$;
create or replace function public.api_person_name(p_name text, p_handle text) returns text
language sql immutable set search_path = '' as $$ select coalesce(nullif(btrim(p_name), ''), p_handle) $$;
create or replace function public.api_person_json(p_name text, p_handle text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('handle', p_handle, 'name', public.api_person_name(p_name, p_handle), 'page', 'https://onus.social/u/' || p_handle);
$$;

create or replace function public.api_error(p_status int, p_code text, p_message text, p_more jsonb default '{}') returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('status', p_status, 'body', jsonb_build_object('error',
    jsonb_build_object('code', p_code, 'message', p_message, 'docs', 'https://onus.social/developers#errors'))) || p_more;
$$;

-- The four label names, by the names the site shows. Null when the artist hasn't picked one.
create or replace function public.api_label(p_level text) returns text
language sql immutable set search_path = '' as $$
  select case p_level when 'ai_generated' then 'AI' when 'ai_core' then 'AI+Human' when 'ai_production' then 'Human+AI' when 'no_ai' then 'Human' end;
$$;

-- ================================================================ 4. what an answer holds
-- The only places that turn rows into answers. Each field is named here on purpose: nothing new on a table leaks out.
create or replace function public.api_songs_json(p_ids uuid[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', s.title, 'artist', public.api_person_json(p.display_name, p.handle::text),
      'page', 'https://onus.social/songs/' || s.id,
      'description', nullif(btrim(s.description), ''),
      'genres', to_jsonb(s.genres), 'made_with', s.made_with, 'model_version', s.model_version, 'ai_label', public.api_label(s.ai_level),
      'source_url', coalesce(s.suno_url, s.source_url),
      'image', 'https://onus.social/og/song/' || s.id || '.png',
      'likes', (select count(*) from public.song_likes l where l.song_id = s.id),
      'added_at', public.api_time(s.created_at)) order by u.n), '[]'::jsonb)
  from unnest(p_ids) with ordinality u(id, n)
  join public.songs s on s.id = u.id and s.hidden_at is null
  join public.profiles p on p.id = s.owner_id;
$$;

create or replace function public.api_artists_json(p_ids uuid[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(public.api_person_json(p.display_name, p.handle::text) || jsonb_build_object(
      'bio', nullif(btrim(p.bio), ''), 'genres', to_jsonb(p.genres), 'tools', to_jsonb(p.ai_tools),
      'open_to_collabs', p.open_to_collabs, 'open_to_requests', p.open_to_requests,
      'song_count', (select count(*) from public.songs s where s.owner_id = p.id and s.hidden_at is null),
      'followers', (select count(*) from public.follows f where f.followee_id = p.id),
      'joined', to_char(p.created_at at time zone 'UTC', 'YYYY-MM')) order by u.n), '[]'::jsonb)
  from unnest(p_ids) with ordinality u(id, n) join public.profiles p on p.id = u.id;
$$;

create or replace function public.api_playlists_json(p_ids uuid[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'title', l.title, 'kind', l.kind, 'description', nullif(btrim(l.description), ''),
      'owner', public.api_person_json(p.display_name, p.handle::text), 'page', 'https://onus.social/playlists/' || l.id,
      'song_count', (select count(*) from public.playlist_songs x join public.songs s on s.id = x.song_id and s.hidden_at is null
        where x.playlist_id = l.id and s.owner_id not in (select c.user_id from public.api_closed_people() c))) order by u.n), '[]'::jsonb)
  from unnest(p_ids) with ordinality u(id, n) join public.playlists l on l.id = u.id join public.profiles p on p.id = l.owner_id;
$$;

-- ================================================================ 5. finding things
-- Each returns one page of ids, in order, with what the next page's cursor needs. Words are compared as plain text,
-- so % and _ mean nothing special. Every word has to be somewhere in the title, the artist's name, handle or genres.
create or replace function public.api_find_songs(p_words text[], p_artist uuid, p_genre text, p_made_with text, p_level text, p_liked boolean,
  p_after_likes bigint, p_after_at timestamptz, p_after_id uuid, p_limit int) returns table (id uuid, at timestamptz, likes bigint)
language plpgsql stable set search_path = '' as $$
begin
  if p_liked then
    return query
      select s.id, s.created_at, coalesce(k.n, 0) from public.songs s join public.profiles p on p.id = s.owner_id
      left join (select l.song_id, count(*) as n from public.song_likes l group by l.song_id) k on k.song_id = s.id
      cross join lateral (select case when cardinality(p_words) = 0 then '' else public.api_fold(concat_ws(E'\n', s.title, p.display_name, p.handle::text, array_to_string(s.genres, E'\n'))) end as hay offset 0) h
      where s.hidden_at is null and s.owner_id not in (select c.user_id from public.api_closed_people() c)
        and (p_artist is null or s.owner_id = p_artist)
        and (p_made_with is null or s.made_with = p_made_with) and (p_level is null or s.ai_level = p_level)
        and (p_genre is null or exists (select 1 from unnest(s.genres) g where lower(g) = p_genre))
        and (p_after_id is null or (coalesce(k.n, 0), s.created_at, s.id) < (p_after_likes, p_after_at, p_after_id))
        and not exists (select 1 from unnest(p_words) w where strpos(h.hay, w) = 0)
      order by coalesce(k.n, 0) desc, s.created_at desc, s.id desc limit p_limit;
  else
    return query
      select s.id, s.created_at, 0::bigint from public.songs s join public.profiles p on p.id = s.owner_id
      cross join lateral (select case when cardinality(p_words) = 0 then '' else public.api_fold(concat_ws(E'\n', s.title, p.display_name, p.handle::text, array_to_string(s.genres, E'\n'))) end as hay offset 0) h
      where s.hidden_at is null and s.owner_id not in (select c.user_id from public.api_closed_people() c)
        and (p_artist is null or s.owner_id = p_artist)
        and (p_made_with is null or s.made_with = p_made_with) and (p_level is null or s.ai_level = p_level)
        and (p_genre is null or exists (select 1 from unnest(s.genres) g where lower(g) = p_genre))
        and (p_after_id is null or (s.created_at, s.id) < (p_after_at, p_after_id))
        and not exists (select 1 from unnest(p_words) w where strpos(h.hay, w) = 0)
      order by s.created_at desc, s.id desc limit p_limit;
  end if;
end $$;

create or replace function public.api_find_artists(p_words text[], p_genre text, p_after_at timestamptz, p_after_id uuid, p_limit int)
returns table (id uuid, at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.created_at from public.profiles p
  cross join lateral (select case when cardinality(p_words) = 0 then '' else public.api_fold(concat_ws(E'\n', p.display_name, p.handle::text, array_to_string(p.genres, E'\n'))) end as hay offset 0) h
  where p.id not in (select c.user_id from public.api_closed_people() c)
    and (p_genre is null or exists (select 1 from unnest(p.genres) g where lower(g) = p_genre))
    and (p_after_id is null or (p.created_at, p.id) < (p_after_at, p_after_id))
    and not exists (select 1 from unnest(p_words) w where strpos(h.hay, w) = 0)
  order by p.created_at desc, p.id desc limit p_limit;
$$;

create or replace function public.api_find_playlists(p_words text[], p_artist uuid, p_kind text, p_after_at timestamptz, p_after_id uuid, p_limit int)
returns table (id uuid, at timestamptz)
language sql stable set search_path = '' as $$
  select l.id, l.created_at from public.playlists l join public.profiles p on p.id = l.owner_id
  cross join lateral (select case when cardinality(p_words) = 0 then '' else public.api_fold(concat_ws(E'\n', l.title, p.display_name, p.handle::text)) end as hay offset 0) h
  where l.owner_id not in (select c.user_id from public.api_closed_people() c)
    and (p_artist is null or l.owner_id = p_artist) and (p_kind is null or l.kind = p_kind)
    and (p_after_id is null or (l.created_at, l.id) < (p_after_at, p_after_id))
    and not exists (select 1 from unnest(p_words) w where strpos(h.hay, w) = 0)
  order by l.created_at desc, l.id desc limit p_limit;
$$;

-- What a channel plays now and the next song, from the schedule that is already there. radio_channel_now() would also
-- work the schedule out further ahead (it writes rows), so this only reads. A song that must stay out has no details.
create or replace function public.api_radio_now(p_channel text) returns jsonb
language sql stable set search_path = '' as $$
  with items as (
    select r.kind::text as kind, r.starts_at, r.ends_at,
      case when r.kind = 'song' and s.id is not null and s.owner_id not in (select c.user_id from public.api_closed_people() c) then s.id end as song_id
    from public.radio_plays r
    left join public.radio_tracks t on t.id = r.track_id and t.status = 'active' and t.on_radio
    left join public.songs s on s.id = t.song_id and s.hidden_at is null
    where r.channel_id = p_channel and r.ends_at > now() and r.starts_at < now() + interval '1 hour'
  ), picked as (
    (select 'now' as slot, i.* from items i where i.starts_at <= now() order by i.starts_at desc limit 1)
    union all
    (select 'next', i.* from items i where i.starts_at > now() and i.kind = 'song' order by i.starts_at limit 1)
  ), built as (
    select k.slot, jsonb_build_object('kind', k.kind, 'song', public.api_songs_json(array[k.song_id]) -> 0,
      'started_at', public.api_time(k.starts_at), 'ends_at', public.api_time(k.ends_at)) as item from picked k
  )
  select jsonb_build_object('now', (select b.item from built b where b.slot = 'now'), 'next', (select b.item from built b where b.slot = 'next'));
$$;

-- ================================================================ 6. looking one answer up
-- Raises ON400 (something in the call needs fixing) or ON404 (nothing there), with plain words. public_api() turns
-- both into answers.
create or replace function public.api_lookup(p_route text, p_params jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_p jsonb := coalesce(p_params, '{}'::jsonb); v_allowed text[]; v_bad text;
  v_words text[] := '{}'; v_limit int := 20; v_max int := 50; v_genre text; v_made text; v_level text; v_kind text; v_liked boolean := false;
  v_artist uuid; v_handle text; v_id uuid; v_ids uuid[]; v_next text; v_mark text; v_cur text[]; v_cl bigint; v_ct timestamptz; v_ci uuid;
  v_ch public.radio_channels%rowtype; v_open boolean; v_out jsonb;
begin
  v_allowed := case p_route
    when 'songs' then array['q', 'artist', 'genre', 'made_with', 'ai_label', 'sort', 'limit', 'cursor']
    when 'artist_songs' then array['handle', 'q', 'genre', 'made_with', 'ai_label', 'sort', 'limit', 'cursor']
    when 'artists' then array['q', 'genre', 'limit', 'cursor']
    when 'playlists' then array['q', 'artist', 'kind', 'limit', 'cursor']
    when 'search' then array['q', 'limit']
    when 'song' then array['id'] when 'playlist' then array['id'] when 'artist' then array['handle']
    when 'channels' then array[]::text[] when 'now' then array['channel'] end;
  if v_allowed is null then raise exception using errcode = 'ON404', message = 'There is nothing at this address. Check the list of paths in the docs.'; end if;
  if jsonb_typeof(v_p) <> 'object' or length(v_p::text) > 4000 then raise exception using errcode = 'ON400', message = 'This call is too long. Shorten it and try again.'; end if;
  select k into v_bad from jsonb_object_keys(v_p) k where k <> all (v_allowed) order by k limit 1;
  if v_bad is not null then
    raise exception using errcode = 'ON400', message = format('This path has no "%s". Use %s.', left(regexp_replace(v_bad, '[^A-Za-z0-9_-]', '', 'g'), 30),
      coalesce(nullif(array_to_string(array(select x from unnest(v_allowed) x where x not in ('id', 'handle')), ', '), ''), 'it without anything after the question mark'));
  end if;

  -- One thing by its id.
  if 'id' = any (v_allowed) then
    if coalesce(v_p ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception using errcode = 'ON400', message = 'The id in the address is not an ONUS id. Copy it from a list answer.';
    end if;
    v_id := (v_p ->> 'id')::uuid;
  end if;
  if p_route = 'song' then
    select s.id into v_id from public.songs s where s.id = v_id and s.hidden_at is null and s.owner_id not in (select c.user_id from public.api_closed_people() c);
    if v_id is null then raise exception using errcode = 'ON404', message = 'No song has this id, or it is not open to other apps.'; end if;
    return jsonb_build_object('data', public.api_songs_json(array[v_id]) -> 0);
  end if;
  if p_route = 'playlist' then
    select l.id into v_id from public.playlists l where l.id = v_id and l.owner_id not in (select c.user_id from public.api_closed_people() c);
    if v_id is null then raise exception using errcode = 'ON404', message = 'No playlist has this id, or it is not open to other apps.'; end if;
    select array_agg(q.id order by q.position, q.added_at, q.id) into v_ids from (
      select s.id, x.position, x.added_at from public.playlist_songs x join public.songs s on s.id = x.song_id and s.hidden_at is null
      where x.playlist_id = v_id and s.owner_id not in (select c.user_id from public.api_closed_people() c)
      order by x.position, x.added_at, s.id limit 500) q;
    return jsonb_build_object('data', (public.api_playlists_json(array[v_id]) -> 0) || jsonb_build_object('songs', public.api_songs_json(v_ids)));
  end if;

  -- Radio.
  if p_route = 'channels' then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'tagline', c.tagline, 'open', c.is_open, 'page', 'https://onus.social/radio?ch=' || c.id) order by c.sort, c.id), '[]'::jsonb)
      into v_out from (select ch.*, public.radio_channel_open(ch.id) as is_open from public.radio_channels ch where ch.enabled) c where c.is_open or c.show_closed;
    return jsonb_build_object('data', v_out, 'next', null);
  end if;
  if p_route = 'now' then
    select * into v_ch from public.radio_channels c where c.enabled and case when nullif(btrim(v_p ->> 'channel'), '') is null then c.live else c.id = lower(btrim(v_p ->> 'channel')) end order by c.sort limit 1;
    v_open := v_ch.id is not null and public.radio_channel_open(v_ch.id);
    if v_ch.id is null or not (v_open or v_ch.show_closed) then
      raise exception using errcode = 'ON404', message = 'No radio channel has this id. See /radio/channels for the ones there are.';
    end if;
    return jsonb_build_object('data', jsonb_build_object('channel', jsonb_build_object('id', v_ch.id, 'name', v_ch.name, 'tagline', v_ch.tagline, 'open', v_open, 'page', 'https://onus.social/radio?ch=' || v_ch.id))
      || case when v_open then public.api_radio_now(v_ch.id) else '{"now": null, "next": null}'::jsonb end);
  end if;

  -- One artist, or the artist a list is about.
  v_handle := case when 'handle' = any (v_allowed) then coalesce(v_p ->> 'handle', '') else nullif(btrim(v_p ->> 'artist'), '') end;
  if v_handle is not null then
    v_handle := ltrim(v_handle, '@');
    if v_handle !~ '^[A-Za-z0-9_]{3,24}$' then raise exception using errcode = 'ON400', message = 'An artist handle is 3 to 24 letters, numbers or underscores, like the one in their ONUS page link.'; end if;
    select p.id into v_artist from public.profiles p where p.handle operator(extensions.=) v_handle::extensions.citext and p.id not in (select c.user_id from public.api_closed_people() c);
    if v_artist is null and 'handle' = any (v_allowed) then raise exception using errcode = 'ON404', message = 'No artist has this handle, or they are not open to other apps.'; end if;
    if v_artist is null then return '{"data": [], "next": null}'::jsonb; end if;
  end if;
  if p_route = 'artist' then return jsonb_build_object('data', public.api_artists_json(array[v_artist]) -> 0); end if;

  -- Lists: check every filter, by name.
  if p_route = 'search' then v_limit := 5; v_max := 10; end if;
  if v_p ? 'limit' then
    if (v_p ->> 'limit') !~ '^[0-9]{1,4}$' or (v_p ->> 'limit')::int not between 1 and v_max then
      raise exception using errcode = 'ON400', message = format('"limit" has to be a whole number from 1 to %s.', v_max);
    end if;
    v_limit := (v_p ->> 'limit')::int;
  end if;
  if char_length(v_p ->> 'q') > 100 then raise exception using errcode = 'ON400', message = '"q" can be up to 100 characters. Search with fewer words.'; end if;
  select coalesce(array_agg(z.w), '{}') into v_words from (
    select distinct ltrim(x, '@') as w from unnest(regexp_split_to_array(public.api_fold(coalesce(v_p ->> 'q', '')), '\s+')) x where ltrim(x, '@') <> '' limit 12) z;
  if p_route = 'search' and cardinality(v_words) = 0 then raise exception using errcode = 'ON400', message = '"q" is missing. Add what to look for, like ?q=night+bus.'; end if;
  v_genre := lower(nullif(btrim(v_p ->> 'genre'), ''));
  if char_length(v_genre) > 60 then raise exception using errcode = 'ON400', message = '"genre" can be up to 60 characters.'; end if;
  v_made := nullif(btrim(v_p ->> 'made_with'), '');
  if v_made is not null and v_made not in ('suno', 'treblo', 'flow_music', 'eleven_music', 'udio', 'other') then
    raise exception using errcode = 'ON400', message = '"made_with" has to be suno, treblo, flow_music, eleven_music, udio or other.';
  end if;
  if nullif(btrim(v_p ->> 'ai_label'), '') is not null then
    -- A plus sign in an address arrives as a space unless it was written as %2B. Both work.
    v_level := case replace(lower(btrim(v_p ->> 'ai_label')), ' ', '+') when 'ai' then 'ai_generated' when 'ai+human' then 'ai_core' when 'human+ai' then 'ai_production' when 'human' then 'no_ai' end;
    if v_level is null then raise exception using errcode = 'ON400', message = '"ai_label" has to be AI, AI+Human, Human+AI or Human.'; end if;
  end if;
  v_kind := nullif(btrim(v_p ->> 'kind'), '');
  if v_kind is not null and v_kind not in ('playlist', 'album') then raise exception using errcode = 'ON400', message = '"kind" has to be playlist or album.'; end if;
  if nullif(btrim(v_p ->> 'sort'), '') is not null then
    if btrim(v_p ->> 'sort') not in ('newest', 'liked') then raise exception using errcode = 'ON400', message = '"sort" has to be newest or liked.'; end if;
    v_liked := btrim(v_p ->> 'sort') = 'liked';
  end if;
  -- A cursor is where the last page ended: the list it belongs to, likes, time and id.
  v_mark := case p_route when 'artists' then 'a' when 'playlists' then 'p' else case when v_liked then 'l' else 'n' end end;
  if nullif(btrim(v_p ->> 'cursor'), '') is not null then
    v_cur := regexp_match(btrim(v_p ->> 'cursor'), '^([alnp])-([0-9]{1,12})-([0-9]{1,16})-([0-9a-f]{32})$');
    if v_cur is null or v_cur[1] <> v_mark then raise exception using errcode = 'ON400', message = '"cursor" does not fit this list. Use the "next" value from the page before, with the same filters and sort.'; end if;
    v_cl := v_cur[2]::bigint; v_ct := timestamptz 'epoch' + v_cur[3]::bigint * interval '1 microsecond'; v_ci := v_cur[4]::uuid;
  end if;

  if p_route = 'search' then
    return jsonb_build_object('data', jsonb_build_object(
      'songs', public.api_songs_json(array(select f.id from public.api_find_songs(v_words, null, null, null, null, false, null, null, null, v_limit) f)),
      'artists', public.api_artists_json(array(select f.id from public.api_find_artists(v_words, null, null, null, v_limit) f)),
      'playlists', public.api_playlists_json(array(select f.id from public.api_find_playlists(v_words, null, null, null, null, v_limit) f))));
  end if;

  -- One more than asked for tells whether there is another page.
  if p_route = 'artists' then
    with f as (select x.*, row_number() over (order by x.at desc, x.id desc) as n from public.api_find_artists(v_words, v_genre, v_ct, v_ci, v_limit + 1) x)
    select array_agg(f.id order by f.n) filter (where f.n <= v_limit), max(concat_ws('-', v_mark, '0', public.api_micros(f.at), replace(f.id::text, '-', ''))) filter (where f.n = v_limit and exists (select 1 from f g where g.n > v_limit))
      into v_ids, v_next from f;
    v_out := public.api_artists_json(v_ids);
  elsif p_route = 'playlists' then
    with f as (select x.*, row_number() over (order by x.at desc, x.id desc) as n from public.api_find_playlists(v_words, v_artist, v_kind, v_ct, v_ci, v_limit + 1) x)
    select array_agg(f.id order by f.n) filter (where f.n <= v_limit), max(concat_ws('-', v_mark, '0', public.api_micros(f.at), replace(f.id::text, '-', ''))) filter (where f.n = v_limit and exists (select 1 from f g where g.n > v_limit))
      into v_ids, v_next from f;
    v_out := public.api_playlists_json(v_ids);
  else
    with f as (select x.*, row_number() over (order by x.likes desc, x.at desc, x.id desc) as n from public.api_find_songs(v_words, v_artist, v_genre, v_made, v_level, v_liked, v_cl, v_ct, v_ci, v_limit + 1) x)
    select array_agg(f.id order by f.n) filter (where f.n <= v_limit), max(concat_ws('-', v_mark, f.likes, public.api_micros(f.at), replace(f.id::text, '-', ''))) filter (where f.n = v_limit and exists (select 1 from f g where g.n > v_limit))
      into v_ids, v_next from f;
    v_out := public.api_songs_json(v_ids);
  end if;
  return jsonb_build_object('data', v_out, 'next', v_next);
end $$;

-- ================================================================ 7. the one door
-- Returns {status, body, limit, remaining, reset, retry_after}. The worker sends the key it was given and turns this into
-- the answer. Without a good key, over a limit, or while the API is off, it stops before any lookup and writes nothing.
create or replace function public.public_api(p_key text, p_route text, p_params jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_s public.api_settings%rowtype; v_k public.api_keys%rowtype; v_u public.api_usage%rowtype;
  v_now timestamptz := clock_timestamp(); v_day date := (clock_timestamp() at time zone 'UTC')::date; v_minute timestamptz := date_trunc('minute', clock_timestamp());
  v_cap int; v_used int; v_rate jsonb; v_reset bigint; v_answer jsonb;
begin
  select * into v_s from public.api_settings where id;
  if v_s.enabled is not true then return public.api_error(503, 'api_off', 'The ONUS API is switched off right now. Try again later.'); end if;
  if coalesce(p_key, '') = '' then return public.api_error(401, 'missing_key', 'Send your key with every call, in a header: Authorization: Bearer onus_... Make a free key at https://onus.social/developers.'); end if;
  if length(p_key) <> 45 or p_key !~ '^onus_[a-z2-9]{40}$' then return public.api_error(401, 'bad_key', 'This key is not right. Check that you copied all 45 characters, or make a new one at https://onus.social/developers.'); end if;
  select * into v_k from public.api_keys k where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if v_k.id is null then return public.api_error(401, 'bad_key', 'This key is not right. Check that you copied all 45 characters, or make a new one at https://onus.social/developers.'); end if;
  if v_k.revoked_at is not null or exists (select 1 from public.user_bans b where b.user_id = v_k.owner and b.lifted_at is null and (b.until is null or b.until > v_now)) then
    return public.api_error(403, 'key_off', case when v_k.revoked_by = 'owner' then 'This key was switched off by the person who made it. Make a new one at https://onus.social/developers.' else 'ONUS switched this key off. See your keys at https://onus.social/developers.' end);
  end if;

  v_cap := coalesce(v_k.daily_cap, v_s.per_key_daily);
  v_reset := extract(epoch from ((v_day + 1)::timestamp at time zone 'UTC'))::bigint;
  select * into v_u from public.api_usage u where u.key_id = v_k.id and u.day = v_day;
  v_used := coalesce(v_u.calls, 0);
  v_rate := jsonb_build_object('limit', v_cap, 'remaining', greatest(0, v_cap - v_used), 'reset', v_reset);
  if v_used < v_cap and not coalesce(v_u.minute >= v_minute and v_u.minute_calls >= v_s.per_key_minute, false) then
    if (select coalesce(sum(u.calls), 0) from public.api_usage u where u.day = v_day) >= v_s.total_daily then
      return public.api_error(429, 'over_daily_cap', 'The ONUS API has answered all the calls it can today. It starts again at midnight UTC.', v_rate || jsonb_build_object('retry_after', ceil(v_reset - extract(epoch from v_now))::int));
    end if;
    -- Two calls at the same moment can both get here, so the count itself checks the limits again.
    insert into public.api_usage as u (key_id, day, calls, minute, minute_calls) values (v_k.id, v_day, 1, v_minute, 1)
    on conflict (key_id, day) do update set calls = u.calls + 1, minute = greatest(u.minute, excluded.minute),
      minute_calls = case when u.minute >= excluded.minute then u.minute_calls + 1 else 1 end
      where u.calls < v_cap and not (u.minute >= excluded.minute and u.minute_calls >= v_s.per_key_minute)
    returning * into v_u;
    if found then
      v_used := v_u.calls;
      v_rate := v_rate || jsonb_build_object('remaining', greatest(0, v_cap - v_used));
      -- The key's first call of the day: note the date, and forget counts older than 90 days.
      if v_used = 1 then
        update public.api_keys set last_used_on = v_day where id = v_k.id;
        delete from public.api_usage where day < v_day - 90;
      end if;
      begin
        v_answer := public.api_lookup(p_route, p_params);
        return jsonb_build_object('status', 200, 'body', v_answer) || v_rate;
      exception
        when sqlstate 'ON400' then return public.api_error(400, 'bad_request', sqlerrm, v_rate);
        when sqlstate 'ON404' then return public.api_error(404, 'not_found', sqlerrm, v_rate);
        when others then
          raise warning 'public api %: %', left(p_route, 20), sqlerrm;
          return public.api_error(500, 'server', 'ONUS could not answer just now. Try again in a minute.', v_rate);
      end;
    end if;
    select * into v_u from public.api_usage u where u.key_id = v_k.id and u.day = v_day;
    v_used := v_u.calls;
    v_rate := v_rate || jsonb_build_object('remaining', greatest(0, v_cap - v_used));
  end if;
  if v_used >= v_cap then
    return public.api_error(429, 'over_daily_cap', format('This key has used its %s calls for today. It starts again at midnight UTC.', to_char(v_cap, 'FM999,999,999')), v_rate || jsonb_build_object('retry_after', ceil(v_reset - extract(epoch from v_now))::int));
  end if;
  return public.api_error(429, 'too_fast', format('That is more than %s calls in one minute. Wait a moment, then go on more slowly.', v_s.per_key_minute),
    v_rate || jsonb_build_object('retry_after', greatest(1, ceil(extract(epoch from v_minute + interval '1 minute' - v_now))::int)));
end $$;

do $$
declare r record;
begin
  -- Supabase lets anyone call a new function unless told not to. All of these are only for the functions above.
  for r in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('api_closed_people', 'api_fold', 'api_time', 'api_micros', 'api_person_name', 'api_person_json', 'api_error', 'api_label', 'api_songs_json', 'api_artists_json',
      'api_playlists_json', 'api_find_songs', 'api_find_artists', 'api_find_playlists', 'api_radio_now', 'api_lookup') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;
revoke all on function public.public_api(text, text, jsonb) from public;
grant execute on function public.public_api(text, text, jsonb) to anon, authenticated;
comment on function public.public_api(text, text, jsonb) is 'The public ONUS API: checks the key, counts the call, holds the limits, looks the answer up. Used by https://onus.social/api/v1.';

-- ================================================================ 8. a person's keys
create or replace function public.api_key_create(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')); v_rand bytea; v_key text; v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.api_settings s where s.id and s.enabled) then raise exception 'The ONUS API is switched off right now. Try again later'; end if;
  if char_length(v_name) not between 1 and 60 then raise exception 'Give the key a name of up to 60 characters, like the app it is for'; end if;
  if exists (select 1 from public.user_bans b where b.user_id = v_uid and b.lifted_at is null and (b.until is null or b.until > now())) then raise exception 'Your account can''t make keys right now'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:api-keys:' || v_uid::text, 0));
  if exists (select 1 from public.api_keys k where k.owner = v_uid and k.revoked_by = 'admin') then raise exception 'ONUS switched one of your keys off, so you can''t make a new one. Write to hello@onus.social'; end if;
  if (select count(*) from public.api_keys k where k.owner = v_uid and k.revoked_at is null) >= 2 then raise exception 'You already have 2 keys. Switch one off to make another'; end if;
  -- Otherwise a new key would be a way around the daily limit.
  if (select count(*) from public.api_keys k where k.owner = v_uid and k.created_at > now() - interval '24 hours') >= 3 then raise exception 'You made 3 keys in the last day. Make the next one tomorrow'; end if;
  -- 32 letters and numbers, without the ones that look alike, so each byte picks one evenly.
  v_rand := extensions.gen_random_bytes(40);
  select 'onus_' || string_agg(substr('abcdefghijkmnpqrstuvwxyz23456789', get_byte(v_rand, i) % 32 + 1, 1), '' order by i) into v_key from generate_series(0, 39) i;
  insert into public.api_keys (owner, name, key_hash, hint) values (v_uid, v_name, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), right(v_key, 4)) returning id into v_id;
  return jsonb_build_object('id', v_id, 'name', v_name, 'hint', right(v_key, 4), 'key', v_key);
end $$;

create or replace function public.api_keys_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_s public.api_settings%rowtype; v_day date := (now() at time zone 'UTC')::date;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_s from public.api_settings where id;
  return jsonb_build_object('open', v_s.enabled, 'per_key_daily', v_s.per_key_daily, 'per_key_minute', v_s.per_key_minute, 'max_keys', 2,
    'keys', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'hint', k.hint, 'created_at', k.created_at, 'last_used_on', k.last_used_on,
        'calls_today', coalesce((select u.calls from public.api_usage u where u.key_id = k.id and u.day = v_day), 0), 'daily_cap', coalesce(k.daily_cap, v_s.per_key_daily),
        'off_at', k.revoked_at, 'off_by', k.revoked_by, 'reason', case when k.revoked_by = 'admin' then k.reason end) order by k.revoked_at is not null, k.created_at desc)
      from public.api_keys k where k.owner = v_uid and (k.revoked_at is null or k.revoked_by = 'admin' or k.revoked_at > now() - interval '30 days')), '[]'::jsonb));
end $$;

create or replace function public.api_key_revoke(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.api_keys set revoked_at = now(), revoked_by = 'owner' where id = p_id and owner = auth.uid() and revoked_at is null;
  if not found and not exists (select 1 from public.api_keys k where k.id = p_id and k.owner = auth.uid()) then raise exception 'That key was not found'; end if;
end $$;

revoke all on function public.api_key_create(text), public.api_keys_mine(), public.api_key_revoke(uuid) from public, anon;
grant execute on function public.api_key_create(text), public.api_keys_mine(), public.api_key_revoke(uuid) to authenticated;

-- ================================================================ 9. the admin page (/admin/api)
-- Behind the 'flags' right (switching parts of ONUS on and off), which only owners have.
create or replace function public.admin_api_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'UTC')::date;
begin
  perform public.admin_need('flags');
  return jsonb_build_object(
    'settings', (select jsonb_build_object('enabled', s.enabled, 'per_key_daily', s.per_key_daily, 'total_daily', s.total_daily, 'per_key_minute', s.per_key_minute, 'updated_at', s.updated_at) from public.api_settings s where s.id),
    'days', (select jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'calls', coalesce(u.calls, 0), 'keys', coalesce(u.keys, 0)) order by d.day)
      from (select g::date as day from generate_series(v_day - 29, v_day, interval '1 day') g) d
      left join (select x.day, sum(x.calls)::int as calls, count(*)::int as keys from public.api_usage x where x.day >= v_day - 29 group by x.day) u on u.day = d.day),
    'opted_out', (select count(*) from public.artist_permissions a where not a.public_api),
    'keys_total', (select count(*) from public.api_keys),
    'keys', coalesce((select jsonb_agg(to_jsonb(q) - 'sort' order by q.sort, q.calls_7d desc, q.created_at desc) from (
      select k.id, k.owner as owner_id, p.handle::text as handle, k.name, k.hint, k.created_at, k.last_used_on, k.daily_cap, k.reason, k.revoked_at as off_at,
        coalesce((select u.calls from public.api_usage u where u.key_id = k.id and u.day = v_day), 0) as calls_today,
        coalesce((select sum(u.calls) from public.api_usage u where u.key_id = k.id and u.day > v_day - 7), 0)::int as calls_7d,
        case when k.revoked_by = 'admin' then 'off_admin' when k.revoked_by = 'owner' then 'off_owner'
          when exists (select 1 from public.user_bans b where b.user_id = k.owner and b.lifted_at is null and (b.until is null or b.until > now())) then 'banned' else 'on' end as state,
        (k.revoked_at is not null)::int as sort
      from public.api_keys k join public.profiles p on p.id = k.owner order by sort, k.last_used_on desc nulls last, k.created_at desc limit 300) q), '[]'::jsonb));
end $$;

-- Null leaves a setting as it is.
create or replace function public.admin_api_settings_set(p_enabled boolean default null, p_per_key_daily int default null, p_total_daily int default null, p_per_key_minute int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_old public.api_settings%rowtype; v_new public.api_settings%rowtype;
begin
  perform public.admin_need('flags');
  if p_per_key_daily not between 1 and 100000 then raise exception 'Calls a day for one key has to be between 1 and 100,000'; end if;
  if p_total_daily not between 1 and 90000 then raise exception 'Calls a day for the whole API has to be between 1 and 90,000'; end if;
  if p_per_key_minute not between 1 and 600 then raise exception 'Calls a minute for one key has to be between 1 and 600'; end if;
  select * into v_old from public.api_settings where id for update;
  update public.api_settings set enabled = coalesce(p_enabled, enabled), per_key_daily = coalesce(p_per_key_daily, per_key_daily),
    total_daily = coalesce(p_total_daily, total_daily), per_key_minute = coalesce(p_per_key_minute, per_key_minute), updated_at = now()
    where id returning * into v_new;
  if (v_old.enabled, v_old.per_key_daily, v_old.total_daily, v_old.per_key_minute) is distinct from (v_new.enabled, v_new.per_key_daily, v_new.total_daily, v_new.per_key_minute) then
    perform public.admin_log('api.settings', 'api', 'settings', jsonb_build_object('on', v_new.enabled, 'per_key_daily', v_new.per_key_daily, 'total_daily', v_new.total_daily, 'per_key_minute', v_new.per_key_minute));
  end if;
  return jsonb_build_object('enabled', v_new.enabled, 'per_key_daily', v_new.per_key_daily, 'total_daily', v_new.total_daily, 'per_key_minute', v_new.per_key_minute, 'updated_at', v_new.updated_at);
end $$;

create or replace function public.admin_api_key_off(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 300)), ''); v_owner uuid;
begin
  perform public.admin_need('flags');
  update public.api_keys set revoked_at = now(), revoked_by = 'admin', reason = v_reason where id = p_id and revoked_at is null returning owner into v_owner;
  if v_owner is null then
    if exists (select 1 from public.api_keys k where k.id = p_id) then raise exception 'This key is already off'; end if;
    raise exception 'That key was not found';
  end if;
  perform public.admin_log('api.key_off', 'api_key', p_id::text, jsonb_build_object('handle', (select p.handle::text from public.profiles p where p.id = v_owner), 'reason', v_reason));
end $$;

create or replace function public.admin_api_key_on(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_k public.api_keys%rowtype;
begin
  perform public.admin_need('flags');
  select * into v_k from public.api_keys where id = p_id for update;
  if v_k.id is null then raise exception 'That key was not found'; end if;
  if v_k.revoked_by = 'owner' then raise exception 'The person switched this key off themselves. They can make a new one'; end if;
  if v_k.revoked_at is null then return; end if;
  update public.api_keys set revoked_at = null, revoked_by = null, reason = null where id = p_id;
  perform public.admin_log('api.key_on', 'api_key', p_id::text, jsonb_build_object('handle', (select p.handle::text from public.profiles p where p.id = v_k.owner)));
end $$;

-- A limit of its own for one key. Null = the usual one.
create or replace function public.admin_api_key_cap(p_id uuid, p_cap int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  perform public.admin_need('flags');
  if p_cap not between 1 and 100000 then raise exception 'Calls a day for one key has to be between 1 and 100,000'; end if;
  update public.api_keys set daily_cap = p_cap where id = p_id returning owner into v_owner;
  if v_owner is null then raise exception 'That key was not found'; end if;
  perform public.admin_log('api.key_cap', 'api_key', p_id::text, jsonb_build_object('handle', (select p.handle::text from public.profiles p where p.id = v_owner), 'calls_a_day', p_cap));
end $$;

revoke all on function public.admin_api_overview(), public.admin_api_settings_set(boolean, int, int, int), public.admin_api_key_off(uuid, text), public.admin_api_key_on(uuid), public.admin_api_key_cap(uuid, int) from public, anon;
grant execute on function public.admin_api_overview(), public.admin_api_settings_set(boolean, int, int, int), public.admin_api_key_off(uuid, text), public.admin_api_key_on(uuid), public.admin_api_key_cap(uuid, int) to authenticated;
