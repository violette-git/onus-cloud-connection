-- ONUS Late Night Radio.
-- One station, one shared clock: everyone who tunes in hears the same song at the same second.
-- Creators send in their own ONUS songs as audio files they downloaded from their own Suno account.
-- The files live in Cloudflare R2 (bucket onus-radio) behind the Pages worker; this database keeps
-- the track list, the schedule (which doubles as the play log) and the host's lines.
--
-- Pieces:
--   radio_tracks        one row per song sent to the station (active, hidden pending review, removed)
--   radio_reports       one report per listener per track; 3 reports hide a track until it is reviewed
--   radio_plays         the schedule and play log: host breaks and songs with absolute start and end times
--   radio_host_lines    the host's line library (Vesper); one is picked per break and stored on the play row
--   radio_private       the upload secret shared with the worker (not exposed through the API)
--
-- RPCs: radio_now() (anon), radio_upload_allowance(), radio_add_track(...) (called by the worker
-- with the uploader's own token), radio_remove_track(uuid), radio_report(uuid, text).
--
-- Conventions follow onus_ideas_1_8: RLS on every table, (select auth.uid()) in policies, functions
-- with search_path = '', SECURITY DEFINER only where a rule cannot be expressed with RLS.
-- Moderation: a reviewer sets radio_tracks.status back to 'active' (and report_count to 0) or to
-- 'removed' with SQL. Hidden and removed tracks never play.

create extension if not exists pgcrypto with schema extensions;

create type public.radio_track_status as enum ('active','hidden','removed');
create type public.radio_item_kind as enum ('song','host');

-- =====================================================================
-- Tracks
-- =====================================================================
create table public.radio_tracks (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  r2_key text not null unique check (r2_key ~ '^radio/[0-9a-f]{32}\.(mp3|m4a)$'),
  content_type text not null check (content_type in ('audio/mpeg','audio/mp4')),
  byte_size integer not null check (byte_size between 1 and 20971520),
  duration_ms integer not null check (duration_ms between 30000 and 600000),
  rights_confirmed_at timestamptz not null,
  is_first_upload boolean not null default false,
  status public.radio_track_status not null default 'active',
  report_count integer not null default 0 check (report_count >= 0),
  status_changed_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.radio_tracks is 'Late Night Radio: a song its creator sent to the station as an audio file (stored in R2 under r2_key). Only active tracks are scheduled. rights_confirmed_at records when the uploader confirmed the song is theirs to share.';
comment on column public.radio_tracks.is_first_upload is 'True when this was the uploader''s first song on the station, so the host can welcome them.';
-- one live track per song (a removed one can be sent again)
create unique index radio_tracks_song_live_uq on public.radio_tracks(song_id) where status <> 'removed';
create index radio_tracks_uploader_idx on public.radio_tracks(uploader_id, created_at desc);
create index radio_tracks_active_idx on public.radio_tracks(status) where status = 'active';

alter table public.radio_tracks enable row level security;
-- listeners see active tracks; uploaders also see their own hidden and removed ones
create policy "radio_tracks read" on public.radio_tracks for select using (
  status = 'active' or uploader_id = (select auth.uid()));
-- no insert, update or delete policies: changes go through the RPCs below

-- =====================================================================
-- Reports
-- =====================================================================
create table public.radio_reports (
  track_id uuid not null references public.radio_tracks(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  primary key (track_id, reporter_id)
);
comment on table public.radio_reports is 'One report per listener per radio track. Three reports hide the track until a reviewer looks at it.';
create index radio_reports_reporter_idx on public.radio_reports(reporter_id);

alter table public.radio_reports enable row level security;
create policy "radio_reports read own" on public.radio_reports for select to authenticated using (
  reporter_id = (select auth.uid()));

-- =====================================================================
-- Host line library (the host is called Vesper)
-- Placeholders: {title} {handle} for the song coming up, {prev_title} {prev_handle} for the one before.
-- kinds: sign_on (first break after the station was quiet), station_id, intro, outro (names both),
-- first_upload (the uploader's first song on the station), late (dead of night, names no song).
-- =====================================================================
create table public.radio_host_lines (
  id text primary key,
  kind text not null check (kind in ('sign_on','station_id','intro','outro','first_upload','late')),
  line text not null check (char_length(line) between 10 and 200)
);
comment on table public.radio_host_lines is 'What the Late Night Radio host can say between songs. One line is picked per break by radio_extend and stored, rendered, on the play row.';
alter table public.radio_host_lines enable row level security;
create policy "radio_host_lines read" on public.radio_host_lines for select using (true);

insert into public.radio_host_lines (id, kind, line) values
  ('sign_on_01','sign_on','Vesper here. The transmitter is warm again and ONUS Late Night Radio is back on the air.'),
  ('sign_on_02','sign_on','Back on the air. This is ONUS Late Night Radio, and I''m Vesper. Let''s pick up where the night left off.'),
  ('sign_on_03','sign_on','Lamp on in the booth. ONUS Late Night Radio, with Vesper, starting again from the top of the stack.'),
  ('sign_on_04','sign_on','Good to be back. ONUS Late Night Radio, where every song was sent in by the person who made it.'),
  ('sign_on_05','sign_on','We drifted off for a while. Vesper again, on ONUS Late Night Radio, and the next song is already cued.'),
  ('station_id_01','station_id','You''re on ONUS Late Night Radio. Same song, same second, wherever you happen to be.'),
  ('station_id_02','station_id','ONUS Late Night Radio. Songs made on Suno, sent in by the people who made them.'),
  ('station_id_03','station_id','This is Vesper on ONUS Late Night Radio. No ads, no countdowns, just the next song.'),
  ('station_id_04','station_id','ONUS Late Night Radio, broadcasting from a borrowed tower and a very old chair.'),
  ('station_id_05','station_id','If you just tuned in, welcome. Everybody here hears the same thing at the same time. That''s the whole trick.'),
  ('station_id_06','station_id','ONUS Late Night Radio. Everything on this station was sent in by its maker.'),
  ('station_id_07','station_id','Vesper, keeping the dial warm on ONUS Late Night Radio.'),
  ('station_id_08','station_id','Station check. You''re hearing ONUS Late Night Radio, and you''re hearing it live.'),
  ('station_id_09','station_id','ONUS Late Night Radio. If a song moves you, go find its maker and tell them so.'),
  ('station_id_10','station_id','This frequency belongs to the people who make songs at strange hours. ONUS Late Night Radio.'),
  ('station_id_11','station_id','Vesper on the mic. The kettle''s on, the tower''s up, and the next song is coming.'),
  ('station_id_12','station_id','ONUS Late Night Radio. One station, one clock, one song at a time.'),
  ('intro_01','intro','Here''s {title}, from {handle}.'),
  ('intro_02','intro','Next up, {title}. Sent in by {handle}.'),
  ('intro_03','intro','This one is {title}, made by {handle}. Nudge the volume up a notch.'),
  ('intro_04','intro','{handle} sent us {title}. Let''s hear it.'),
  ('intro_05','intro','From the stack on my desk, {title} by {handle}.'),
  ('intro_06','intro','Put the phone face down for this one. {title}, from {handle}.'),
  ('intro_07','intro','{title}. That''s the name. {handle} made it. Here it is.'),
  ('intro_08','intro','Here comes {title}, straight from {handle}.'),
  ('intro_09','intro','Let''s go to {handle} for this one. It''s called {title}.'),
  ('intro_10','intro','A song called {title}, and the person behind it is {handle}.'),
  ('intro_11','intro','Next on the turntable that isn''t really a turntable, {title} by {handle}.'),
  ('intro_12','intro','{handle} made {title}, and now it''s your turn to hear it.'),
  ('intro_13','intro','Settle in. This is {title}, from {handle}.'),
  ('intro_14','intro','Fresh off the wire from {handle}, here''s {title}.'),
  ('intro_15','intro','Here''s one for the drive home, or the walk to the fridge. {title}, by {handle}.'),
  ('intro_16','intro','Pull the blanket up. {handle} is on next with {title}.'),
  ('outro_01','outro','That was {prev_title} from {prev_handle}. Now, {title} by {handle}.'),
  ('outro_02','outro','{prev_handle} with {prev_title}. Keep it rolling: here''s {handle} with {title}.'),
  ('outro_03','outro','You just heard {prev_title}, made by {prev_handle}. Up now, {title} from {handle}.'),
  ('outro_04','outro','{prev_title}, ladies, gentlemen and night owls. Thank you, {prev_handle}. Next, {handle} and {title}.'),
  ('outro_05','outro','That was {prev_handle}. Hold on to that feeling, because {title} by {handle} is next.'),
  ('outro_06','outro','{prev_title} by {prev_handle}, still ringing around the booth. Here''s {title}, from {handle}.'),
  ('outro_07','outro','If {prev_title} stuck with you, go find {prev_handle} on ONUS. Meanwhile, {title} by {handle}.'),
  ('outro_08','outro','From {prev_handle} to {handle}. That was {prev_title}, and this is {title}.'),
  ('outro_09','outro','{prev_handle} brought us {prev_title}. Passing the mic, so to speak, to {handle} with {title}.'),
  ('outro_10','outro','Somewhere, {prev_handle} is making the next one. That was {prev_title}. Here''s {title}, from {handle}.'),
  ('first_upload_01','first_upload','First time on the air for {handle}. This is {title}. Welcome to the station.'),
  ('first_upload_02','first_upload','A brand new voice on ONUS Late Night Radio. {handle} sent in their very first song, {title}.'),
  ('first_upload_03','first_upload','Big moment. {title} is the first song {handle} ever sent to this station.'),
  ('first_upload_04','first_upload','Say hello to {handle}, on the air for the first time. Here''s {title}.'),
  ('first_upload_05','first_upload','New on the dial: {handle}, with {title}. Glad you found us.'),
  ('first_upload_06','first_upload','{handle} just joined the broadcast. Their first song on the station is {title}.'),
  ('first_upload_07','first_upload','Every station needs new voices. Here''s the first song {handle} ever sent us, {title}.'),
  ('first_upload_08','first_upload','Straight from {handle}''s first upload: {title}. Let''s give it the whole room.'),
  ('late_01','late','It''s late somewhere, and wherever that is, this station is on.'),
  ('late_02','late','If you''re up at this hour, you''re in good company. Here''s the next one.'),
  ('late_03','late','The hour when the fridge hum gets loud. Vesper here, keeping you company.'),
  ('late_04','late','Quiet streets, slow traffic lights, and one more song. ONUS Late Night Radio.'),
  ('late_05','late','If you can''t sleep, don''t fight it. Stay with me a while.'),
  ('late_06','late','Whoever is still awake making songs right now, this station is for you.'),
  ('late_07','late','Three in the morning somewhere. The coffee''s cold and the music''s warm.'),
  ('late_08','late','Night shift, night owl, night bus. Whatever brought you here, glad you came.'),
  ('late_09','late','The rest of the house is asleep. Keep the volume where it is and lean in.'),
  ('late_10','late','Some songs only make sense after midnight. Let''s find out if this is one.'),
  ('late_11','late','Nobody watches the clock in here. Vesper, still on the air.'),
  ('late_12','late','Long night? Mine too. Here''s something to get us through the next few minutes.');

-- =====================================================================
-- Schedule and play log
-- A host break always comes right before the song it introduces (track_id names that song's track;
-- a break's line may name no song at all). starts_at and ends_at are absolute, so every listener
-- computes the same position: offset = now - starts_at.
-- =====================================================================
create table public.radio_plays (
  id bigint generated always as identity primary key,
  kind public.radio_item_kind not null,
  track_id uuid references public.radio_tracks(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  host_line text check (host_line is null or char_length(host_line) between 1 and 400),
  host_line_id text,
  -- AI HOST HOOK: a future job (service role only) may write a generated line here for an upcoming
  -- break. radio_now() shows it instead of host_line when present. Nothing writes it today.
  host_generated text check (host_generated is null or char_length(host_generated) between 1 and 400),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (kind = 'host' or track_id is not null),
  check (kind = 'song' or host_line is not null)
);
comment on table public.radio_plays is 'Late Night Radio schedule and play log. Rows are added ahead of time by radio_now() (lazily, under an advisory lock) and kept for 30 days.';
comment on column public.radio_plays.host_generated is 'Optional AI written host line for this break (not used yet). Shown instead of host_line when set.';
create index radio_plays_starts_idx on public.radio_plays(starts_at);
create index radio_plays_ends_idx on public.radio_plays(ends_at);
create index radio_plays_track_idx on public.radio_plays(track_id);

alter table public.radio_plays enable row level security;
-- no policies: listeners read the schedule only through radio_now()

-- =====================================================================
-- Private settings: the upload secret shared with the Pages worker (RADIO_UPLOAD_SECRET).
-- Set at deploy: insert into radio_private.settings values ('upload_secret', '<same value as the worker>');
-- =====================================================================
create schema if not exists radio_private;
revoke all on schema radio_private from public, anon, authenticated;
create table radio_private.settings (
  key text primary key,
  value text not null
);
revoke all on radio_private.settings from public, anon, authenticated;

-- =====================================================================
-- Schedule helpers
-- =====================================================================
create or replace function public.radio_render(p_line text, p_title text, p_handle text, p_prev_title text, p_prev_handle text)
returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(p_line,
    '{prev_title}', coalesce(p_prev_title, 'that last one')),
    '{prev_handle}', coalesce('@' || p_prev_handle, 'its maker')),
    '{title}', coalesce(p_title, 'the next song')),
    '{handle}', coalesce('@' || p_handle, 'its maker'));
$$;

-- Adds host breaks and songs until the schedule reaches at least 8 items and 20 minutes past p_now.
-- Callers hold the schedule advisory lock. Shuffle rule: a track does not come back until about 3 in 4
-- of the other active tracks have played (with 2 tracks they alternate; 1 track repeats).
create or replace function public.radio_extend(p_now timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_n int; v_window int; v_end timestamptz; v_items int; v_gap boolean; i int := 0;
  v_track public.radio_tracks%rowtype; v_title text; v_handle text;
  v_prev_title text; v_prev_handle text; v_last_line text;
  v_seed bigint; v_roll int; v_kind text; v_count int; v_pick int;
  v_line_id text; v_line text; v_words int; v_host_ms int;
begin
  select count(*) into v_n from public.radio_tracks where status = 'active';
  if v_n = 0 then return; end if;
  v_window := floor(v_n * 0.75)::int;
  loop
    select max(ends_at) into v_end from public.radio_plays;
    select count(*) into v_items from public.radio_plays where ends_at > p_now;
    exit when v_items >= 8 and v_end >= p_now + interval '20 minutes';
    exit when i >= 40;
    i := i + 1;
    v_gap := v_end is null or v_end < p_now - interval '2 minutes';
    v_end := greatest(coalesce(v_end, p_now), p_now);

    -- the next song: an active track that is not among the last v_window songs played
    select t.* into v_track from public.radio_tracks t
    where t.status = 'active'
      and t.id not in (
        select r.track_id from (
          select p.track_id from public.radio_plays p where p.kind = 'song' order by p.starts_at desc limit v_window
        ) r)
    order by random() limit 1;
    if not found then
      select t.* into v_track from public.radio_tracks t where t.status = 'active' order by random() limit 1;
    end if;
    select s.title, pr.handle into v_title, v_handle
    from public.songs s left join public.profiles pr on pr.id = v_track.uploader_id
    where s.id = v_track.song_id;

    -- the song before it, for outros (only when the station did not just come back from a quiet spell)
    v_prev_title := null; v_prev_handle := null;
    if not v_gap then
      select s.title, pr.handle into v_prev_title, v_prev_handle
      from public.radio_plays p
      join public.radio_tracks t on t.id = p.track_id
      join public.songs s on s.id = t.song_id
      left join public.profiles pr on pr.id = t.uploader_id
      where p.kind = 'song' and p.ends_at <= v_end
      order by p.starts_at desc limit 1;
    end if;

    -- which kind of line: a fixed function of the track and its start time
    v_seed := hashtextextended(v_track.id::text || '@' || floor(extract(epoch from v_end))::bigint::text, 0);
    v_roll := ((v_seed % 100) + 100) % 100;
    if v_gap then
      v_kind := 'sign_on';
    elsif v_track.is_first_upload and not exists (
      select 1 from public.radio_plays p where p.track_id = v_track.id and p.kind = 'song') then
      v_kind := 'first_upload';
    elsif v_roll < 45 then v_kind := 'intro';
    elsif v_roll < 65 then v_kind := case when v_prev_title is null then 'intro' else 'outro' end;
    elsif v_roll < 82 then v_kind := 'station_id';
    else v_kind := 'late';
    end if;

    -- which line of that kind, never the same line twice in a row
    select p.host_line_id into v_last_line from public.radio_plays p where p.kind = 'host' order by p.starts_at desc limit 1;
    select count(*) into v_count from public.radio_host_lines where kind = v_kind;
    v_pick := (((v_seed / 100) % v_count) + v_count) % v_count;
    select l.id, l.line into v_line_id, v_line from public.radio_host_lines l
    where l.kind = v_kind order by l.id offset v_pick limit 1;
    if v_line_id is not distinct from v_last_line and v_count > 1 then
      select l.id, l.line into v_line_id, v_line from public.radio_host_lines l
      where l.kind = v_kind order by l.id offset ((v_pick + 1) % v_count) limit 1;
    end if;
    v_line := public.radio_render(v_line, v_title, v_handle, v_prev_title, v_prev_handle);
    -- long enough to say it out loud at an easy pace
    v_words := coalesce(array_length(regexp_split_to_array(btrim(v_line), '\s+'), 1), 1);
    v_host_ms := least(14000, greatest(4500, 1800 + v_words * 420));

    insert into public.radio_plays (kind, track_id, starts_at, ends_at, host_line, host_line_id)
    values ('host', v_track.id, v_end, v_end + make_interval(secs => v_host_ms / 1000.0), v_line, v_line_id);
    insert into public.radio_plays (kind, track_id, starts_at, ends_at)
    values ('song', v_track.id, v_end + make_interval(secs => v_host_ms / 1000.0),
            v_end + make_interval(secs => (v_host_ms + v_track.duration_ms) / 1000.0));
  end loop;

  -- keep 30 days of play log
  delete from public.radio_plays where ends_at < p_now - interval '30 days';
end $$;

-- Takes a track off the air at once: its current break or song ends now, and the plan after the
-- current item is dropped (radio_now() rebuilds it). A break that is introducing another track keeps
-- that track's song, so the host never names a song that then does not play.
create or replace function public.radio_cut(p_track uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_cur public.radio_plays%rowtype; v_now timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  select * into v_cur from public.radio_plays
  where starts_at <= v_now and ends_at > v_now order by starts_at desc limit 1;
  if found and v_cur.kind = 'host' and v_cur.track_id is distinct from p_track then
    delete from public.radio_plays
    where starts_at > v_now
      and not (kind = 'song' and track_id = v_cur.track_id and starts_at = v_cur.ends_at);
  else
    delete from public.radio_plays where starts_at > v_now;
  end if;
  delete from public.radio_plays where track_id = p_track and starts_at >= v_now;
  update public.radio_plays set ends_at = v_now
  where track_id = p_track and starts_at < v_now and ends_at > v_now;
end $$;

create or replace function public.radio_tracks_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.radio_cut(old.id);
    return old;
  end if;
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    if old.status = 'active' then perform public.radio_cut(new.id); end if;
  end if;
  return new;
end $$;
create trigger radio_tracks_guard before update or delete on public.radio_tracks
  for each row execute function public.radio_tracks_guard();

-- =====================================================================
-- radio_now(): the station as it is right now, the same for everyone.
-- Returns times as epoch milliseconds:
--   { server_now_ms, on_air, track_count, host: {name}, items: [current, next...] }
-- Each item: { id, kind, starts_ms, ends_ms, line, track: {id, song_id, title, handle, audio_key,
--   content_type, duration_ms, first_upload} }. For a song item, line is the break that introduced it.
-- =====================================================================
create or replace function public.radio_now() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_now timestamptz := now(); v_items int; v_end timestamptz; v_n int; v_out jsonb;
begin
  select count(*) into v_n from public.radio_tracks where status = 'active';
  if v_n > 0 then
    -- cheap check first; extend (under the lock) only when the plan runs short
    select count(*), max(ends_at) into v_items, v_end from public.radio_plays where ends_at > v_now;
    if v_items < 5 or v_end is null or v_end < v_now + interval '10 minutes' then
      perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
      perform public.radio_extend(v_now);
    end if;
  end if;

  with items as (
    select p.id, p.kind, p.starts_at, p.ends_at, coalesce(p.host_generated, p.host_line) as line,
           t.id as track_id, t.song_id, t.r2_key, t.content_type, t.duration_ms, t.is_first_upload,
           s.title, pr.handle
    from public.radio_plays p
    join public.radio_tracks t on t.id = p.track_id and t.status = 'active'
    join public.songs s on s.id = t.song_id
    left join public.profiles pr on pr.id = t.uploader_id
    where p.ends_at > v_now
    order by p.starts_at
    limit 12
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id,
      'kind', i.kind,
      'starts_ms', floor(extract(epoch from i.starts_at) * 1000)::bigint,
      'ends_ms', floor(extract(epoch from i.ends_at) * 1000)::bigint,
      'line', case when i.kind = 'host' then i.line else (
        select coalesce(h.host_generated, h.host_line) from public.radio_plays h
        where h.kind = 'host' and h.track_id = i.track_id and h.ends_at = i.starts_at limit 1) end,
      'track', jsonb_build_object(
        'id', i.track_id, 'song_id', i.song_id, 'title', i.title, 'handle', i.handle,
        'audio_key', i.r2_key, 'content_type', i.content_type, 'duration_ms', i.duration_ms,
        'first_upload', i.is_first_upload)
    ) order by i.starts_at), '[]'::jsonb)
  into v_out from items i;

  return jsonb_build_object(
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'on_air', jsonb_array_length(v_out) > 0,
    'track_count', v_n,
    'host', jsonb_build_object('name', 'Vesper'),
    'items', v_out);
end $$;

-- =====================================================================
-- Uploads (called by the Pages worker with the uploader's own access token)
-- =====================================================================
-- Songs left today (5 a day, counted over the last 24 hours, removed ones included).
create or replace function public.radio_upload_allowance() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_used int;
begin
  if v_uid is null then raise exception 'Sign in to send a song to the radio'; end if;
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  return greatest(0, 5 - v_used);
end $$;

-- p_expires is epoch seconds; p_ticket is hex HMAC-SHA256 by the worker over
-- 'v1|uid|song|key|content_type|bytes|duration_ms|expires' with the shared upload secret, so only a file
-- the worker checked and stored can become a track.
create or replace function public.radio_add_track(
  p_song uuid, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer,
  p_rights boolean, p_expires bigint, p_ticket text
) returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_expect text; v_used int; v_row public.radio_tracks%rowtype;
begin
  if v_uid is null then raise exception 'Sign in to send a song to the radio'; end if;
  if p_rights is not true then raise exception 'Confirm the song is yours to share before sending it'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = v_uid) then
    raise exception 'You can only send your own ONUS songs to the radio';
  end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Radio uploads are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  v_expect := encode(extensions.hmac(
    format('v1|%s|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, p_content_type, p_bytes, p_duration_ms, p_expires),
    v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This upload could not be checked. Try again'; end if;

  -- one at a time per uploader, so two uploads at once cannot pass the daily limit together
  perform pg_advisory_xact_lock(hashtextextended('radio_tracks:' || v_uid::text, 0));
  select count(*) into v_used from public.radio_tracks
  where uploader_id = v_uid and created_at > now() - interval '24 hours';
  if v_used >= 5 then raise exception 'You can send 5 songs a day to the radio. Try again tomorrow'; end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'hidden') then
    raise exception 'This song is waiting for review after reports';
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'active') then
    raise exception 'This song is already on the radio';
  end if;

  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms,
    rights_confirmed_at, is_first_upload)
  values (p_song, v_uid, p_key, p_content_type, p_bytes, p_duration_ms, now(),
    not exists (select 1 from public.radio_tracks where uploader_id = v_uid))
  returning * into v_row;
  return v_row;
end $$;

-- The uploader takes their own song off the station. Returns the storage key so the worker can delete the file.
create or replace function public.radio_remove_track(p_track uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_key text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  update public.radio_tracks set status = 'removed'
  where id = p_track and uploader_id = v_uid and status <> 'removed'
  returning r2_key into v_key;
  if v_key is null then
    if exists (select 1 from public.radio_tracks where id = p_track and uploader_id = v_uid) then
      select r2_key into v_key from public.radio_tracks where id = p_track;
    else
      raise exception 'Only the person who sent a song can take it off the radio';
    end if;
  end if;
  return v_key;
end $$;

-- One report per listener per track. The third report hides the track until a reviewer looks at it.
create or replace function public.radio_report(p_track uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_t public.radio_tracks%rowtype; v_count int; v_hidden boolean := false;
begin
  if v_uid is null then raise exception 'Sign in to report a song'; end if;
  select * into v_t from public.radio_tracks where id = p_track for update;
  if not found or v_t.status = 'removed' then raise exception 'This song is no longer on the radio'; end if;
  if v_t.uploader_id = v_uid then raise exception 'You can take your own song off the radio instead of reporting it'; end if;
  insert into public.radio_reports (track_id, reporter_id, reason)
  values (p_track, v_uid, nullif(btrim(left(coalesce(p_reason, ''), 500)), ''))
  on conflict do nothing;
  if not found then raise exception 'You already reported this song'; end if;
  select count(*) into v_count from public.radio_reports where track_id = p_track;
  if v_count >= 3 and v_t.status = 'active' then
    update public.radio_tracks set report_count = v_count, status = 'hidden' where id = p_track;
    v_hidden := true;
  else
    update public.radio_tracks set report_count = v_count where id = p_track;
    v_hidden := v_t.status = 'hidden';
  end if;
  return jsonb_build_object('reported', true, 'hidden', v_hidden);
end $$;

-- =====================================================================
-- Privileges (least privilege on top of RLS)
-- =====================================================================
revoke insert, update, delete, truncate, references, trigger on public.radio_tracks from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.radio_reports from anon, authenticated;
revoke select on public.radio_reports from anon;
revoke insert, update, delete, truncate, references, trigger on public.radio_host_lines from anon, authenticated;
revoke all on public.radio_plays from anon, authenticated;

revoke all on function public.radio_render(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.radio_extend(timestamptz) from public, anon, authenticated;
revoke all on function public.radio_cut(uuid) from public, anon, authenticated;
revoke all on function public.radio_tracks_guard() from public, anon, authenticated;
revoke all on function public.radio_now() from public;
revoke all on function public.radio_upload_allowance() from public, anon;
revoke all on function public.radio_add_track(uuid, text, text, integer, integer, boolean, bigint, text) from public, anon;
revoke all on function public.radio_remove_track(uuid) from public, anon;
revoke all on function public.radio_report(uuid, text) from public, anon;
grant execute on function public.radio_now() to anon, authenticated;
grant execute on function public.radio_upload_allowance() to authenticated;
grant execute on function public.radio_add_track(uuid, text, text, integer, integer, boolean, bigint, text) to authenticated;
grant execute on function public.radio_remove_track(uuid) to authenticated;
grant execute on function public.radio_report(uuid, text) to authenticated;
