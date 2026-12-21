-- ONUS multi-tool core (Dec 21 2026): every song records the tool it was made with, the plan at the time,
-- the model version and a 4-level AI label. A song's tool decides whether it may play on ONUS Radio.
-- Additive except: songs.suno_url and songs.suno_song_id become nullable (only Suno songs carry them),
-- and song_file_confirm learns the other tools' plans. Rollback: see onus-roadmap/ROLLBACK-core.sql in the project files.

-- 1. Which tools and plans ONUS knows. One row per tool is the "provider adapter" on the database side.
create or replace function public.tool_plans(p_tool text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_tool
    when 'suno' then array['free','pro','premier','platinum']
    when 'treblo' then array['free','pro','api']
    when 'flow_music' then array['free','ai_plus','ai_pro','ai_ultra']
    when 'eleven_music' then array['free','starter','creator','pro','scale','business','enterprise']
    when 'udio' then array['free','standard','pro']
    else null end;
$$;

-- Song page links per tool (https only, the tool's own site). Suno songs keep using suno_url.
create or replace function public.tool_link_ok(p_tool text, p_url text) returns boolean
language sql immutable set search_path = '' as $$
  select p_url is null or (char_length(p_url) <= 400 and p_url !~ '\s' and p_url !~ '\.\.' and case p_tool
    when 'treblo' then p_url ~ '^https://(www\.)?treblo\.com/'
    when 'flow_music' then p_url ~ '^https://(www\.)?flowmusic\.app/'
    when 'eleven_music' then p_url ~ '^https://(www\.)?elevenlabs\.io/'
    when 'udio' then p_url ~ '^https://(www\.)?udio\.com/(songs|share|creators)/'
    when 'other' then p_url ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/|$)'
    else false end);
$$;

-- The radio rule from the rights matrix. Suno files still need the paid download and streaming confirms (radio_track_cleared).
create or replace function public.tool_radio_ok(p_tool text, p_plan text, p_eleven_enterprise boolean) returns boolean
language sql immutable set search_path = '' as $$
  select case p_tool
    when 'suno' then true
    when 'treblo' then true
    when 'flow_music' then true
    when 'other' then true
    when 'eleven_music' then coalesce(p_eleven_enterprise, false) or p_plan = 'enterprise'
    else false end; -- udio and anything unknown: never on the radio
$$;

-- 2. Song fields.
alter table public.songs alter column suno_url drop not null;
alter table public.songs alter column suno_song_id drop not null;
alter table public.songs add column if not exists made_with text not null default 'suno';
alter table public.songs add column if not exists made_plan text;
alter table public.songs add column if not exists model_version text;
alter table public.songs add column if not exists ai_level text;
alter table public.songs add column if not exists source_url text;
alter table public.songs add column if not exists eleven_enterprise_license boolean not null default false;
alter table public.songs add column if not exists radio_ok boolean not null default true;
alter table public.songs add column if not exists provenance_status text;
alter table public.songs add column if not exists provenance_source text;
alter table public.songs add column if not exists provenance_checked_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'songs_made_with_check') then
    alter table public.songs add constraint songs_made_with_check
      check (made_with in ('suno','treblo','flow_music','eleven_music','udio','other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'songs_made_plan_check') then
    alter table public.songs add constraint songs_made_plan_check
      check (made_plan is null or (char_length(made_plan) <= 40 and (public.tool_plans(made_with) is null or made_plan = any(public.tool_plans(made_with)))));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'songs_model_version_check') then
    alter table public.songs add constraint songs_model_version_check
      check (model_version is null or (char_length(model_version) between 1 and 40 and model_version ~ '^[A-Za-z0-9 ._+-]+$'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'songs_ai_level_check') then
    alter table public.songs add constraint songs_ai_level_check
      check (ai_level is null or ai_level in ('ai_generated','ai_core','ai_production','no_ai'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'songs_link_by_tool') then
    alter table public.songs add constraint songs_link_by_tool check (
      (made_with = 'suno' and suno_url is not null and source_url is null)
      or (made_with <> 'suno' and suno_url is null and public.tool_link_ok(made_with, source_url)
          and (made_with <> 'udio' or source_url is not null)));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'songs_provenance_check') then
    alter table public.songs add constraint songs_provenance_check
      check (provenance_status is null or provenance_status in ('verified','no_record','unclear','error'));
  end if;
end $$;

comment on column public.songs.made_with is 'Tool the song was made with: suno, treblo, flow_music, eleven_music, udio, other.';
comment on column public.songs.made_plan is 'The plan the artist was on when they made the song (values per tool in tool_plans()).';
comment on column public.songs.model_version is 'Model version, like v6 or v5.5 (free text, short).';
comment on column public.songs.ai_level is 'AI label: ai_generated, ai_core (AI-assisted core), ai_production (AI-assisted production), no_ai. Null means not said yet.';
comment on column public.songs.source_url is 'Song page on the tool''s own site, for songs not made with Suno. Udio songs must have one (link only).';
comment on column public.songs.radio_ok is 'Set by trigger from tool_radio_ok(): may this song''s file play on ONUS Radio at all.';
comment on column public.songs.provenance_status is 'Result of the content credential check on the uploaded file (verified, no_record, unclear, error). Set only by the site worker.';

-- 3. radio_ok and provenance are not the artist's to set.
create or replace function public.songs_tool_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.radio_ok := public.tool_radio_ok(new.made_with, new.made_plan, new.eleven_enterprise_license);
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then
      new.provenance_status := null; new.provenance_source := null; new.provenance_checked_at := null;
    else
      new.provenance_status := old.provenance_status; new.provenance_source := old.provenance_source;
      new.provenance_checked_at := old.provenance_checked_at;
      if new.made_with is distinct from old.made_with then
        -- a new tool means the old check no longer says anything
        new.provenance_status := null; new.provenance_source := null; new.provenance_checked_at := null;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists songs_tool_guard on public.songs;
create trigger songs_tool_guard before insert or update on public.songs
for each row execute function public.songs_tool_guard();

-- songs_set_suno_id keeps working (null link gives a null id).
create or replace function public.songs_set_suno_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.suno_song_id := case when new.suno_url is null then null
    else lower(substring(new.suno_url from 'song/([0-9a-fA-F-]{36})')) end;
  return new;
end $$;

update public.songs set made_with = 'suno' where made_with is null;
update public.songs set radio_ok = public.tool_radio_ok(made_with, made_plan, eleven_enterprise_license);

-- 4. Udio songs are links only: no song files.
create or replace function public.radio_tracks_tool_guard() returns trigger
language plpgsql set search_path = '' as $$
declare v_tool text;
begin
  select made_with into v_tool from public.songs where id = new.song_id;
  if v_tool = 'udio' then raise exception 'Udio songs are links only on ONUS, so they can''t have a song file'; end if;
  return new;
end $$;
drop trigger if exists radio_tracks_tool_guard on public.radio_tracks;
create trigger radio_tracks_tool_guard before insert on public.radio_tracks
for each row execute function public.radio_tracks_tool_guard();

-- 5. The radio pool also reads the song's tool rule (rewrites the live definition in place, so other gates stay).
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.radio_channel_pool(text)'::regprocedure);
  if position('s.radio_ok' in v_def) = 0 then
    v_def := replace(v_def, 'public.radio_track_cleared(t)', 'public.radio_track_cleared(t) and s.radio_ok');
    if position('s.radio_ok' in v_def) = 0 then raise exception 'radio_channel_pool changed shape; update this migration'; end if;
    execute v_def;
  end if;
end $$;

-- 6. Confirming a file: Suno files still need a paid Suno plan; other tools take that tool's plan.
create or replace function public.song_file_confirm(p_track uuid, p_plan text, p_license boolean default false, p_pro text default null)
returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.radio_tracks%rowtype; v_tool text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_row from public.radio_tracks where id = p_track for update;
  if not found or v_row.uploader_id <> v_uid then raise exception 'Only the person who added a song file can confirm it'; end if;
  if v_row.status = 'removed' then raise exception 'This song file was removed'; end if;
  select made_with into v_tool from public.songs where id = v_row.song_id;
  if coalesce(v_tool, 'suno') = 'suno' then
    if p_plan is null or p_plan not in ('pro','premier','platinum') then
      raise exception 'Pick the paid Suno plan you downloaded this file on: Pro, Premier or Platinum';
    end if;
  elsif v_tool = 'eleven_music' then
    if p_plan is null or p_plan not in ('creator','pro','scale','business','enterprise') then
      raise exception 'Eleven Music songs need the Creator plan or higher to be shared on a streaming site';
    end if;
  elsif v_tool <> 'other' then
    if p_plan is null or not (p_plan = any(public.tool_plans(v_tool))) then
      raise exception 'Pick the plan you made this song on';
    end if;
  end if;
  if p_pro is not null and p_pro not in ('none','bmi','ascap','sesac','gmr','other') then
    raise exception 'Pick your performing rights group, or None';
  end if;
  update public.radio_tracks
  set suno_plan = case when coalesce(v_tool, 'suno') = 'suno' then p_plan else suno_plan end,
      paid_download_confirmed_at = now(), radio_grace_until = null,
      stream_license_at = case when p_license is true then now() else stream_license_at end,
      stream_license_grace_until = case when p_license is true then null else stream_license_grace_until end,
      pro_group = coalesce(p_pro, pro_group)
  where id = p_track returning * into v_row;
  if v_tool is not null and v_tool <> 'suno' and p_plan is not null then
    update public.songs set made_plan = p_plan where id = v_row.song_id and (made_plan is null or made_plan <> p_plan)
      and p_plan = any(coalesce(public.tool_plans(v_tool), array[p_plan]));
  end if;
  return v_row;
end $$;
revoke all on function public.song_file_confirm(uuid, text, boolean, text) from public, anon;
grant execute on function public.song_file_confirm(uuid, text, boolean, text) to authenticated;

grant execute on function public.tool_plans(text), public.tool_link_ok(text, text), public.tool_radio_ok(text, text, boolean) to anon, authenticated;
