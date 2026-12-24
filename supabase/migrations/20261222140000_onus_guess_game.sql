-- ONUS Guess: a blind listening game (a musical Turing test), plus a Made by People radio show.
-- Additive only. New: songs.hook_start_ms, songs.hook_len_ms, songs.game_opt_out; schema game_private
-- (items, never readable by any client role); RPCs below; radio_blocks.human_only and a Made by People
-- show on the main channel (radio_block_at and radio_extend_channel learn to honor it).
--
-- How it stays blind:
--   * Players get opaque item ids only. game_private.items maps item -> song and is unreadable by clients.
--   * The audio comes from the worker route /game/clip/<item>, which asks game_clip_source() with an HMAC
--     ticket signed by the radio upload secret, so the R2 key (which radio_tracks shows to anyone) never
--     reaches the player. The worker serves only the clip's bytes of the MP3 copy (no file header).
--   * The answer (from the artist's own AI label) only comes back from game_guess(), after the guess.
--
-- Answer classes: ai = ai_generated; mixed = ai_core or ai_production; human = no_ai.
-- Points: exact 50 / 75 / 100 for confidence 1 / 2 / 3 (a guess, fairly sure, certain);
--         close (mixed against ai or human) 20 / 10 / 0; wrong (ai against human) 0 / -25 / -50.

-- =====================================================================
-- Song columns: the artist's hook (the clip window) and opting out
-- =====================================================================
alter table public.songs add column if not exists hook_start_ms integer;
alter table public.songs add column if not exists hook_len_ms integer;
alter table public.songs add column if not exists game_opt_out boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'songs_hook_start_ms_check') then
    alter table public.songs add constraint songs_hook_start_ms_check check (hook_start_ms is null or (hook_start_ms >= 0 and hook_start_ms <= 3600000));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'songs_hook_len_ms_check') then
    alter table public.songs add constraint songs_hook_len_ms_check check (hook_len_ms is null or (hook_len_ms >= 10000 and hook_len_ms <= 30000));
  end if;
end $$;

create schema if not exists game_private;
revoke all on schema game_private from public, anon, authenticated;

create table if not exists game_private.items (
  id uuid primary key default gen_random_uuid(),
  player uuid not null references auth.users (id) on delete cascade,
  song_id uuid not null references public.songs (id) on delete cascade,
  track_id uuid not null references public.radio_tracks (id) on delete cascade,
  mode text not null check (mode in ('daily', 'endless')),
  day date not null,
  slot smallint not null check (slot between 1 and 200),
  clip_start_ms integer not null check (clip_start_ms >= 0),
  clip_len_ms integer not null check (clip_len_ms between 5000 and 30000),
  served_at timestamptz not null default now(),
  guess text check (guess in ('ai', 'mixed', 'human')),
  confidence smallint check (confidence between 1 and 3),
  truth text check (truth in ('ai', 'mixed', 'human')),
  points integer,
  guessed_at timestamptz,
  unique (player, song_id),
  unique (player, mode, day, slot)
);
alter table game_private.items enable row level security;
create index if not exists game_items_song on game_private.items (song_id) where guessed_at is not null;
create index if not exists game_items_player_day on game_private.items (player, day);
revoke all on all tables in schema game_private from public, anon, authenticated;

-- =====================================================================
-- Helpers (not callable by clients)
-- =====================================================================
create or replace function game_private.class_of(p_level text) returns text
language sql immutable set search_path = '' as $$
  select case p_level when 'ai_generated' then 'ai' when 'ai_core' then 'mixed' when 'ai_production' then 'mixed'
    when 'no_ai' then 'human' else null end;
$$;

create or replace function game_private.points(p_guess text, p_truth text, p_conf smallint) returns integer
language sql immutable set search_path = '' as $$
  select case
    when p_guess = p_truth then (array[50, 75, 100])[p_conf]
    when p_guess = 'mixed' or p_truth = 'mixed' then (array[20, 10, 0])[p_conf]
    else (array[0, -25, -50])[p_conf] end;
$$;

create or replace function game_private.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone public.radio_tz())::date;
$$;

-- Songs that can be played: an AI label, not hidden, not opted out, and a cleared, active song file
-- at least 15 seconds long. One row per song (its newest cleared file).
create or replace function game_private.pool()
returns table (song_id uuid, owner_id uuid, track_id uuid, duration_ms integer, hook_start_ms integer, hook_len_ms integer)
language sql stable security definer set search_path = '' as $$
  select distinct on (s.id) s.id, s.owner_id, t.id, t.duration_ms, s.hook_start_ms, s.hook_len_ms
  from public.songs s
  join public.radio_tracks t on t.song_id = s.id
  where s.ai_level is not null and s.hidden_at is null and not s.game_opt_out
    and t.status = 'active' and public.radio_track_cleared(t)
    and coalesce(t.duration_ms, 0) >= 15000
  order by s.id, t.created_at desc;
$$;

-- The clip window: the artist's hook, or 35 percent into the song when none was picked; kept inside the song.
create or replace function game_private.clip_window(p_duration integer, p_start integer, p_len integer, out o_start integer, out o_len integer)
language plpgsql immutable set search_path = '' as $$
begin
  o_len := least(coalesce(p_len, 30000), 30000, greatest(p_duration - 1000, 5000));
  o_start := coalesce(p_start, (p_duration * 0.35)::integer);
  if o_start + o_len > p_duration then o_start := greatest(p_duration - o_len, 0); end if;
end $$;

-- Serve one new song to a player (none of their own, none they heard before). Null when none left.
create or replace function game_private.serve(p_player uuid, p_mode text, p_day date, p_slot integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pick record; v_win record; v_id uuid;
begin
  select p.* into v_pick from game_private.pool() p
  where p.owner_id <> p_player
    and not exists (select 1 from game_private.items i where i.player = p_player and i.song_id = p.song_id)
  order by md5(p_player::text || p_day::text || p.song_id::text)
  limit 1;
  if not found then return null; end if;
  select * into v_win from game_private.clip_window(v_pick.duration_ms, v_pick.hook_start_ms, v_pick.hook_len_ms);
  insert into game_private.items (player, song_id, track_id, mode, day, slot, clip_start_ms, clip_len_ms)
  values (p_player, v_pick.song_id, v_pick.track_id, p_mode, p_day, p_slot, v_win.o_start, v_win.o_len)
  on conflict do nothing
  returning id into v_id;
  return v_id;
end $$;

create or replace function game_private.item_json(p_item game_private.items) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_item.id, 'mode', p_item.mode, 'slot', p_item.slot, 'clip_ms', p_item.clip_len_ms,
    'guess', p_item.guess, 'confidence', p_item.confidence, 'truth', p_item.truth, 'points', p_item.points,
    'song', case when p_item.guessed_at is null then null else (
      select jsonb_build_object('id', s.id, 'title', s.title, 'made_with', s.made_with, 'model_version', s.model_version,
        'ai_level', s.ai_level, 'credits', s.credits, 'handle', pr.handle, 'display_name', pr.display_name)
      from public.songs s join public.profiles pr on pr.id = s.owner_id where s.id = p_item.song_id) end);
$$;

create or replace function game_private.streak(p_player uuid, out o_streak integer, out o_best integer)
language plpgsql stable set search_path = '' as $$
declare v_day date; v_prev date; v_run integer := 0; v_today date := game_private.today();
begin
  o_streak := 0; o_best := 0;
  for v_day in
    select i.day from game_private.items i
    where i.player = p_player and i.mode = 'daily'
    group by i.day having count(*) filter (where i.guessed_at is not null) >= least(count(*), 5) and count(*) >= 1
    order by i.day
  loop
    if v_prev is not null and v_day = v_prev + 1 then v_run := v_run + 1; else v_run := 1; end if;
    o_best := greatest(o_best, v_run);
    v_prev := v_day;
  end loop;
  if v_prev is not null and v_prev >= v_today - 1 then o_streak := v_run; end if;
end $$;

-- =====================================================================
-- Player RPCs (signed in)
-- =====================================================================

-- Today's daily round: up to 5 clips, the same 5 all day. Guessed ones come back with their answer.
create or replace function public.game_daily() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := game_private.today(); v_have integer; v_slot smallint;
begin
  if v_uid is null then raise exception 'Sign in to play'; end if;
  select count(*) into v_have from game_private.items where player = v_uid and mode = 'daily' and day = v_day;
  -- only fill today's round once, the first time it is opened
  if v_have = 0 then
    for v_slot in 1..5 loop
      perform game_private.serve(v_uid, 'daily', v_day, v_slot);
    end loop;
  end if;
  return jsonb_build_object('day', v_day,
    'items', coalesce((select jsonb_agg(game_private.item_json(i) order by i.slot) from game_private.items i
                        where i.player = v_uid and i.mode = 'daily' and i.day = v_day), '[]'::jsonb),
    'pool', (select count(*) from game_private.pool()));
end $$;

-- One more clip after the daily round (up to 50 a day). Null item when there is nothing new to hear.
create or replace function public.game_next() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := game_private.today(); v_open game_private.items; v_slot smallint; v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to play'; end if;
  select * into v_open from game_private.items where player = v_uid and mode = 'endless' and day = v_day and guessed_at is null
  order by slot limit 1;
  if found then return jsonb_build_object('item', game_private.item_json(v_open)); end if;
  select coalesce(max(slot), 0) + 1 into v_slot from game_private.items where player = v_uid and mode = 'endless' and day = v_day;
  if v_slot > 50 then return jsonb_build_object('item', null, 'reason', 'limit'); end if;
  v_id := game_private.serve(v_uid, 'endless', v_day, v_slot);
  if v_id is null then return jsonb_build_object('item', null, 'reason', 'heard_all'); end if;
  return jsonb_build_object('item', (select game_private.item_json(i) from game_private.items i where i.id = v_id));
end $$;

-- Lock in a guess. Returns the answer, the points and the song, once.
create or replace function public.game_guess(p_item uuid, p_guess text, p_confidence integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row game_private.items; v_truth text; v_level text; v_n bigint; v_fooled bigint;
begin
  if v_uid is null then raise exception 'Sign in to play'; end if;
  if p_guess is null or p_guess not in ('ai', 'mixed', 'human') then raise exception 'Pick AI, AI and human, or Human'; end if;
  if p_confidence is null or p_confidence not between 1 and 3 then raise exception 'Pick how sure you are'; end if;
  select * into v_row from game_private.items where id = p_item for update;
  if not found or v_row.player <> v_uid then raise exception 'That clip was not found'; end if;
  if v_row.guessed_at is null then
    select ai_level into v_level from public.songs where id = v_row.song_id;
    v_truth := game_private.class_of(v_level);
    if v_truth is null then raise exception 'This song lost its AI label. Skip to the next clip.'; end if;
    update game_private.items set guess = p_guess, confidence = p_confidence::smallint, truth = v_truth,
      points = game_private.points(p_guess, v_truth, p_confidence::smallint), guessed_at = now()
    where id = p_item returning * into v_row;
  end if;
  select count(*), count(*) filter (where guess <> truth) into v_n, v_fooled
  from game_private.items where song_id = v_row.song_id and guessed_at is not null;
  return game_private.item_json(v_row) || jsonb_build_object('song_guesses', v_n, 'song_fooled', v_fooled);
end $$;

-- The player's own numbers: streak, totals and how well their confidence matches their hits.
create or replace function public.game_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_s record;
begin
  if v_uid is null then raise exception 'Sign in to play'; end if;
  select * into v_s from game_private.streak(v_uid);
  return jsonb_build_object('streak', v_s.o_streak, 'best_streak', v_s.o_best,
    'played', (select count(*) from game_private.items where player = v_uid and guessed_at is not null),
    'right', (select count(*) from game_private.items where player = v_uid and guessed_at is not null and guess = truth),
    'points', (select coalesce(sum(points), 0) from game_private.items where player = v_uid and guessed_at is not null),
    'by_confidence', coalesce((select jsonb_agg(jsonb_build_object('confidence', confidence, 'n', n, 'right', r) order by confidence)
        from (select confidence, count(*) n, count(*) filter (where guess = truth) r from game_private.items
              where player = v_uid and guessed_at is not null group by confidence) x), '[]'::jsonb));
end $$;

-- Weekly top 10 by points (last 7 days). Handles and display names only.
create or replace function public.game_leaderboard() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', handle, 'display_name', display_name, 'points', pts, 'played', n) order by pts desc, n desc), '[]'::jsonb)
  from (
    select pr.handle, pr.display_name, sum(i.points) pts, count(*) n
    from game_private.items i join public.profiles pr on pr.id = i.player
    where i.guessed_at is not null and i.guessed_at > now() - interval '7 days'
    group by pr.handle, pr.display_name
    order by sum(i.points) desc, count(*) desc
    limit 10) x;
$$;

-- Public: how often players guessed a song wrong (its fool rate). Anyone can read it.
create or replace function public.game_song_stats(p_song uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('guesses', count(*), 'fooled', count(*) filter (where guess <> truth),
    'said_ai', count(*) filter (where guess = 'ai'), 'said_mixed', count(*) filter (where guess = 'mixed'),
    'said_human', count(*) filter (where guess = 'human'))
  from game_private.items i
  where i.song_id = p_song and i.guessed_at is not null
    and exists (select 1 from public.songs s where s.id = p_song and s.hidden_at is null);
$$;

-- The artist picks the hook (start and length) and can take a song out of the game.
create or replace function public.song_game_set(p_song uuid, p_hook_start_ms integer, p_hook_len_ms integer, p_opt_out boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_owner uuid; v_dur integer;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select owner_id into v_owner from public.songs where id = p_song for update;
  if not found or v_owner <> v_uid then raise exception 'Only the artist can change this song'; end if;
  if p_hook_len_ms is not null and p_hook_len_ms not between 10000 and 30000 then
    raise exception 'A clip runs 10 to 30 seconds';
  end if;
  select max(duration_ms) into v_dur from public.radio_tracks where song_id = p_song and status = 'active';
  if p_hook_start_ms is not null and (p_hook_start_ms < 0 or (v_dur is not null and p_hook_start_ms + coalesce(p_hook_len_ms, 30000) > v_dur + 500)) then
    raise exception 'The clip has to fit inside the song';
  end if;
  update public.songs set hook_start_ms = p_hook_start_ms, hook_len_ms = p_hook_len_ms, game_opt_out = coalesce(p_opt_out, false)
  where id = p_song;
  return jsonb_build_object('hook_start_ms', p_hook_start_ms, 'hook_len_ms', p_hook_len_ms, 'game_opt_out', coalesce(p_opt_out, false),
    'in_game', exists (select 1 from game_private.pool() p where p.song_id = p_song));
end $$;

-- The artist's view: is the song in the game, and why not.
create or replace function public.song_game_status(p_song uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_s public.songs; v_file boolean;
begin
  select * into v_s from public.songs where id = p_song;
  if not found or v_uid is null or v_s.owner_id <> v_uid then return null; end if;
  select exists (select 1 from public.radio_tracks t where t.song_id = p_song and t.status = 'active' and public.radio_track_cleared(t)
                 and coalesce(t.duration_ms, 0) >= 15000) into v_file;
  return jsonb_build_object('in_game', exists (select 1 from game_private.pool() p where p.song_id = p_song),
    'has_label', v_s.ai_level is not null, 'has_file', v_file, 'opt_out', v_s.game_opt_out,
    'hook_start_ms', v_s.hook_start_ms, 'hook_len_ms', v_s.hook_len_ms,
    'duration_ms', (select max(duration_ms) from public.radio_tracks where song_id = p_song and status = 'active'));
end $$;

-- =====================================================================
-- Worker only: where a clip's audio lives (HMAC ticket, like the chat bridge)
-- =====================================================================
create or replace function public.game_clip_source(p_item uuid, p_ticket text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_secret text; v_exp bigint; v_sig text; v_i game_private.items; v_t public.radio_tracks;
begin
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'The game is not switched on'; end if;
  if p_ticket is null or p_ticket !~ '^[0-9]{10}\.[0-9a-f]{64}$' then raise exception 'This call could not be verified'; end if;
  v_exp := split_part(p_ticket, '.', 1)::bigint;
  v_sig := split_part(p_ticket, '.', 2);
  if v_exp < extract(epoch from now()) or v_exp > extract(epoch from now()) + 300 then raise exception 'This call took too long'; end if;
  if v_sig <> encode(extensions.hmac(format('gc1|clip|%s|%s', p_item, v_exp), v_secret, 'sha256'), 'hex') then
    raise exception 'This call could not be verified';
  end if;
  select * into v_i from game_private.items where id = p_item;
  if not found or v_i.served_at < now() - interval '3 days' then return null; end if;
  select * into v_t from public.radio_tracks where id = v_i.track_id and status = 'active';
  if not found then return null; end if;
  return jsonb_build_object(
    'key', coalesce(v_t.car_r2_key, v_t.r2_key),
    'bytes', coalesce(case when v_t.car_r2_key is not null then v_t.car_byte_size end, v_t.byte_size),
    'type', case when v_t.car_r2_key is not null then 'audio/mpeg' else v_t.content_type end,
    'duration_ms', v_t.duration_ms, 'start_ms', v_i.clip_start_ms, 'len_ms', v_i.clip_len_ms);
end $$;

-- =====================================================================
-- Admin: songs whose label players doubt (many confident wrong guesses), and game totals
-- =====================================================================
create or replace function public.admin_game_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.radio_is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'pool', (select count(*) from game_private.pool()),
    'labelled_with_file_missing_label', (select count(distinct s.id) from public.songs s join public.radio_tracks t on t.song_id = s.id
        where s.ai_level is null and s.hidden_at is null and t.status = 'active' and public.radio_track_cleared(t)),
    'players_7d', (select count(distinct player) from game_private.items where guessed_at > now() - interval '7 days'),
    'guesses_7d', (select count(*) from game_private.items where guessed_at > now() - interval '7 days'),
    'flags', coalesce((select jsonb_agg(x order by (x->>'doubt')::numeric desc) from (
        select jsonb_build_object('song_id', s.id, 'title', s.title, 'handle', pr.handle, 'ai_level', s.ai_level,
          'guesses', count(*), 'confident_wrong', count(*) filter (where i.confidence = 3 and i.guess <> i.truth),
          'said_ai', count(*) filter (where i.guess = 'ai'), 'said_mixed', count(*) filter (where i.guess = 'mixed'),
          'said_human', count(*) filter (where i.guess = 'human'),
          'doubt', round((count(*) filter (where i.confidence >= 2 and i.guess <> i.truth))::numeric / count(*), 2)) x
        from game_private.items i join public.songs s on s.id = i.song_id join public.profiles pr on pr.id = s.owner_id
        where i.guessed_at is not null
        group by s.id, s.title, pr.handle, s.ai_level
        having count(*) >= 8 and (count(*) filter (where i.confidence >= 2 and i.guess <> i.truth))::numeric / count(*) >= 0.6) y), '[]'::jsonb));
end $$;

-- =====================================================================
-- Radio: a Made by People show (human-made songs only) on the main ONUS Radio channel,
-- Sundays 12 PM to 3 PM Central. It only goes on air when the channel has a human-made song;
-- until then Daytime plays as usual. (The Tape Deck stream, when it is on air, plays its own list.)
-- =====================================================================
alter table public.radio_blocks add column if not exists human_only boolean not null default false;

insert into public.radio_blocks (id, channel_id, name, tagline, start_min, end_min, days, genres, lean, human_only)
select 'people', 'onus', 'Made by People', 'Songs made by people, with no AI. Sundays at noon.', 720, 900, array[7], '{}', 0, true
where not exists (select 1 from public.radio_blocks where id = 'people')
  and exists (select 1 from public.radio_channels where id = 'onus');

create or replace function public.radio_block_at(p_channel text, p_at timestamp with time zone,
  out id text, out name text, out tagline text, out genres text[], out lean real, out starts_at timestamp with time zone, out ends_at timestamp with time zone)
 returns record
 language sql stable security definer set search_path to ''
as $function$
  with loc as (select (p_at at time zone public.radio_tz()) as t)
  select b.id, b.name, b.tagline, b.genres, b.lean, s.starts_at, s.ends_at
  from loc, public.radio_blocks b,
       lateral public.radio_block_span(loc.t::date, b.start_min, b.end_min) s
  where b.channel_id = p_channel
    and b.start_min <= (extract(hour from loc.t) * 60 + extract(minute from loc.t))::int
    and b.end_min > (extract(hour from loc.t) * 60 + extract(minute from loc.t))::int
    and (b.days is null or extract(isodow from loc.t)::int = any(b.days))
    and (not b.human_only or exists (
      select 1 from public.radio_channel_pool(p_channel) pl
      join public.radio_tracks t on t.id = pl.track_id
      join public.songs hs on hs.id = t.song_id
      where hs.ai_level = 'no_ai'))
  order by b.start_min desc, b.id
  limit 1;
$function$;

-- radio_extend_channel: during a human-only show, pick a human-made song first. Patched in place
-- (one anchor) so the rest of the function stays exactly as it is live.
do $patch$
declare v_def text; v_anchor text; v_new text;
begin
  v_def := pg_get_functiondef('public.radio_extend_channel(text, timestamp with time zone)'::regprocedure);
  if position('hb.human_only' in v_def) > 0 then return; end if;
  v_anchor := E'    v_track := null;\n    if v_lean then';
  if position(v_anchor in v_def) = 0 then raise exception 'radio_extend_channel changed shape; update this migration'; end if;
  v_new := E'    v_track := null;\n'
    || E'    if v_block.id is not null and exists (select 1 from public.radio_blocks hb where hb.id = v_block.id and hb.human_only) then\n'
    || E'      select t.* into v_track from public.radio_tracks t\n'
    || E'      join public.radio_channel_pool(p_channel) pl on pl.track_id = t.id\n'
    || E'      join public.songs hs on hs.id = t.song_id\n'
    || E'      where hs.ai_level = ''no_ai''\n'
    || E'        and t.id not in (select r.track_id from (\n'
    || E'          select p.track_id from public.radio_plays p where p.kind = ''song'' and p.channel_id = p_channel\n'
    || E'          order by p.starts_at desc limit 3) r)\n'
    || E'      order by random() limit 1;\n'
    || E'      if v_track.id is null then\n'
    || E'        select t.* into v_track from public.radio_tracks t\n'
    || E'        join public.radio_channel_pool(p_channel) pl on pl.track_id = t.id\n'
    || E'        join public.songs hs on hs.id = t.song_id\n'
    || E'        where hs.ai_level = ''no_ai'' order by random() limit 1;\n'
    || E'      end if;\n'
    || E'    end if;\n'
    || E'    if v_track.id is null and v_lean then';
  execute replace(v_def, v_anchor, v_new);
end $patch$;

-- =====================================================================
-- Grants
-- =====================================================================
revoke all on all functions in schema game_private from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['public.game_daily()', 'public.game_next()', 'public.game_guess(uuid, text, integer)', 'public.game_me()',
    'public.song_game_set(uuid, integer, integer, boolean)', 'public.song_game_status(uuid)', 'public.admin_game_overview()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function public.game_leaderboard() from public;
grant execute on function public.game_leaderboard() to anon, authenticated;
revoke all on function public.game_song_stats(uuid) from public;
grant execute on function public.game_song_stats(uuid) to anon, authenticated;
-- the worker calls with the publishable key (anon); the ticket is the real check
revoke all on function public.game_clip_source(uuid, text) from public;
grant execute on function public.game_clip_source(uuid, text) to anon, authenticated;
