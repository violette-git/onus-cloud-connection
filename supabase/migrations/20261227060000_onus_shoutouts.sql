-- Shout-outs (Dec 27 2026): a dedication for someone, or a short voice message, each with a song the station then plays.
-- Nothing is heard or shown before someone who runs the radio said yes, a report takes it off again, and a voice message's
-- file can only be reached by its sender and by them until it is on the air.
-- Additive; radio_extend_channel and radio_channel_now get one small edit each. Safe to run twice.
-- Undo: supabase/tests/shoutouts_undo.sql

create table if not exists public.radio_shouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('dedication', 'call')),
  song_id uuid not null references public.songs(id) on delete cascade,
  to_name text check (to_name is null or char_length(to_name) between 1 and 40),
  note text check (note is null or char_length(note) between 1 and 140),
  audio_key text check (audio_key is null or audio_key ~ '^calls/[0-9a-f]{32}\.wav$'),
  audio_ms int check (audio_ms is null or audio_ms between 1000 and 20500),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined')),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id) on delete set null,
  told_at timestamptz,
  created_at timestamptz not null default now(),
  constraint radio_shouts_call check (kind <> 'call' or audio_ms is not null),
  constraint radio_shouts_words check (kind <> 'dedication' or note is not null or to_name is not null)
);
create index if not exists radio_shouts_user on public.radio_shouts (user_id, created_at desc);
create index if not exists radio_shouts_status on public.radio_shouts (status, created_at);
create unique index if not exists radio_shouts_audio on public.radio_shouts (audio_key) where audio_key is not null;
create index if not exists radio_shouts_song on public.radio_shouts (song_id);
comment on table public.radio_shouts is 'Dedications and voice messages for ONUS Radio. Read and written only through the functions below.';
alter table public.radio_shouts enable row level security;
revoke all on public.radio_shouts from public, anon, authenticated;
alter table public.radio_plays add column if not exists shout_id uuid references public.radio_shouts(id) on delete set null;
create index if not exists radio_plays_shout on public.radio_plays (shout_id) where shout_id is not null;

do $$
declare v_def text; v_vals text[]; r record;
begin
  for r in select * from (values
      ('public.notifications', 'notifications_kind_check', 'kind', array['shout_new', 'shout_on']),
      ('public.radio_host_lines', 'radio_host_lines_kind_check', 'kind', array['dedication'])) x(tbl, con, col, more) loop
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
-- Said by the host. Who it is for stays on the screen: names are never recorded.
insert into public.radio_host_lines (id, kind, line) values
  ('dedication_01', 'dedication', 'This one is for someone. Look at your screen. It''s {title}, by {handle}.'),
  ('dedication_02', 'dedication', 'We have a dedication. Here is {title}, from {handle}.'),
  ('dedication_03', 'dedication', 'Somebody asked for this one, and it''s meant for someone. {title}, by {handle}.')
on conflict (id) do update set kind = excluded.kind, line = excluded.line;

-- ================================================================ the schedule
-- Plans the oldest approved shout-out, at most every third song, never inside or right before something that is booked.
create or replace function public.radio_shout_next(p_channel text, p_at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.radio_shouts%rowtype; v_track public.radio_tracks%rowtype; v_title text; v_handle text; v_from text; v_id text; v_line text; v_ms int; v_room int; v_n int;
begin
  if p_channel <> 'onus' then return false; end if;
  if exists (select 1 from (select p.shout_id, p.booking_id from public.radio_plays p where p.channel_id = p_channel and p.kind = 'song' order by p.starts_at desc limit 2) q where q.shout_id is not null) then return false; end if;
  select x.* into s from public.radio_shouts x where x.status = 'approved' and public.radio_ready_track(x.song_id) is not null and not public.radio_held(x.song_id)
    and not exists (select 1 from public.radio_plays p where p.shout_id = x.id)
    -- Told once means it was planned once: if that plan is thrown away it is planned again, but not for ever.
    and (x.told_at is null or x.told_at > now() - interval '2 hours')
  order by x.decided_at, x.id limit 1;
  if s.id is null then return false; end if;
  select t.* into v_track from public.radio_tracks t where t.id = public.radio_ready_track(s.song_id);
  -- Not one of the last three songs again.
  if v_track.id in (select p.track_id from public.radio_plays p where p.channel_id = p_channel and p.kind = 'song' order by p.starts_at desc limit 3) then return false; end if;
  v_room := public.radio_booking_room(p_channel, p_at);
  if v_room is not null and v_track.duration_ms + 24000 > v_room then return false; end if;
  select x.title, p.handle::text into v_title, v_handle from public.songs x left join public.profiles p on p.id = v_track.uploader_id where x.id = s.song_id;
  select p.handle::text into v_from from public.profiles p where p.id = s.user_id;
  if s.kind = 'call' and s.audio_key is not null then
    v_line := 'A message from @' || coalesce(v_from, 'a listener') || '.';
    v_ms := s.audio_ms + 700;
  else
    select count(*) into v_n from public.radio_host_lines l where l.kind = 'dedication';
    select l.id, l.line into v_id, v_line from public.radio_host_lines l where l.kind = 'dedication' order by l.id offset ((hashtextextended(s.id::text, 0) % v_n) + v_n) % v_n limit 1;
    v_line := public.radio_render(v_line, v_title, v_handle, null, null);
    v_ms := least(14000, greatest(4500, 1800 + 420 * coalesce(array_length(regexp_split_to_array(btrim(v_line), '\s+'), 1), 1)));
  end if;
  insert into public.radio_plays (kind, track_id, starts_at, ends_at, host_line, host_line_id, channel_id, shout_id)
  values ('host', v_track.id, p_at, p_at + make_interval(secs => v_ms / 1000.0), left(v_line, 400), v_id, p_channel, s.id);
  insert into public.radio_plays (kind, track_id, starts_at, ends_at, channel_id, shout_id)
  values ('song', v_track.id, p_at + make_interval(secs => v_ms / 1000.0), p_at + make_interval(secs => (v_ms + v_track.duration_ms) / 1000.0), p_channel, s.id);
  if s.told_at is null then
    update public.radio_shouts set told_at = now() where id = s.id;
    insert into public.notifications (user_id, actor_id, kind, song_id) values (s.user_id, null, 'shout_on', s.song_id);
  end if;
  return true;
end $$;

-- What listeners see with the song: who it is from, who it is for, the words. Only while it is approved.
create or replace function public.radio_shout_json(p_shout uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'kind', s.kind, 'from', p.handle::text, 'to', s.to_name, 'note', s.note, 'audio', s.audio_key)
  from public.radio_shouts s join public.profiles p on p.id = s.user_id where s.id = p_shout and s.status = 'approved';
$$;

do $$
declare v_def text; r record;
begin
  for r in select * from (values
    ('public.radio_extend_channel(text, timestamptz)', '    v_room := public.radio_booking_room(p_channel, v_end);',
     '    continue when public.radio_shout_next(p_channel, v_end);
    v_room := public.radio_booking_room(p_channel, v_end);'),
    ('public.radio_channel_now(text)', 'as line, p.host_id,', 'as line, p.host_id, p.shout_id,'),
    ('public.radio_channel_now(text)', '''cover_url'', i.cover_url)', '''cover_url'', i.cover_url),
      ''shout'', case when i.shout_id is not null then public.radio_shout_json(i.shout_id) end')) x(fn, was, now) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    continue when position(r.now in v_def) > 0;
    if (length(v_def) - length(replace(v_def, r.was, ''))) / length(r.was) <> 1 then raise exception '% changed: cannot find "%"', r.fn, r.was; end if;
    execute replace(v_def, r.was, r.now);
  end loop;
end $$;

-- ================================================================ sending
create or replace function public.radio_shout_check(p_song uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if public.radio_ready_track(p_song) is null or public.radio_held(p_song) then raise exception 'That song is not on ONUS Radio right now. Pick another one'; end if;
  if (select count(*) from public.radio_shouts s where s.user_id = v_uid and s.status = 'waiting') >= 2 then raise exception 'You have two waiting already. The next one can go in after an answer'; end if;
  if (select count(*) from public.radio_shouts s where s.user_id = v_uid and s.created_at > now() - interval '24 hours') >= 4 then raise exception 'That is four today. Try again tomorrow'; end if;
  return v_uid;
end $$;
create or replace function public.radio_shout_may(p_song uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.radio_shout_check(p_song) is not null $$;
create or replace function public.radio_shout_tell(p_shout uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, actor_id, kind, song_id)
  select a.user_id, s.user_id, 'shout_new', s.song_id from public.radio_shouts s, public.radio_admins a where s.id = p_shout and a.user_id <> s.user_id;
$$;
create or replace function public.radio_dedicate(p_song uuid, p_to text, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.radio_shout_check(p_song); v_id uuid;
begin
  if nullif(btrim(p_to), '') is null and nullif(btrim(p_note), '') is null then raise exception 'Say who it is for'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:shout:' || v_uid::text, 0));
  perform public.radio_shout_check(p_song);
  insert into public.radio_shouts (user_id, kind, song_id, to_name, note) values (v_uid, 'dedication', p_song, nullif(left(btrim(p_to), 40), ''), nullif(left(btrim(p_note), 140), '')) returning id into v_id;
  perform public.radio_shout_tell(v_id);
  return v_id;
end $$;
-- A voice message. Only the site's own upload route can make the ticket, so the file is really there and really this long.
create or replace function public.radio_call_add(p_song uuid, p_to text, p_note text, p_key text, p_bytes int, p_ms int, p_expires bigint, p_ticket text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.radio_shout_check(p_song); v_id uuid; v_secret text;
begin
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Voice messages are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then raise exception 'That took too long. Try again'; end if;
  if p_ticket is null or p_ticket <> encode(extensions.hmac(format('v1|%s|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, 'audio/wav', p_bytes, p_ms, p_expires), v_secret, 'sha256'), 'hex') then
    raise exception 'This message could not be checked. Try again'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:shout:' || v_uid::text, 0));
  perform public.radio_shout_check(p_song);
  insert into public.radio_shouts (user_id, kind, song_id, to_name, note, audio_key, audio_ms) values (v_uid, 'call', p_song, nullif(left(btrim(p_to), 40), ''), nullif(left(btrim(p_note), 140), ''), p_key, p_ms) returning id into v_id;
  perform public.radio_shout_tell(v_id);
  return v_id;
end $$;

create or replace function public.radio_shouts_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'to', s.to_name, 'note', s.note, 'status', s.status, 'created_at', s.created_at, 'song', public.radio_song_json(s.song_id),
    'audio', s.audio_key, 'at', (select min(p.starts_at) from public.radio_plays p where p.shout_id = s.id)) order by s.created_at desc), '[]'::jsonb)
  from (select * from public.radio_shouts x where x.user_id = auth.uid() and auth.uid() is not null order by x.created_at desc limit 20) s;
$$;
-- For the people who run the radio.
create or replace function public.radio_shouts_waiting() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.radio_is_admin() then raise exception 'Only the people who run the radio can see this' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'to', s.to_name, 'note', s.note, 'status', s.status, 'created_at', s.created_at, 'song', public.radio_song_json(s.song_id),
      'audio', s.audio_key, 'from', (select p.handle::text from public.profiles p where p.id = s.user_id), 'at', (select min(p.starts_at) from public.radio_plays p where p.shout_id = s.id)) order by (s.status = 'waiting') desc, s.created_at desc)
    from (select * from public.radio_shouts x where x.status = 'waiting' or x.decided_at > now() - interval '7 days' order by (x.status = 'waiting') desc, x.created_at desc limit 60) s), '[]'::jsonb);
end $$;
create or replace function public.radio_shout_decide(p_id uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.radio_is_admin() then raise exception 'Only the people who run the radio can do this' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  update public.radio_shouts set status = case when p_yes then 'approved' else 'declined' end, decided_at = now(), decided_by = auth.uid(), told_at = case when p_yes then null else told_at end where id = p_id;
  if not found then raise exception 'This one is gone'; end if;
  if not p_yes and exists (select 1 from public.radio_plays p where p.shout_id = p_id and p.starts_at > now()) then perform public.radio_replan(); end if;
end $$;
-- A listener reports one that is on the air: it leaves the screen at once and waits for another look.
create or replace function public.radio_shout_report(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.radio_shouts set status = 'waiting', decided_at = null where id = p_id and status = 'approved';
  if found then perform public.radio_shout_tell(p_id); end if;
end $$;
-- The sender takes it back. Answers the file to delete, if there is one.
create or replace function public.radio_shout_drop(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_key text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.radio_plays p where p.shout_id = p_id and p.starts_at > now()) then
    perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
    if exists (select 1 from public.radio_shouts s where s.id = p_id and s.user_id = auth.uid()) then perform public.radio_replan(); end if;
  end if;
  delete from public.radio_shouts where id = p_id and user_id = auth.uid() returning audio_key into v_key;
  if not found then raise exception 'This one is gone'; end if;
  return v_key;
end $$;
-- May this person hear the file? Its sender and the people who run the radio, any time.
create or replace function public.radio_call_heard_by(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.radio_shouts s where s.audio_key = p_key and (s.user_id = auth.uid() or public.radio_is_admin()));
$$;
-- Files nobody needs any more: a day after it played, or after a no. Each is answered once.
create or replace function public.radio_calls_done() returns text[]
language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  if auth.uid() is null then return '{}'; end if;
  with old as (select s.id, s.audio_key from public.radio_shouts s where s.audio_key is not null and (
      (s.status = 'declined' and s.decided_at < now() - interval '1 day') or exists (select 1 from public.radio_plays p where p.shout_id = s.id and p.ends_at < now() - interval '1 day')) limit 20),
  gone as (update public.radio_shouts s set audio_key = null from old where s.id = old.id)
  select coalesce(array_agg(audio_key), '{}') into v from old;
  return v;
end $$;

do $$
declare f text;
begin
  foreach f in array array['radio_shout_next(text, timestamptz)', 'radio_shout_json(uuid)', 'radio_shout_check(uuid)', 'radio_shout_tell(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['radio_dedicate(uuid, text, text)', 'radio_call_add(uuid, text, text, text, int, int, bigint, text)', 'radio_shout_may(uuid)', 'radio_shouts_mine()', 'radio_shouts_waiting()', 'radio_shout_decide(uuid, boolean)', 'radio_shout_report(uuid)',
      'radio_shout_drop(uuid)', 'radio_call_heard_by(text)', 'radio_calls_done()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
