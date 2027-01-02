-- ONUS Faith: a radio channel for gospel, worship and inspirational songs, and the only channel that plays them (Jan 2 2027).
-- 1. radio_channels.keeps: songs that belong to such a channel play there and on no other channel.
-- 2. radio_kept_songs(): which songs those are. By genre, or by a row in radio_song_home when the genre says it wrong.
-- 3. every channel's pool, and what is booked or asked for on ONUS Radio (hours, first plays, battles, dedications,
--    the countdown) and on ONUS Featured, goes by it.
-- 4. the channel itself.
-- Nobody's genres are changed. Additive: creates, adds and replaces, removes nothing. Run once, in one transaction.
-- Undo: supabase/tests/onus_faith_undo.sql. Quick off switch: update radio_channels set enabled = false where id = 'faith'
-- (its songs are then back on the other channels).

-- ---------------------------------------------------------------- 0. what it replaces, kept for the undo
create table radio_private.backup_20270102_faith_functions as
select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as definition
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('radio_channel_pool', 'radio_book', 'radio_booth',
  'radio_shout_check', 'radio_shout_next', 'battle_match', 'battle_enter', 'radio_countdown_plan', 'radio_booking_left',
  'featured_add', 'featured_mine');
revoke all on radio_private.backup_20270102_faith_functions from public, anon, authenticated;

-- Every channel's songs before this, for the check at the end.
select set_config('onus.faith_before', (select coalesce(jsonb_object_agg(c.id, (select coalesce(jsonb_agg(p.track_id), '[]') from public.radio_channel_pool(c.id) p)), '{}')::text
  from public.radio_channels c where c.enabled), true);

-- ---------------------------------------------------------------- 1. channels that keep their songs
alter table public.radio_channels add column keeps boolean not null default false;
comment on column public.radio_channels.keeps is 'Songs of this channel play here and on no other radio channel.';

create table public.radio_song_home (
  song_id uuid primary key,
  channel_id text references public.radio_channels (id),
  created_at timestamptz not null default now()
);
comment on table public.radio_song_home is 'The owner''s word on where a song belongs when its genres say it wrong: a channel that keeps its songs, or null for none.';
alter table public.radio_song_home enable row level security;
revoke all on public.radio_song_home from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. which songs are kept
create or replace function public.radio_kept_songs(p_song uuid default null)
returns table (song_id uuid, channel_id text) language sql stable security definer set search_path to '' as $$
  select distinct on (s.id) s.id, k.id
  from public.songs s
  left join public.radio_song_home h on h.song_id = s.id
  join public.radio_channels k on k.keeps and k.enabled and case
    when h.song_id is not null then h.channel_id is not distinct from k.id
    when not (lower(coalesce(s.genres, '{}')::text)::text[] && lower(k.genres::text)::text[]) then false
    -- Suggested genres read "choir" and "spiritual" in a style as Gospel. Those two words alone don't make a gospel song.
    else not (coalesce(s.style, '') ~* '\m(choirs?|spiritual)\M'
              and concat_ws(' ', s.title, s.style, s.description) !~* '\m(gospel|christian|worship|praise|hymns?|ccm|jesus|christ|church|faith|prayers?|psalms?)\M')
    end
  where p_song is null or s.id = p_song
  order by s.id, k.sort, k.id;
$$;
create or replace function public.radio_home_channel(p_song uuid)
returns text language sql stable security definer set search_path to '' as $$
  select k.channel_id from public.radio_kept_songs(p_song) k;
$$;
-- The song's track when it may play on ONUS Radio itself.
create or replace function public.radio_main_track(p_song uuid)
returns uuid language sql stable security definer set search_path to '' as $$
  select public.radio_ready_track(p_song) where public.radio_home_channel(p_song) is null;
$$;
-- Says where a song plays when someone picks it for a channel it can't be on.
create or replace function public.radio_not_kept(p_songs uuid[])
returns void language plpgsql stable security definer set search_path to '' as $$
declare v_title text; v_name text;
begin
  select s.title, c.name into v_title, v_name
  from unnest(p_songs) x join public.songs s on s.id = x join public.radio_channels c on c.id = public.radio_home_channel(x) limit 1;
  if v_name is not null then raise exception '"%" plays on %. Pick another song here', left(v_title, 60), v_name; end if;
end $$;
revoke all on function public.radio_kept_songs(uuid), public.radio_home_channel(uuid), public.radio_main_track(uuid), public.radio_not_kept(uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3. every pool, and everything picked by hand
create or replace function public.radio_channel_pool(p_channel text)
returns table (track_id uuid, genres text[]) language sql stable security definer set search_path to '' as $$
  select t.id, s.genres
  from public.radio_tracks t
  join public.songs s on s.id = t.song_id
  join public.radio_channels c on c.id = p_channel
  left join public.radio_kept_songs() k on k.song_id = s.id
  where t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and s.radio_ok and s.hidden_at is null and not public.radio_held(s.id)
    and (k.channel_id is null or k.channel_id = c.id)
    and case when c.keeps then k.channel_id = c.id else case c.pool
      when 'curator_picks' then public.curator_pick_song(s.id)
      when 'human_label' then s.ai_level = 'no_ai'
      when 'featured' then exists (select 1 from public.featured_adds f where f.song_id = s.id and f.removed_at is null and f.user_id = s.owner_id)
      else public.radio_genres_match(s.genres, c.genres) end end;
$$;

-- The rest keeps its words; only the song check changes. Stops if one of them is not what this file knows.
do $$
declare r record; v text; v_sign constant text := 'if v_uid is null then raise exception ''Sign in first''; end if;';
begin
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('radio_book', 'radio_booth',
    'radio_shout_check', 'radio_shout_next', 'battle_match', 'battle_enter', 'radio_countdown_plan', 'radio_booking_left', 'featured_add', 'featured_mine') loop
    v := pg_get_functiondef(r.oid);
    if r.proname = 'featured_mine' then
      if position('where s.owner_id = v_uid and public.song_radio_ready(s.id)' in v) = 0 then raise exception '% changed shape; update this migration', r.proname; end if;
      v := replace(v, 'where s.owner_id = v_uid and public.song_radio_ready(s.id)', 'where s.owner_id = v_uid and public.song_radio_ready(s.id) and public.radio_home_channel(s.id) is null');
    elsif r.proname <> 'featured_add' then
      if position('public.radio_ready_track(' in v) = 0 then raise exception '% changed shape; update this migration', r.proname; end if;
      v := replace(v, 'public.radio_ready_track(', 'public.radio_main_track(');
    end if;
    if r.proname in ('radio_book', 'radio_shout_check', 'battle_enter', 'featured_add') then
      if position(v_sign in v) = 0 then raise exception '% changed shape; update this migration', r.proname; end if;
      v := replace(v, v_sign, v_sign || E'\n  perform public.radio_not_kept(' || case when r.proname = 'radio_book' then 'p_songs' else 'array[p_song]' end || ');');
    end if;
    execute v;
  end loop;
end $$;

-- ---------------------------------------------------------------- 4. the channel
-- min_songs 1: its songs play nowhere else, so it never closes on them.
insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, pool, min_songs, freeform, show_closed, keeps) values
  ('faith', 'ONUS Faith', 'Gospel, worship and songs that lift you up.',
   '{Gospel,Christian,Worship,Praise,Hymn,CCM,Inspirational,Spiritual,Faith}', false, true, 35, 'genres', 1, false, false, true);
-- The station's own host, alone: the second host's jokes stay off worship songs.
insert into public.radio_host_cast (channel_id, host, second)
select 'faith', s.host, null from public.radio_host_settings s where s.id = 1;
-- What was planned next on the other channels is planned again when one of these songs was in it.
do $$ begin
  if exists (select 1 from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.radio_kept_songs() k on k.song_id = t.song_id
             where p.starts_at > now() and p.channel_id <> k.channel_id) then perform public.radio_replan(); end if;
end $$;

-- ---------------------------------------------------------------- 5. check: the other channels lost these songs and nothing else
do $$
declare v_before jsonb := current_setting('onus.faith_before')::jsonb; v_bad text;
begin
  select string_agg(b.key, ', ') into v_bad from jsonb_each(v_before) b
  where (select coalesce(array_agg(x::uuid order by x::uuid), '{}') from jsonb_array_elements_text(b.value) x
         where not exists (select 1 from public.radio_tracks t join public.radio_kept_songs() k on k.song_id = t.song_id where t.id = x::uuid))
     is distinct from (select coalesce(array_agg(p.track_id order by p.track_id), '{}') from public.radio_channel_pool(b.key) p);
  if v_bad is not null then raise exception 'these channels changed more than they should: %', v_bad; end if;
end $$;
