-- ONUS idea 9: Weather Takes.
-- A creator gives one of their songs extra Suno takes, each tied to a moment: a time of day
-- (morning, afternoon, evening, late night) or the weather (clear, cloudy, rain, snow, storm, hot, cold).
-- The song page picks the take that fits the listener's moment in the browser. The listener's location
-- and weather never reach this database: only the creator's takes are stored here.
-- Conventions follow onus_ideas_1_8: RLS on every table, (select auth.uid()) in policies, a guard
-- trigger that freezes server-owned columns for the API roles, functions with search_path = ''.
-- Depends on public.suno_song_id(text) from 20261217120000_onus_ideas_1_8.sql.

create type public.take_moment as enum (
  'morning','afternoon','evening','late_night',
  'clear','cloudy','rain','snow','storm','hot','cold'
);

create table public.song_weather_takes (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  moment public.take_moment not null,
  suno_url text not null check (suno_url ~ '^https://(www\.)?suno\.com/song/[0-9a-fA-F-]{36}'),
  suno_song_id text generated always as (public.suno_song_id(suno_url)) stored,
  label text check (label is null or char_length(btrim(label)) between 1 and 60),
  position smallint not null check (position between 1 and 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (song_id, moment)
);
comment on table public.song_weather_takes is 'Weather Takes: other Suno takes of a song, each tied to a time of day or a kind of weather. The song page plays the one that fits the listener''s moment. Position is the creator''s order: when two moments fit at once, the lower position wins. At most 8 per song.';
comment on column public.song_weather_takes.label is 'The creator''s own short name for the take, like "slower, just piano". Optional.';
create index song_weather_takes_song_idx on public.song_weather_takes(song_id, position);

create or replace function public.song_weather_takes_guard() returns trigger language plpgsql set search_path = '' as $$
declare v_count int;
begin
  new.label := nullif(btrim(new.label), '');
  if tg_op = 'INSERT' then
    -- one at a time per song, so two saves at once cannot pass the limit together
    perform pg_advisory_xact_lock(hashtextextended('song_weather_takes:' || new.song_id::text, 0));
    select count(*) into v_count from public.song_weather_takes where song_id = new.song_id;
    if v_count >= 8 then raise exception 'A song can have at most 8 weather takes'; end if;
    if current_user in ('authenticated','anon') then
      new.created_at := now(); new.updated_at := now();
    end if;
  elsif current_user in ('authenticated','anon') then
    new.id := old.id; new.song_id := old.song_id; new.created_at := old.created_at; new.updated_at := now();
  end if;
  return new;
end $$;
create trigger song_weather_takes_guard before insert or update on public.song_weather_takes
  for each row execute function public.song_weather_takes_guard();

alter table public.song_weather_takes enable row level security;
-- anyone who can see the song can see its takes (songs' own RLS decides which songs are visible)
create policy "song_weather_takes read" on public.song_weather_takes for select using (
  exists (select 1 from public.songs s where s.id = song_id));
create policy "song_weather_takes insert own" on public.song_weather_takes for insert to authenticated with check (
  exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())));
create policy "song_weather_takes update own" on public.song_weather_takes for update to authenticated
  using (exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())));
create policy "song_weather_takes delete own" on public.song_weather_takes for delete to authenticated using (
  exists (select 1 from public.songs s where s.id = song_id and s.owner_id = (select auth.uid())));

-- Replace a song's whole set of takes in one step, in the order given (the editor saves the list).
-- Runs as the caller, so the policies above decide: only the song's owner gets past them.
-- p_takes: [{"moment": "rain", "suno_url": "https://suno.com/song/...", "label": "slower"}, ...]
create or replace function public.set_weather_takes(p_song uuid, p_takes jsonb)
returns setof public.song_weather_takes
language plpgsql security invoker set search_path = '' as $$
declare v_n int;
begin
  if p_takes is null or jsonb_typeof(p_takes) <> 'array' then raise exception 'Send the takes as a list'; end if;
  v_n := jsonb_array_length(p_takes);
  if v_n > 8 then raise exception 'A song can have at most 8 weather takes'; end if;
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = (select auth.uid())) then
    raise exception 'Only the song''s creator can change its weather takes';
  end if;
  delete from public.song_weather_takes where song_id = p_song;
  insert into public.song_weather_takes (song_id, moment, suno_url, label, position)
  select p_song, (t.value->>'moment')::public.take_moment, btrim(t.value->>'suno_url'),
         nullif(btrim(coalesce(t.value->>'label', '')), ''), t.ord::smallint
  from jsonb_array_elements(p_takes) with ordinality as t(value, ord);
  return query select * from public.song_weather_takes where song_id = p_song order by position;
end $$;

-- =====================================================================
-- Privileges (least privilege on top of RLS)
-- =====================================================================
revoke insert, update, delete, truncate, references, trigger on public.song_weather_takes from anon;
revoke truncate, references, trigger on public.song_weather_takes from authenticated;
revoke all on function public.song_weather_takes_guard() from public, anon, authenticated;
revoke all on function public.set_weather_takes(uuid, jsonb) from public, anon;
grant execute on function public.set_weather_takes(uuid, jsonb) to authenticated;
