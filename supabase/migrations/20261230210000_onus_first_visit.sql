-- First visits: a round of ONUS Guess without an account, and "How did you find ONUS?" for people who join with
-- Google, GitHub or Discord. Additive only. Undo: supabase/tests/first_visit_undo.sql.
--
-- The open round is one shared set of up to five clips a day (at most five rows a day, whoever plays). Nothing about a
-- visitor is kept: their guesses stay in their own browser and count for no list. Members' rounds are unchanged.

create table if not exists game_private.open_items (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  slot smallint not null check (slot between 1 and 5),
  song_id uuid not null,
  track_id uuid not null,
  clip_start_ms integer not null check (clip_start_ms >= 0),
  clip_len_ms integer not null check (clip_len_ms between 5000 and 30000),
  served_at timestamptz not null default now(),
  unique (day, slot)
);
alter table game_private.open_items enable row level security;
revoke all on game_private.open_items from public, anon, authenticated;

-- Today's open round. The first visitor of the day fills it; everyone gets the same clips.
create or replace function public.game_open_round() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_day date := game_private.today();
begin
  if not exists (select 1 from game_private.open_items o where o.day = v_day) then
    -- At most three clips by one artist, so a round never sounds like one person's page.
    insert into game_private.open_items (day, slot, song_id, track_id, clip_start_ms, clip_len_ms)
    select v_day, row_number() over (order by p.k)::smallint, p.song_id, p.track_id, w.o_start, w.o_len
    from (
      select r.* from (
        select g.*, md5(v_day::text || g.song_id::text) as k,
          row_number() over (partition by g.owner_id order by md5(v_day::text || g.song_id::text)) as nth
        from game_private.pool() g
      ) r where r.nth <= 3 order by r.k limit 5
    ) p
    cross join lateral game_private.clip_window(p.duration_ms, p.hook_start_ms, p.hook_len_ms) w
    on conflict do nothing;
  end if;
  return jsonb_build_object('day', v_day, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'mode', 'daily', 'slot', o.slot, 'clip_ms', o.clip_len_ms,
      'guess', null, 'confidence', null, 'truth', null, 'points', null, 'song', null) order by o.slot)
    from game_private.open_items o
    where o.day = v_day and exists (select 1 from game_private.pool() g where g.song_id = o.song_id)), '[]'::jsonb));
end $$;

-- The answer to one open clip. Nothing is stored.
create or replace function public.game_open_guess(p_item uuid, p_guess text, p_confidence integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_row game_private.open_items; v_truth text;
begin
  if p_guess is null or p_guess not in ('ai', 'ai_human', 'human_ai', 'human') then raise exception 'Pick AI, AI+Human, Human+AI or Human'; end if;
  if p_confidence is null or p_confidence not between 1 and 3 then raise exception 'Pick how sure you are'; end if;
  select * into v_row from game_private.open_items where id = p_item and day >= game_private.today() - 1;
  if not found then raise exception 'That clip was not found'; end if;
  select game_private.class_of(s.ai_level) into v_truth from public.songs s where s.id = v_row.song_id and s.hidden_at is null;
  if v_truth is null then raise exception 'This song left the game. Skip to the next clip.'; end if;
  return jsonb_build_object('id', v_row.id, 'mode', 'daily', 'slot', v_row.slot, 'clip_ms', v_row.clip_len_ms,
    'guess', p_guess, 'confidence', p_confidence, 'truth', v_truth,
    'points', game_private.points(p_guess, v_truth, p_confidence::smallint),
    'song', (select jsonb_build_object('id', s.id, 'title', s.title, 'made_with', s.made_with, 'model_version', s.model_version,
        'ai_level', s.ai_level, 'credits', s.credits, 'handle', pr.handle, 'display_name', pr.display_name)
      from public.songs s join public.profiles pr on pr.id = s.owner_id where s.id = v_row.song_id));
end $$;

revoke all on function public.game_open_round() from public;
revoke all on function public.game_open_guess(uuid, text, integer) from public;
grant execute on function public.game_open_round() to anon, authenticated;
grant execute on function public.game_open_guess(uuid, text, integer) to anon, authenticated;

-- The clip route's lookup, now also for an open clip. Same ticket check as before.
create or replace function public.game_clip_source(p_item uuid, p_ticket text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_secret text; v_exp bigint; v_sig text; v_track uuid; v_start integer; v_len integer; v_t public.radio_tracks;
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
  select i.track_id, i.clip_start_ms, i.clip_len_ms into v_track, v_start, v_len
  from game_private.items i where i.id = p_item and i.served_at >= now() - interval '3 days';
  if not found then
    select o.track_id, o.clip_start_ms, o.clip_len_ms into v_track, v_start, v_len
    from game_private.open_items o where o.id = p_item and o.served_at >= now() - interval '3 days';
    if not found then return null; end if;
  end if;
  select * into v_t from public.radio_tracks where id = v_track and status = 'active';
  if not found then return null; end if;
  return jsonb_build_object(
    'key', coalesce(v_t.car_r2_key, v_t.r2_key),
    'bytes', coalesce(case when v_t.car_r2_key is not null then v_t.car_byte_size end, v_t.byte_size),
    'type', case when v_t.car_r2_key is not null then 'audio/mpeg' else v_t.content_type end,
    'duration_ms', v_t.duration_ms, 'start_ms', v_start, 'len_ms', v_len);
end $$;

-- "How did you find ONUS?" from the welcome page. One answer per person, the first one stays.
create or replace function public.signup_source_set(p_found_via text, p_other text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_src text := lower(btrim(coalesce(p_found_via, ''))); v_other text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if v_src not in ('tiktok','instagram','x','reddit','discord','youtube','facebook','suno','friend','other') then return false; end if;
  if v_src = 'other' then v_other := nullif(left(btrim(regexp_replace(coalesce(p_other, ''), '\s+', ' ', 'g')), 60), ''); end if;
  insert into public.signup_sources (user_id, found_via, found_via_other) values (v_uid, v_src, v_other)
  on conflict (user_id) do nothing;
  return true;
end $$;
revoke all on function public.signup_source_set(text, text) from public, anon;
grant execute on function public.signup_source_set(text, text) to authenticated;
